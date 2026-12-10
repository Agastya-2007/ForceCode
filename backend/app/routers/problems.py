import json
from typing import Any, Literal
from fastapi import APIRouter, HTTPException, Query, Request

from app.db import db_session
from app.services.cf_client import CodeforcesAPIError
from app.services.sync_service import sync_codeforces_catalog

router = APIRouter(prefix="/api", tags=["codeforces"])


def _serialize_problem_row(row: Any) -> dict[str, Any]:
    tags: list[str]
    try:
        tags = json.loads(row["tags_json"]) if row["tags_json"] else []
    except ValueError:
        tags = []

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
    join_sql = "LEFT JOIN contests c ON p.contest_id = c.id"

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

    with db_session(db_path) as conn:
        total = conn.execute(
            f"SELECT COUNT(*) FROM problems p {join_sql} {where_sql}",
            params,
        ).fetchone()[0]

        rows = conn.execute(
            f"""
            SELECT p.*, c.name AS contest_name, c.start_time_seconds AS contest_start_time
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
        "items": [_serialize_problem_row(row) for row in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
        "synced_at": sync_row["last_synced_at"] if sync_row else None,
        "sync_status": sync_row["status"] if sync_row else "never",
    }


@router.get("/problems/{problem_id}")
def get_problem(request: Request, problem_id: str) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    with db_session(db_path) as conn:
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
        raise HTTPException(
            status_code=404,
            detail=f"Problem '{problem_id}' not found in local SQLite cache.",
        )

    data = _serialize_problem_row(row)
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
