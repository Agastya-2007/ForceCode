import json
from typing import Any, Literal
from fastapi import APIRouter, HTTPException, Query, Request

from app.db import db_session
from app.services.cf_client import CodeforcesAPIError
from app.services.sync_service import sync_codeforces_catalog

router = APIRouter(prefix="/api", tags=["codeforces"])


def _serialize_problem_row(row: Any, *, has_user: bool = False) -> dict[str, Any]:
    tags: list[str]
    try:
        tags = json.loads(row["tags_json"]) if row["tags_json"] else []
    except ValueError:
        tags = []

    user_status: str | None = None
    user_attempts: int | None = None
    if has_user:
        attempts = int(row["user_attempts"] or 0)
        is_solved = int(row["is_solved"] or 0)
        user_attempts = attempts
        if is_solved > 0:
            user_status = "solved"
        elif attempts > 0:
            user_status = "attempted"
        else:
            user_status = "unsolved"

    return {
        "problem_id": row["problem_id"],
        "contest_id": row["contest_id"],
        "problem_index": row["problem_index"],
        "name": row["name"],
        "problem_type": row["problem_type"],
        "points": row["points"],
        "rating": row["rating"],
        "solved_count": row["solved_count"],
        "tags": tags,
        "contest_name": row["contest_name"] if "contest_name" in row.keys() else None,
        "contest_start_time": (
            row["contest_start_time"] if "contest_start_time" in row.keys() else None
        ),
        "user_status": user_status,
        "user_attempts": user_attempts,
        "updated_at": row["updated_at"],
    }


def _parse_tags(tag: str | None, tags: list[str] | None) -> list[str]:
    parsed: list[str] = []
    seen: set[str] = set()
    raw_items: list[str] = []
    if tag:
        raw_items.append(tag)
    if tags:
        for item in tags:
            raw_items.extend(item.split(","))
    for item in raw_items:
        cleaned = item.strip()
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            parsed.append(cleaned)
    return parsed


@router.get("/health")
def health_check(request: Request) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    sync_lock = request.app.state.sync_lock
    with db_session(db_path) as conn:
        problems_count = conn.execute("SELECT COUNT(*) FROM problems").fetchone()[0]
        contests_count = conn.execute("SELECT COUNT(*) FROM contests").fetchone()[0]
        sync_row = conn.execute(
            "SELECT last_synced_at, status, detail FROM sync_metadata WHERE sync_key = 'codeforces_catalog'"
        ).fetchone()

    sync_status = sync_row["status"] if sync_row else "never"
    return {
        "status": "ok",
        "database": "connected",
        "problems_count": problems_count,
        "contests_count": contests_count,
        "last_synced_at": sync_row["last_synced_at"] if sync_row else None,
        "sync_status": sync_status,
        "sync_in_progress": sync_lock.locked(),
        "last_sync_error": sync_row["detail"] if sync_row and sync_status == "failed" else None,
    }


@router.get("/ready")
def readiness_check(request: Request) -> dict[str, Any]:
    """Lightweight deployment readiness probe verifying SQLite connectivity without leaking config."""
    db_path = request.app.state.settings.db_path
    try:
        with db_session(db_path) as conn:
            row = conn.execute(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('problems', 'accounts', 'auth_sessions')"
            ).fetchone()
            tables_ok = int(row[0] or 0) == 3
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail={"status": "not_ready", "database": "unavailable"},
        ) from exc

    if not tables_ok:
        raise HTTPException(
            status_code=503,
            detail={"status": "not_ready", "database": "schema_incomplete"},
        )

    return {"status": "ready", "database": "ok"}


@router.post("/sync/problems")
async def trigger_problem_sync(request: Request) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    cf_client = request.app.state.cf_client
    sync_lock = request.app.state.sync_lock

    if sync_lock.locked():
        raise HTTPException(
            status_code=409,
            detail={
                "error": "A Codeforces catalog sync is already in progress. Please wait.",
                "rate_limited": False,
            },
        )

    async with sync_lock:
        try:
            return await sync_codeforces_catalog(db_path, cf_client)
        except CodeforcesAPIError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail={
                    "error": exc.message,
                    "cf_comment": exc.cf_comment,
                    "rate_limited": exc.is_rate_limited,
                },
            ) from exc


