from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
from typing import Any

from app.db import db_session

DIFFICULTY_BUCKETS = [
    ("800–1100", 800, 1100),
    ("1200–1300", 1200, 1300),
    ("1400–1500", 1400, 1500),
    ("1600–1800", 1600, 1800),
    ("1900–2000", 1900, 2000),
    ("2100+", 2100, 9999),
]


def _load_private_submission_provenance(
    conn: Any,
    verified_owner_id: str | None,
    submission_ids: list[int],
) -> tuple[dict[int, dict[str, Any]], dict[int, dict[str, Any]]]:
    """Load owner-isolated imported official sources and linked handoff snapshots.

    Never called without an authenticated OIDC session whose handle owns these records.
    """
    if not verified_owner_id or not submission_ids:
        return {}, {}

    placeholders = ",".join("?" for _ in submission_ids)
    imported_rows = conn.execute(
        f"""
        SELECT submission_id, source_code, imported_at, programming_language
        FROM submission_sources
        WHERE owner_id = ? AND submission_id IN ({placeholders})
        """,
        [verified_owner_id, *submission_ids],
    ).fetchall()
    imported_map = {
        int(r["submission_id"]): {
            "source_code": r["source_code"],
            "imported_at": r["imported_at"],
            "programming_language": r["programming_language"],
        }
        for r in imported_rows
    }

    intent_rows = conn.execute(
        f"""
        SELECT id, official_submission_id, handoff_source_code, linkage_mode, language_id
        FROM submission_intents
        WHERE owner_id = ?
          AND official_submission_id IN ({placeholders})
          AND linkage_mode IN ('browser_exact', 'user_confirmed')
        ORDER BY updated_at DESC
        """,
        [verified_owner_id, *submission_ids],
    ).fetchall()
    handoff_map: dict[int, dict[str, Any]] = {}
    for r in intent_rows:
        sid = int(r["official_submission_id"])
        if sid not in handoff_map:
            handoff_map[sid] = {
                "intent_id": r["id"],
                "handoff_source_code": r["handoff_source_code"],
                "linkage_mode": r["linkage_mode"],
                "language_id": r["language_id"],
            }
    return imported_map, handoff_map


