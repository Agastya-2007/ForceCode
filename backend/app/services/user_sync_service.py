from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

from app.db import db_session
from app.services.cf_client import CodeforcesAPIError, CodeforcesClient
from app.services.sync_service import _build_problem_id, _normalize_tags, _safe_int


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


async def sync_user_profile(
    db_path: Path,
    cf_client: CodeforcesClient,
    handle: str,
    *,
    incremental: bool = True,
) -> dict[str, Any]:
    """Synchronize real Codeforces user profile, rating history, and submissions into SQLite.

    When incremental=True and prior submissions exist, stops pagination once previously
    synced submission IDs are reached (while refreshing the newest batch for updated verdicts).
    """
    cleaned_handle = handle.strip()
    if not cleaned_handle:
        raise CodeforcesAPIError("Handle cannot be empty.", status_code=400)

    now = _utc_now_iso()

    # Check existing user sync state
    with db_session(db_path) as conn:
        existing_user = conn.execute(
            "SELECT handle, last_submission_id FROM users WHERE handle_lower = LOWER(?)",
            (cleaned_handle,),
        ).fetchone()

    last_sub_id: int | None = (
        existing_user["last_submission_id"] if existing_user and incremental else None
    )

    try:
        user_info = await cf_client.fetch_user_info(cleaned_handle)
        canonical_handle = str(user_info.get("handle") or cleaned_handle)
        rating_changes = await cf_client.fetch_user_rating(canonical_handle)

        # Fetch submissions: incremental batches stop once we reach last_sub_id
        batch_size = 200 if (incremental and last_sub_id is not None) else 1000
        fetched_submissions: list[dict[str, Any]] = []
        from_index = 1

        while True:
            batch = await cf_client.fetch_user_status(
                canonical_handle,
                from_index=from_index,
                count=batch_size,
            )
            if not batch:
                break

            reached_known = False
            for sub in batch:
                if not isinstance(sub, dict):
                    continue
                sub_id = _safe_int(sub.get("id"))
                fetched_submissions.append(sub)
                if last_sub_id is not None and sub_id is not None and sub_id <= last_sub_id:
                    reached_known = True

            if reached_known or len(batch) < batch_size:
                break
            from_index += len(batch)
    except CodeforcesAPIError as exc:
        if existing_user is not None:
            with db_session(db_path) as conn:
                conn.execute(
                    """
                    UPDATE users
                    SET sync_status = 'failed', sync_error = ?
                    WHERE handle = ?
                    """,
                    (exc.message, existing_user["handle"]),
                )
        raise

    # Prepare normalized DB records
    rating_rows: list[tuple[Any, ...]] = []
    for rc in rating_changes:
        if not isinstance(rc, dict):
            continue
        c_id = _safe_int(rc.get("contestId"))
        old_r = _safe_int(rc.get("oldRating"))
        new_r = _safe_int(rc.get("newRating"))
        upd_ts = _safe_int(rc.get("ratingUpdateTimeSeconds"))
        if c_id is None or old_r is None or new_r is None or upd_ts is None:
            continue
        rating_rows.append(
            (
                canonical_handle,
                c_id,
                str(rc.get("contestName") or f"Contest #{c_id}"),
                _safe_int(rc.get("rank")),
                old_r,
                new_r,
                upd_ts,
            )
        )

    submission_rows: list[tuple[Any, ...]] = []
    seen_sub_ids: set[int] = set()
    max_seen_sub_id: int | None = last_sub_id

    for sub in fetched_submissions:
        sub_id = _safe_int(sub.get("id"))
        if sub_id is None or sub_id in seen_sub_ids:
            continue
        seen_sub_ids.add(sub_id)
        if max_seen_sub_id is None or sub_id > max_seen_sub_id:
            max_seen_sub_id = sub_id

        prob = sub.get("problem") if isinstance(sub.get("problem"), dict) else {}
        c_id = _safe_int(prob.get("contestId")) or _safe_int(sub.get("contestId"))
        p_idx = str(prob.get("index") or "?").strip()
        p_name = str(prob.get("name") or "Unknown Problem").strip()
        ps_name = (
            str(prob.get("problemsetName")).strip()
            if prob.get("problemsetName") is not None
            else None
        )
        p_id = _build_problem_id(c_id, p_idx, p_name, ps_name)
        tags = _normalize_tags(prob.get("tags"))

        submission_rows.append(
            (
                canonical_handle,
                sub_id,
                p_id,
                c_id,
                p_idx,
                p_name,
                _safe_int(prob.get("rating")),
                json.dumps(tags),
                str(sub.get("programmingLanguage") or "Unknown"),
                str(sub.get("verdict")) if sub.get("verdict") is not None else None,
                str(sub.get("testset")) if sub.get("testset") is not None else None,
                _safe_int(sub.get("passedTestCount")),
                _safe_int(sub.get("timeConsumedMillis")),
                _safe_int(sub.get("memoryConsumedBytes")),
                _safe_int(sub.get("creationTimeSeconds")) or 0,
            )
        )

    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO users (
                handle, handle_lower, rating, max_rating, rank, max_rank,
                avatar, title_photo, first_name, last_name, country, organization,
                contribution, registration_time_seconds, is_verified,
                last_synced_at, last_submission_id, sync_status, sync_error
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'ok', NULL)
            ON CONFLICT(handle) DO UPDATE SET
                handle_lower = excluded.handle_lower,
                rating = excluded.rating,
                max_rating = excluded.max_rating,
                rank = excluded.rank,
                max_rank = excluded.max_rank,
                avatar = excluded.avatar,
                title_photo = excluded.title_photo,
                first_name = excluded.first_name,
                last_name = excluded.last_name,
                country = excluded.country,
                organization = excluded.organization,
                contribution = excluded.contribution,
                registration_time_seconds = excluded.registration_time_seconds,
                last_synced_at = excluded.last_synced_at,
                last_submission_id = COALESCE(excluded.last_submission_id, users.last_submission_id),
                sync_status = 'ok',
                sync_error = NULL
            """,
            (
                canonical_handle,
                canonical_handle.lower(),
                _safe_int(user_info.get("rating")),
                _safe_int(user_info.get("maxRating")),
                str(user_info.get("rank")) if user_info.get("rank") is not None else None,
                str(user_info.get("maxRank")) if user_info.get("maxRank") is not None else None,
                str(user_info.get("avatar")) if user_info.get("avatar") is not None else None,
                str(user_info.get("titlePhoto")) if user_info.get("titlePhoto") is not None else None,
                str(user_info.get("firstName")) if user_info.get("firstName") is not None else None,
                str(user_info.get("lastName")) if user_info.get("lastName") is not None else None,
                str(user_info.get("country")) if user_info.get("country") is not None else None,
                str(user_info.get("organization")) if user_info.get("organization") is not None else None,
                _safe_int(user_info.get("contribution")),
                _safe_int(user_info.get("registrationTimeSeconds")),
                now,
                max_seen_sub_id,
            ),
        )

        # If full sync, replace rating changes cleanly; otherwise upsert
        if not incremental:
            conn.execute("DELETE FROM user_rating_changes WHERE handle = ?", (canonical_handle,))
        if rating_rows:
            conn.executemany(
                """
                INSERT INTO user_rating_changes (
                    handle, contest_id, contest_name, rank, old_rating, new_rating, rating_update_time_seconds
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(handle, contest_id) DO UPDATE SET
                    contest_name = excluded.contest_name,
                    rank = excluded.rank,
                    old_rating = excluded.old_rating,
                    new_rating = excluded.new_rating,
                    rating_update_time_seconds = excluded.rating_update_time_seconds
                """,
                rating_rows,
            )

        if not incremental:
            conn.execute("DELETE FROM user_submissions WHERE handle = ?", (canonical_handle,))
        if submission_rows:
            conn.executemany(
                """
                INSERT INTO user_submissions (
                    handle, submission_id, problem_id, contest_id, problem_index, problem_name,
                    problem_rating, tags_json, programming_language, verdict, testset,
                    passed_test_count, time_consumed_millis, memory_consumed_bytes, creation_time_seconds
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(handle, submission_id) DO UPDATE SET
                    verdict = excluded.verdict,
                    testset = excluded.testset,
                    passed_test_count = excluded.passed_test_count,
                    time_consumed_millis = excluded.time_consumed_millis,
                    memory_consumed_bytes = excluded.memory_consumed_bytes
                """,
                submission_rows,
            )

        total_stored_subs = conn.execute(
            "SELECT COUNT(*) FROM user_submissions WHERE handle = ?",
            (canonical_handle,),
        ).fetchone()[0]

    return {
        "status": "ok",
        "handle": canonical_handle,
        "sync_mode": "incremental" if (incremental and last_sub_id is not None) else "full",
        "rating_changes_synced": len(rating_rows),
        "submissions_fetched": len(submission_rows),
        "total_submissions_cached": total_stored_subs,
        "synced_at": now,
    }