@router.get("/problems")
def list_problems(
    request: Request,
    search: str | None = Query(default=None, max_length=120),
    min_rating: int | None = Query(default=None, ge=0, le=4000),
    max_rating: int | None = Query(default=None, ge=0, le=4000),
    include_unrated: bool = Query(default=True),
    only_unrated: bool = Query(default=False),
    tag: str | None = Query(default=None, max_length=80),
    tags: list[str] | None = Query(default=None),
    tag_mode: Literal["and", "or"] = Query(default="or"),
    contest_id: int | None = Query(default=None, ge=1),
    handle: str | None = Query(default=None, max_length=64),
    user_status: Literal["all", "solved", "attempted", "unsolved"] = Query(default="all"),
    sort: Literal[
        "solved_desc",
        "solved_asc",
        "rating_asc",
        "rating_desc",
        "name_asc",
        "newest",
        "oldest",
    ] = Query(default="solved_desc"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path

    where_clauses: list[str] = []
    params: list[Any] = []
    join_clauses: list[str] = ["LEFT JOIN contests c ON p.contest_id = c.id"]
    select_user_cols = ""
    has_user = False

    with db_session(db_path) as conn:
        canonical_handle: str | None = None
        if handle and handle.strip():
            u_row = conn.execute(
                "SELECT handle FROM users WHERE handle_lower = LOWER(?)",
                (handle.strip(),),
            ).fetchone()
            if u_row is not None:
                canonical_handle = u_row["handle"]
                has_user = True

        if canonical_handle is not None:
            join_clauses.append(
                """LEFT JOIN (
                    SELECT
                        problem_id,
                        COUNT(*) AS user_attempts,
                        MAX(CASE WHEN verdict = 'OK' THEN 1 ELSE 0 END) AS is_solved
                    FROM user_submissions
                    WHERE handle = ?
                    GROUP BY problem_id
                ) us ON p.problem_id = us.problem_id"""
            )
            params.append(canonical_handle)
            select_user_cols = (
                ", COALESCE(us.user_attempts, 0) AS user_attempts, "
                "COALESCE(us.is_solved, 0) AS is_solved"
            )

            if user_status == "solved":
                where_clauses.append("COALESCE(us.is_solved, 0) = 1")
            elif user_status == "attempted":
                where_clauses.append(
                    "COALESCE(us.user_attempts, 0) > 0 AND COALESCE(us.is_solved, 0) = 0"
                )
            elif user_status == "unsolved":
                where_clauses.append("COALESCE(us.user_attempts, 0) = 0")

        selected_tags = _parse_tags(tag, tags)
        if selected_tags:
            placeholders = ", ".join(["?"] * len(selected_tags))
            if tag_mode == "and" and len(selected_tags) > 1:
                where_clauses.append(
                    f"""p.problem_id IN (
                        SELECT pt.problem_id
                        FROM problem_tags pt
                        WHERE pt.tag IN ({placeholders})
                        GROUP BY pt.problem_id
                        HAVING COUNT(DISTINCT pt.tag) = ?
                    )"""
                )
                params.extend(selected_tags)
                params.append(len(selected_tags))
            else:
                where_clauses.append(
                    f"""EXISTS (
                        SELECT 1 FROM problem_tags pt
                        WHERE pt.problem_id = p.problem_id AND pt.tag IN ({placeholders})
                    )"""
                )
                params.extend(selected_tags)

        if search and search.strip():
            q = f"%{search.strip()}%"
            where_clauses.append("(p.problem_id LIKE ? OR p.name LIKE ?)")
            params.extend([q, q])

        if contest_id is not None:
            where_clauses.append("p.contest_id = ?")
            params.append(contest_id)

        if only_unrated:
            where_clauses.append("p.rating IS NULL")
        elif min_rating is not None or max_rating is not None:
            rating_conds: list[str] = []
            if min_rating is not None:
                rating_conds.append("p.rating >= ?")
                params.append(min_rating)
            if max_rating is not None:
                rating_conds.append("p.rating <= ?")
                params.append(max_rating)
            rating_sql = "(" + " AND ".join(rating_conds) + ")"
            if include_unrated:
                where_clauses.append(f"({rating_sql} OR p.rating IS NULL)")
            else:
                where_clauses.append(rating_sql)
        elif not include_unrated:
            where_clauses.append("p.rating IS NOT NULL")

        join_sql = "\n".join(join_clauses)
        where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

        order_map = {
            "solved_desc": "p.solved_count DESC, COALESCE(p.contest_id, 0) DESC, p.problem_index ASC",
            "solved_asc": "p.solved_count ASC, COALESCE(p.contest_id, 0) DESC, p.problem_index ASC",
            "rating_asc": "CASE WHEN p.rating IS NULL THEN 1 ELSE 0 END, p.rating ASC, p.solved_count DESC",
            "rating_desc": "CASE WHEN p.rating IS NULL THEN 1 ELSE 0 END, p.rating DESC, p.solved_count DESC",
            "name_asc": "LOWER(p.name) ASC, COALESCE(p.contest_id, 0) DESC, p.problem_index ASC",
            "newest": "COALESCE(c.start_time_seconds, 0) DESC, COALESCE(p.contest_id, 0) DESC, p.problem_index ASC",
            "oldest": "CASE WHEN c.start_time_seconds IS NULL AND p.contest_id IS NULL THEN 1 ELSE 0 END, COALESCE(c.start_time_seconds, p.contest_id, 0) ASC, COALESCE(p.contest_id, 0) ASC, p.problem_index ASC",
        }
        order_sql = order_map[sort]

        total = conn.execute(
            f"SELECT COUNT(*) FROM problems p {join_sql} {where_sql}",
            params,
        ).fetchone()[0]

        rows = conn.execute(
            f"""
            SELECT p.*, c.name AS contest_name, c.start_time_seconds AS contest_start_time
                   {select_user_cols}
            FROM problems p
            {join_sql}
            {where_sql}
            ORDER BY {order_sql}
            LIMIT ? OFFSET ?
            """,
            [*params, limit, offset],
        ).fetchall()

        sync_row = conn.execute(
            "SELECT last_synced_at, status FROM sync_metadata WHERE sync_key = 'codeforces_catalog'"
        ).fetchone()

    return {
        "items": [_serialize_problem_row(row, has_user=has_user) for row in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
        "synced_at": sync_row["last_synced_at"] if sync_row else None,
        "sync_status": sync_row["status"] if sync_row else "never",
    }


@router.get("/problems/{problem_id}")
def get_problem(
    request: Request,
    problem_id: str,
    handle: str | None = Query(default=None, max_length=64),
) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    with db_session(db_path) as conn:
        canonical_handle: str | None = None
        if handle and handle.strip():
            u_row = conn.execute(
                "SELECT handle FROM users WHERE handle_lower = LOWER(?)",
                (handle.strip(),),
            ).fetchone()
            if u_row is not None:
                canonical_handle = u_row["handle"]

        if canonical_handle is not None:
            row = conn.execute(
                """
                SELECT p.*, c.name AS contest_name, c.type AS contest_type,
                       c.phase AS contest_phase, c.start_time_seconds AS contest_start_time,
                       COALESCE(us.user_attempts, 0) AS user_attempts,
                       COALESCE(us.is_solved, 0) AS is_solved
                FROM problems p
                LEFT JOIN contests c ON p.contest_id = c.id
                LEFT JOIN (
                    SELECT
                        problem_id,
                        COUNT(*) AS user_attempts,
                        MAX(CASE WHEN verdict = 'OK' THEN 1 ELSE 0 END) AS is_solved
                    FROM user_submissions
                    WHERE handle = ?
                    GROUP BY problem_id
                ) us ON p.problem_id = us.problem_id
                WHERE LOWER(p.problem_id) = LOWER(?)
                """,
                (canonical_handle, problem_id.strip()),
            ).fetchone()
        else:
            row = conn.execute(
                """
                SELECT p.*, c.name AS contest_name, c.type AS contest_type,
                       c.phase AS contest_phase, c.start_time_seconds AS contest_start_time
                FROM problems p
                LEFT JOIN contests c ON p.contest_id = c.id
                WHERE LOWER(p.problem_id) = LOWER(?)
                """,
                (problem_id.strip(),),
            ).fetchone()

    if row is None:
        # Fallback for Gym / non-problemset problems synced in user_submissions (e.g. 102961U)
        with db_session(db_path) as conn:
            if canonical_handle is not None:
                sub_row = conn.execute(
                    """
                    SELECT problem_id, contest_id, problem_index, problem_name AS name,
                           problem_rating AS rating, tags_json,
                           COUNT(*) AS user_attempts,
                           MAX(CASE WHEN verdict = 'OK' THEN 1 ELSE 0 END) AS is_solved
                    FROM user_submissions
                    WHERE handle = ? AND LOWER(problem_id) = LOWER(?)
                    GROUP BY problem_id
                    """,
                    (canonical_handle, problem_id.strip()),
                ).fetchone()
            else:
                sub_row = conn.execute(
                    """
                    SELECT problem_id, contest_id, problem_index, problem_name AS name,
                           problem_rating AS rating, tags_json,
                           0 AS user_attempts, 0 AS is_solved
                    FROM user_submissions
                    WHERE LOWER(problem_id) = LOWER(?)
                    ORDER BY creation_time_seconds DESC
                    LIMIT 1
                    """,
                    (problem_id.strip(),),
                ).fetchone()

        if sub_row is None:
            raise HTTPException(
                status_code=404,
                detail=f"Problem '{problem_id}' not found in local SQLite cache.",
            )

        try:
            sub_tags = json.loads(sub_row["tags_json"]) if sub_row["tags_json"] else []
        except ValueError:
            sub_tags = []

        attempts = int(sub_row["user_attempts"] or 0)
        is_solved = int(sub_row["is_solved"] or 0)
        c_id = sub_row["contest_id"]
        is_gym = c_id is not None and c_id >= 100000
        return {
            "problem_id": sub_row["problem_id"],
            "contest_id": c_id,
            "problem_index": sub_row["problem_index"],
            "name": sub_row["name"],
            "problem_type": "GYM" if is_gym else "PROGRAMMING",
            "points": None,
            "rating": sub_row["rating"],
            "solved_count": 0,
            "tags": sub_tags,
            "contest_name": f"Codeforces Gym #{c_id}" if is_gym else None,
            "contest_start_time": None,
            "user_status": (
                ("solved" if is_solved > 0 else "attempted" if attempts > 0 else "unsolved")
                if canonical_handle is not None
                else None
            ),
            "user_attempts": attempts if canonical_handle is not None else None,
            "updated_at": "",
            "contest": (
                {
                    "id": c_id,
                    "name": f"Codeforces Gym #{c_id}" if is_gym else f"Contest #{c_id}",
                    "type": "GYM" if is_gym else None,
                    "phase": None,
                    "start_time_seconds": None,
                }
                if c_id is not None
                else None
            ),
        }

    data = _serialize_problem_row(row, has_user=canonical_handle is not None)
    data["contest"] = (
        {
            "id": row["contest_id"],
            "name": row["contest_name"],
            "type": row["contest_type"],
            "phase": row["contest_phase"],
            "start_time_seconds": row["contest_start_time"],
        }
        if row["contest_id"] is not None
        else None
    )
    return data


@router.get("/contests")
def list_contests(
    request: Request,
    phase: str | None = Query(default=None, max_length=40),
    search: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    where_clauses: list[str] = []
    params: list[Any] = []
    if phase:
        where_clauses.append("phase = ?")
        params.append(phase)
    if search and search.strip():
        q = f"%{search.strip()}%"
        where_clauses.append("(CAST(id AS TEXT) LIKE ? OR name LIKE ?)")
        params.extend([q, q])

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""

    with db_session(db_path) as conn:
        total = conn.execute(
            f"SELECT COUNT(*) FROM contests {where_sql}",
            params,
        ).fetchone()[0]
        rows = conn.execute(
            f"""
            SELECT id, name, type, phase, frozen, duration_seconds, start_time_seconds, updated_at
            FROM contests
            {where_sql}
            ORDER BY COALESCE(start_time_seconds, 0) DESC, id DESC
            LIMIT ? OFFSET ?
            """,
            [*params, limit, offset],
        ).fetchall()

    return {
        "items": [dict(r) for r in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/tags")
def list_tags(request: Request) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    with db_session(db_path) as conn:
        rows = conn.execute(
            """
            SELECT tag, COUNT(*) AS count
            FROM problem_tags
            GROUP BY tag
            ORDER BY count DESC, tag ASC
            """
        ).fetchall()

    return {"items": [dict(r) for r in rows]}