def _serialize_submission(
    row: Any,
    *,
    imported_map: dict[int, dict[str, Any]] | None = None,
    handoff_map: dict[int, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    try:
        tags = json.loads(row["tags_json"]) if row["tags_json"] else []
    except ValueError:
        tags = []

    sub_id = int(row["submission_id"])
    imported = (imported_map or {}).get(sub_id)
    handoff = (handoff_map or {}).get(sub_id)

    source_origin = "codeforces_historical"
    source_code: str | None = None
    linkage_mode: str | None = handoff["linkage_mode"] if handoff else None
    handoff_snapshot_code: str | None = handoff["handoff_source_code"] if handoff else None

    if imported is not None:
        source_origin = "codeforces_imported"
        source_code = imported["source_code"]
    elif handoff is not None:
        source_origin = "forcecode_snapshot"
        source_code = handoff["handoff_source_code"]

    payload: dict[str, Any] = {
        "submission_id": sub_id,
        "problem_id": row["problem_id"],
        "contest_id": row["contest_id"],
        "problem_index": row["problem_index"],
        "problem_name": row["problem_name"],
        "problem_rating": row["problem_rating"],
        "tags": tags,
        "programming_language": row["programming_language"],
        "verdict": row["verdict"],
        "testset": row["testset"],
        "passed_test_count": row["passed_test_count"],
        "time_consumed_millis": row["time_consumed_millis"],
        "memory_consumed_bytes": row["memory_consumed_bytes"],
        "creation_time_seconds": row["creation_time_seconds"],
        "source_origin": source_origin,
        "source_code": source_code,
        "linkage_mode": linkage_mode,
        "handoff_snapshot_code": handoff_snapshot_code,
        "imported_at": imported["imported_at"] if imported else None,
        "intent_id": handoff["intent_id"] if handoff else None,
    }
    if handoff and handoff.get("language_id"):
        payload["language_id"] = handoff["language_id"]
    return payload


def _compute_streaks(active_dates: set[date], today_utc: date) -> tuple[int, int]:
    if not active_dates:
        return 0, 0

    ordered = sorted(active_dates)
    longest = 1
    run = 1
    for i in range(1, len(ordered)):
        if (ordered[i] - ordered[i - 1]).days == 1:
            run += 1
            if run > longest:
                longest = run
        else:
            run = 1

    # Current streak continues if user submitted today or yesterday (UTC)
    yesterday = today_utc - timedelta(days=1)
    if today_utc in active_dates:
        cursor = today_utc
    elif yesterday in active_dates:
        cursor = yesterday
    else:
        return 0, longest

    current = 0
    while cursor in active_dates:
        current += 1
        cursor -= timedelta(days=1)

    return current, longest


def get_user_dashboard(
    db_path: Path,
    handle: str,
    *,
    verified_owner_id: str | None = None,
) -> dict[str, Any] | None:
    cleaned = handle.strip()
    if not cleaned:
        return None

    with db_session(db_path) as conn:
        user_row = conn.execute(
            "SELECT * FROM users WHERE handle_lower = LOWER(?)",
            (cleaned,),
        ).fetchone()
        if user_row is None:
            return None

        canonical_handle = user_row["handle"]
        sub_rows = conn.execute(
            """
            SELECT * FROM user_submissions
            WHERE handle = ?
            ORDER BY creation_time_seconds DESC, submission_id DESC
            """,
            (canonical_handle,),
        ).fetchall()

        rating_rows = conn.execute(
            """
            SELECT contest_id, contest_name, rank, old_rating, new_rating, rating_update_time_seconds
            FROM user_rating_changes
            WHERE handle = ?
            ORDER BY rating_update_time_seconds ASC, contest_id ASC
            """,
            (canonical_handle,),
        ).fetchall()

        recent_ids = [int(r["submission_id"]) for r in sub_rows[:20]]
        imported_map, handoff_map = _load_private_submission_provenance(
            conn, verified_owner_id, recent_ids
        )

    # Aggregate unique problem attempts & solved state
    problem_stats: dict[str, dict[str, Any]] = {}
    daily_counts: dict[str, dict[str, int]] = {}
    active_dates: set[date] = set()
    accepted_submissions = 0

    for row in sub_rows:
        verdict = row["verdict"]
        if verdict == "OK":
            accepted_submissions += 1

        p_id = row["problem_id"]
        try:
            tags = json.loads(row["tags_json"]) if row["tags_json"] else []
        except ValueError:
            tags = []

        entry = problem_stats.get(p_id)
        if entry is None:
            entry = {
                "solved": False,
                "attempts": 0,
                "rating": row["problem_rating"],
                "tags": tags,
            }
            problem_stats[p_id] = entry

        entry["attempts"] += 1
        if verdict == "OK":
            entry["solved"] = True
        if entry["rating"] is None and row["problem_rating"] is not None:
            entry["rating"] = row["problem_rating"]
        if not entry["tags"] and tags:
            entry["tags"] = tags

        ts = row["creation_time_seconds"]
        if ts and ts > 0:
            day_dt = datetime.fromtimestamp(ts, tz=timezone.utc).date()
            active_dates.add(day_dt)
            day_str = day_dt.isoformat()
            day_bucket = daily_counts.setdefault(day_str, {"submissions": 0, "accepted": 0})
            day_bucket["submissions"] += 1
            if verdict == "OK":
                day_bucket["accepted"] += 1

    total_submissions = len(sub_rows)
    total_solved = sum(1 for p in problem_stats.values() if p["solved"])
    total_attempted = sum(1 for p in problem_stats.values() if not p["solved"])
    acceptance_rate = (
        round((accepted_submissions / total_submissions) * 100.0, 1)
        if total_submissions > 0
        else 0.0
    )

    # Topic-wise stats
    topic_map: dict[str, dict[str, int]] = {}
    for p in problem_stats.values():
        for tag in p["tags"]:
            t_stat = topic_map.setdefault(
                tag,
                {"solved": 0, "attempted": 0, "total_attempts": 0},
            )
            t_stat["total_attempts"] += p["attempts"]
            if p["solved"]:
                t_stat["solved"] += 1
            else:
                t_stat["attempted"] += 1

    topic_stats = [
        {"tag": tag, **vals}
        for tag, vals in sorted(
            topic_map.items(),
            key=lambda kv: (-kv[1]["solved"], -kv[1]["attempted"], kv[0]),
        )
    ]

    # Difficulty bucket breakdown & exact rating distribution (for solved unique problems)
    bucket_counts: dict[str, dict[str, int]] = {
        label: {"solved": 0, "attempted": 0} for label, _, _ in DIFFICULTY_BUCKETS
    }
    bucket_counts["Unrated"] = {"solved": 0, "attempted": 0}
    rating_dist_map: dict[int, int] = {}

    for p in problem_stats.values():
        r = p["rating"]
        key = "solved" if p["solved"] else "attempted"
        if r is None:
            bucket_counts["Unrated"][key] += 1
        else:
            if p["solved"]:
                rating_dist_map[r] = rating_dist_map.get(r, 0) + 1
            placed = False
            for label, lo, hi in DIFFICULTY_BUCKETS:
                if lo <= r <= hi:
                    bucket_counts[label][key] += 1
                    placed = True
                    break
            if not placed:
                bucket_counts["Unrated"][key] += 1

    difficulty_stats = [
        {"label": label, **bucket_counts[label]}
        for label in [b[0] for b in DIFFICULTY_BUCKETS] + ["Unrated"]
    ]
    rating_distribution = [
        {"rating": r, "solved": cnt}
        for r, cnt in sorted(rating_dist_map.items())
    ]

    # 365-day heatmap ending today (UTC)
    today_utc = datetime.now(timezone.utc).date()
    start_day = today_utc - timedelta(days=364)
    heatmap = []
    for offset in range(365):
        d_str = (start_day + timedelta(days=offset)).isoformat()
        counts = daily_counts.get(d_str, {"submissions": 0, "accepted": 0})
        heatmap.append(
            {
                "date": d_str,
                "submissions": counts["submissions"],
                "accepted": counts["accepted"],
            }
        )

    current_streak, longest_streak = _compute_streaks(active_dates, today_utc)

    return {
        "profile": {
            "handle": user_row["handle"],
            "rating": user_row["rating"],
            "max_rating": user_row["max_rating"],
            "rank": user_row["rank"],
            "max_rank": user_row["max_rank"],
            "avatar": user_row["avatar"],
            "title_photo": user_row["title_photo"],
            "country": user_row["country"],
            "organization": user_row["organization"],
            "contribution": user_row["contribution"],
            "registration_time_seconds": user_row["registration_time_seconds"],
            "is_verified": bool(user_row["is_verified"]),
            "auth_mode": "oidc_authenticated" if user_row["is_verified"] else "public_lookup",
            "last_synced_at": user_row["last_synced_at"],
            "sync_status": user_row["sync_status"],
            "sync_error": user_row["sync_error"],
        },
        "summary": {
            "total_solved": total_solved,
            "total_attempted": total_attempted,
            "total_submissions": total_submissions,
            "accepted_submissions": accepted_submissions,
            "acceptance_rate": acceptance_rate,
            "current_streak_days": current_streak,
            "longest_streak_days": longest_streak,
            "contests_count": len(rating_rows),
        },
        "rating_history": [dict(r) for r in rating_rows],
        "heatmap": heatmap,
        "topic_stats": topic_stats,
        "difficulty_stats": difficulty_stats,
        "rating_distribution": rating_distribution,
        "recent_submissions": [
            _serialize_submission(r, imported_map=imported_map, handoff_map=handoff_map)
            for r in sub_rows[:20]
        ],
    }


def get_user_submissions_list(
    db_path: Path,
    handle: str,
    *,
    problem_id: str | None = None,
    verdict: str | None = None,
    limit: int = 50,
    offset: int = 0,
    verified_owner_id: str | None = None,
) -> dict[str, Any] | None:
    cleaned = handle.strip()
    if not cleaned:
        return None

    with db_session(db_path) as conn:
        user_row = conn.execute(
            "SELECT handle, is_verified FROM users WHERE handle_lower = LOWER(?)",
            (cleaned,),
        ).fetchone()
        if user_row is None:
            return None

        canonical_handle = user_row["handle"]
        where_clauses = ["handle = ?"]
        params: list[Any] = [canonical_handle]

        if problem_id and problem_id.strip():
            where_clauses.append("LOWER(problem_id) = LOWER(?)")
            params.append(problem_id.strip())

        if verdict and verdict.strip():
            where_clauses.append("verdict = ?")
            params.append(verdict.strip())

        where_sql = " AND ".join(where_clauses)
        total = conn.execute(
            f"SELECT COUNT(*) FROM user_submissions WHERE {where_sql}",
            params,
        ).fetchone()[0]

        rows = conn.execute(
            f"""
            SELECT * FROM user_submissions
            WHERE {where_sql}
            ORDER BY creation_time_seconds DESC, submission_id DESC
            LIMIT ? OFFSET ?
            """,
            [*params, limit, offset],
        ).fetchall()

        sub_ids = [int(r["submission_id"]) for r in rows]
        imported_map, handoff_map = _load_private_submission_provenance(
            conn, verified_owner_id, sub_ids
        )

    return {
        "handle": canonical_handle,
        "is_verified": bool(user_row["is_verified"]),
        "auth_mode": "oidc_authenticated" if user_row["is_verified"] else "public_lookup",
        "items": [
            _serialize_submission(r, imported_map=imported_map, handoff_map=handoff_map)
            for r in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }
