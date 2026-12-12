from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from typing import Any

from app.db import db_session
from app.services.cf_client import CodeforcesAPIError, CodeforcesClient


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _safe_int(value: Any) -> int | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _safe_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _build_problem_id(
    contest_id: int | None,
    index: str,
    name: str,
    problemset_name: str | None = None,
) -> str:
    if contest_id is not None:
        return f"{contest_id}{index}"
    if problemset_name and problemset_name.strip():
        clean_ps = problemset_name.strip().lower().replace(" ", "-")
        return f"{clean_ps}-{index}"
    digest = hashlib.sha1(f"{index}:{name}".encode("utf-8")).hexdigest()[:8]
    return f"PS-{index}-{digest}"


def _normalize_tags(raw_tags: Any) -> list[str]:
    if not isinstance(raw_tags, list):
        return []
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in raw_tags:
        if not isinstance(item, str):
            continue
        tag = item.strip()
        if tag and tag not in seen:
            seen.add(tag)
            cleaned.append(tag)
    return cleaned


async def sync_codeforces_catalog(
    db_path: Path,
    cf_client: CodeforcesClient,
) -> dict[str, Any]:
    """Fetch real contest and problem metadata from Codeforces and store it in SQLite."""
    now = _utc_now_iso()
    try:
        contests_raw = await cf_client.fetch_contests(gym=False)
        problemset_raw = await cf_client.fetch_problemset()
    except CodeforcesAPIError as exc:
        with db_session(db_path) as conn:
            conn.execute(
                """
                INSERT INTO sync_metadata (sync_key, last_synced_at, status, item_count, detail)
                VALUES ('codeforces_catalog', ?, 'failed', 0, ?)
                ON CONFLICT(sync_key) DO UPDATE SET
                    status = excluded.status,
                    detail = excluded.detail
                """,
                (now, exc.message),
            )
        raise

    raw_problems = problemset_raw.get("problems")
    raw_stats = problemset_raw.get("problemStatistics")
    if not isinstance(raw_problems, list):
        raise CodeforcesAPIError(
            "Codeforces problemset.problems missing 'problems' list.",
            status_code=502,
        )

    # Map (contestId, index) -> solvedCount
    solved_map: dict[tuple[int | None, str], int] = {}
    if isinstance(raw_stats, list):
        for stat in raw_stats:
            if not isinstance(stat, dict):
                continue
            c_id = _safe_int(stat.get("contestId"))
            idx = str(stat.get("index") or "").strip()
            cnt = max(0, _safe_int(stat.get("solvedCount")) or 0)
            if idx:
                key = (c_id, idx)
                solved_map[key] = max(solved_map.get(key, 0), cnt)

    contest_rows: list[tuple[Any, ...]] = []
    seen_contests: set[int] = set()
    for c in contests_raw:
        if not isinstance(c, dict):
            continue
        c_id = _safe_int(c.get("id"))
        if c_id is None or c_id in seen_contests:
            continue
        seen_contests.add(c_id)
        name = str(c.get("name") or f"Contest #{c_id}").strip()
        contest_rows.append(
            (
                c_id,
                name,
                str(c.get("type")) if c.get("type") is not None else None,
                str(c.get("phase")) if c.get("phase") is not None else None,
                1 if c.get("frozen") else 0,
                _safe_int(c.get("durationSeconds")),
                _safe_int(c.get("startTimeSeconds")),
                now,
            )
        )

    problem_rows: list[tuple[Any, ...]] = []
    tag_rows: list[tuple[str, str]] = []
    seen_problems: set[str] = set()
    duplicates_skipped = 0
    malformed_skipped = 0
    unrated_count = 0

    for p in raw_problems:
        if not isinstance(p, dict):
            malformed_skipped += 1
            continue
        name = str(p.get("name") or "").strip()
        index = str(p.get("index") or "").strip()
        if not name or not index:
            malformed_skipped += 1
            continue

        contest_id = _safe_int(p.get("contestId"))
        problem_id = _build_problem_id(contest_id, index, name)
        if problem_id in seen_problems:
            duplicates_skipped += 1
            continue
        seen_problems.add(problem_id)

        rating = _safe_int(p.get("rating"))
        if rating is None:
            unrated_count += 1

        tags = _normalize_tags(p.get("tags"))
        solved_count = solved_map.get((contest_id, index), 0)

        problem_rows.append(
            (
                problem_id,
                contest_id,
                index,
                name,
                str(p.get("type")) if p.get("type") is not None else None,
                _safe_float(p.get("points")),
                rating,
                solved_count,
                json.dumps(tags),
                now,
            )
        )
        for tag in tags:
            tag_rows.append((problem_id, tag))

    with db_session(db_path) as conn:
        if contest_rows:
            conn.executemany(
                """
                INSERT INTO contests (
                    id, name, type, phase, frozen, duration_seconds, start_time_seconds, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name,
                    type = excluded.type,
                    phase = excluded.phase,
                    frozen = excluded.frozen,
                    duration_seconds = excluded.duration_seconds,
                    start_time_seconds = excluded.start_time_seconds,
                    updated_at = excluded.updated_at
                """,
                contest_rows,
            )

        if problem_rows:
            conn.executemany(
                """
                INSERT INTO problems (
                    problem_id, contest_id, problem_index, name, problem_type,
                    points, rating, solved_count, tags_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(problem_id) DO UPDATE SET
                    contest_id = excluded.contest_id,
                    problem_index = excluded.problem_index,
                    name = excluded.name,
                    problem_type = excluded.problem_type,
                    points = excluded.points,
                    rating = excluded.rating,
                    solved_count = excluded.solved_count,
                    tags_json = excluded.tags_json,
                    updated_at = excluded.updated_at
                """,
                problem_rows,
            )

            # Refresh normalized tags cleanly inside the same transaction
            conn.execute("DELETE FROM problem_tags;")
            if tag_rows:
                conn.executemany(
                    "INSERT INTO problem_tags (problem_id, tag) VALUES (?, ?) ON CONFLICT DO NOTHING;",
                    tag_rows,
                )

        conn.execute(
            """
            INSERT INTO sync_metadata (sync_key, last_synced_at, status, item_count, detail)
            VALUES ('codeforces_catalog', ?, 'ok', ?, ?)
            ON CONFLICT(sync_key) DO UPDATE SET
                last_synced_at = excluded.last_synced_at,
                status = excluded.status,
                item_count = excluded.item_count,
                detail = excluded.detail
            """,
            (
                now,
                len(problem_rows),
                f"Synced {len(contest_rows)} contests and {len(problem_rows)} problems.",
            ),
        )

    return {
        "status": "ok",
        "contests_synced": len(contest_rows),
        "problems_imported": len(problem_rows),
        "duplicates_skipped": duplicates_skipped,
        "malformed_skipped": malformed_skipped,
        "unrated_count": unrated_count,
        "synced_at": now,
    }
