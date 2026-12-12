"""Private local learning & practice service (notes, bookmarks, lists, study plans, revisions).

Privacy rule: All user-authored learning records are scoped to ``owner_id``
(default ``'local_default'``) and are strictly isolated from public Codeforces
handle lookups. Passing ``handle=...`` only overlays public solved/attempted status
metadata onto problems; it never reads or switches private notes, bookmarks, lists,
or revision records.
"""

from datetime import date, datetime, timezone
import json
from pathlib import Path
import re
import secrets
from typing import Any

from app.data.curated_plans import CURATED_STUDY_PLANS, CuratedStudyPlanSpec
from app.db import db_session

LOCAL_OWNER_ID = "local_default"
OWNER_SCOPE = "local_private"
PROBLEM_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

VALID_REVISION_REASONS = frozenset(
    {
        "solved_with_hints",
        "solved_independently",
        "important",
        "difficult",
        "retry_needed",
    }
)


class LearningValidationError(ValueError):
    """Raised when a learning resource request fails validation."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def _now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _validate_problem_id(problem_id: str) -> str:
    cleaned = problem_id.strip()
    if not PROBLEM_ID_RE.match(cleaned):
        raise LearningValidationError("Invalid problem_id format.", status_code=400)
    return cleaned


def _validate_iso_date(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not ISO_DATE_RE.match(cleaned):
        raise LearningValidationError("next_revision_date must be YYYY-MM-DD.", status_code=400)
    try:
        date.fromisoformat(cleaned)
    except ValueError as exc:
        raise LearningValidationError("next_revision_date is not a valid calendar date.", status_code=400) from exc
    return cleaned


def _slugify(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.strip().lower()).strip("-")
    return (base[:36] or "list") + "-" + secrets.token_hex(3)


def _resolve_problem_status_map(conn: Any, handle: str | None) -> tuple[str | None, dict[str, tuple[str, int]]]:
    """Read-only lookup of public Codeforces submission verdicts for status badges."""
    if not handle or not handle.strip():
        return None, {}

    user_row = conn.execute(
        "SELECT handle FROM users WHERE handle_lower = LOWER(?)",
        (handle.strip(),),
    ).fetchone()
    if user_row is None:
        return None, {}

    canonical = user_row["handle"]
    rows = conn.execute(
        """
        SELECT problem_id,
               COUNT(*) AS attempts,
               MAX(CASE WHEN verdict = 'OK' THEN 1 ELSE 0 END) AS is_solved
        FROM user_submissions
        WHERE handle = ?
        GROUP BY problem_id
        """,
        (canonical,),
    ).fetchall()

    status_map: dict[str, tuple[str, int]] = {}
    for row in rows:
        attempts = int(row["attempts"] or 0)
        is_solved = int(row["is_solved"] or 0)
        status = "solved" if is_solved > 0 else ("attempted" if attempts > 0 else "unsolved")
        status_map[row["problem_id"]] = (status, attempts)
    return canonical, status_map


def _fetch_problem_metadata_map(conn: Any, problem_ids: list[str]) -> dict[str, dict[str, Any]]:
    if not problem_ids:
        return {}
    unique_ids = list(dict.fromkeys(problem_ids))
    placeholders = ",".join("?" for _ in unique_ids)
    rows = conn.execute(
        f"""
        SELECT p.problem_id, p.contest_id, p.problem_index, p.name, p.problem_type,
               p.rating, p.solved_count, p.tags_json, c.name AS contest_name
        FROM problems p
        LEFT JOIN contests c ON p.contest_id = c.id
        WHERE p.problem_id IN ({placeholders})
        """,
        unique_ids,
    ).fetchall()

    result: dict[str, dict[str, Any]] = {}
    for row in rows:
        try:
            tags = json.loads(row["tags_json"]) if row["tags_json"] else []
        except ValueError:
            tags = []
        result[row["problem_id"]] = {
            "problem_id": row["problem_id"],
            "contest_id": row["contest_id"],
            "problem_index": row["problem_index"],
            "name": row["name"],
            "problem_type": row["problem_type"],
            "rating": row["rating"],
            "solved_count": row["solved_count"],
            "tags": tags,
            "contest_name": row["contest_name"],
        }
    return result


def _status_tuple(
    problem_id: str,
    canonical_handle: str | None,
    status_map: dict[str, tuple[str, int]],
) -> tuple[str | None, int | None]:
    if not canonical_handle:
        return None, None
    return status_map.get(problem_id, ("unsolved", 0))


# ==============================================================================
# PERSONAL NOTES (LOCAL PRIVATE)
# ==============================================================================


def list_note_summaries(db_path: Path, owner_id: str = LOCAL_OWNER_ID) -> dict[str, Any]:
    with db_session(db_path) as conn:
        rows = conn.execute(
            """
            SELECT problem_id, updated_at, time_complexity, space_complexity
            FROM problem_notes
            WHERE owner_id = ?
            ORDER BY updated_at DESC
            """,
            (owner_id,),
        ).fetchall()

    return {
        "owner_scope": OWNER_SCOPE,
        "items": [
            {
                "problem_id": r["problem_id"],
                "updated_at": r["updated_at"],
                "time_complexity": r["time_complexity"],
                "space_complexity": r["space_complexity"],
            }
            for r in rows
        ],
    }


def get_problem_note(
    db_path: Path, problem_id: str, owner_id: str = LOCAL_OWNER_ID
) -> dict[str, Any]:
    pid = _validate_problem_id(problem_id)
    with db_session(db_path) as conn:
        row = conn.execute(
            """
            SELECT * FROM problem_notes
            WHERE owner_id = ? AND problem_id = ?
            """,
            (owner_id, pid),
        ).fetchone()

    if row is None:
        return {
            "exists": False,
            "owner_scope": OWNER_SCOPE,
            "problem_id": pid,
            "content_markdown": "",
            "approach": "",
            "mistakes": "",
            "time_complexity": "",
            "space_complexity": "",
            "code_snippet": "",
            "created_at": None,
            "updated_at": None,
        }

    return {
        "exists": True,
        "owner_scope": OWNER_SCOPE,
        "problem_id": row["problem_id"],
        "content_markdown": row["content_markdown"],
        "approach": row["approach"],
        "mistakes": row["mistakes"],
        "time_complexity": row["time_complexity"],
        "space_complexity": row["space_complexity"],
        "code_snippet": row["code_snippet"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def upsert_problem_note(
    db_path: Path,
    problem_id: str,
    payload: dict[str, Any],
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    pid = _validate_problem_id(problem_id)
    now = _now_iso()

    content_markdown = str(payload.get("content_markdown") or "")[:100000]
    approach = str(payload.get("approach") or "")[:30000]
    mistakes = str(payload.get("mistakes") or "")[:30000]
    time_complexity = str(payload.get("time_complexity") or "").strip()[:120]
    space_complexity = str(payload.get("space_complexity") or "").strip()[:120]
    code_snippet = str(payload.get("code_snippet") or "")[:60000]

    with db_session(db_path) as conn:
        existing = conn.execute(
            "SELECT created_at FROM problem_notes WHERE owner_id = ? AND problem_id = ?",
            (owner_id, pid),
        ).fetchone()
        created_at = existing["created_at"] if existing else now
        conn.execute(
            """
            INSERT INTO problem_notes (
                owner_id, problem_id, content_markdown, approach, mistakes,
                time_complexity, space_complexity, code_snippet, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(owner_id, problem_id) DO UPDATE SET
                content_markdown = excluded.content_markdown,
                approach = excluded.approach,
                mistakes = excluded.mistakes,
                time_complexity = excluded.time_complexity,
                space_complexity = excluded.space_complexity,
                code_snippet = excluded.code_snippet,
                updated_at = excluded.updated_at
            """,
            (
                owner_id,
                pid,
                content_markdown,
                approach,
                mistakes,
                time_complexity,
                space_complexity,
                code_snippet,
                created_at,
                now,
            ),
        )

    return get_problem_note(db_path, pid, owner_id=owner_id)


def delete_problem_note(
    db_path: Path, problem_id: str, owner_id: str = LOCAL_OWNER_ID
) -> bool:
    pid = _validate_problem_id(problem_id)
    with db_session(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM problem_notes WHERE owner_id = ? AND problem_id = ?",
            (owner_id, pid),
        )
        return cur.rowcount > 0


# ==============================================================================
# BOOKMARKS (LOCAL PRIVATE)
# ==============================================================================


def _clean_labels(raw: Any) -> list[str]:
    if not isinstance(raw, list):
        return []
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in raw:
        label = str(item).strip()[:40]
        if label and label.lower() not in seen:
            seen.add(label.lower())
            cleaned.append(label)
        if len(cleaned) >= 12:
            break
    return cleaned


def list_bookmarks(
    db_path: Path,
    *,
    search: str | None = None,
    category: str | None = None,
    label: str | None = None,
    handle: str | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    with db_session(db_path) as conn:
        rows = conn.execute(
            """
            SELECT b.problem_id, b.category, b.labels_json, b.created_at, b.updated_at,
                   p.contest_id, p.problem_index, p.name, p.rating, p.solved_count, p.tags_json,
                   c.name AS contest_name
            FROM bookmarks b
            LEFT JOIN problems p ON b.problem_id = p.problem_id
            LEFT JOIN contests c ON p.contest_id = c.id
            WHERE b.owner_id = ?
            ORDER BY b.updated_at DESC
            """,
            (owner_id,),
        ).fetchall()
        canonical_handle, status_map = _resolve_problem_status_map(conn, handle)

    categories_set: set[str] = set()
    labels_set: set[str] = set()
    items: list[dict[str, Any]] = []

    q = (search or "").strip().lower()
    cat_filter = (category or "").strip()
    label_filter = (label or "").strip().lower()

    for row in rows:
        cat = row["category"] or "General"
        try:
            labels = json.loads(row["labels_json"]) if row["labels_json"] else []
        except ValueError:
            labels = []
        try:
            tags = json.loads(row["tags_json"]) if row["tags_json"] else []
        except ValueError:
            tags = []

        categories_set.add(cat)
        for lbl in labels:
            labels_set.add(lbl)

        pid = row["problem_id"]
        pname = row["name"] or pid

        if q and q not in pid.lower() and q not in pname.lower() and not any(q in l.lower() for l in labels):
            continue
        if cat_filter and cat_filter != "all" and cat != cat_filter:
            continue
        if label_filter and label_filter != "all" and not any(l.lower() == label_filter for l in labels):
            continue

        user_status, user_attempts = _status_tuple(pid, canonical_handle, status_map)
        items.append(
            {
                "problem_id": pid,
                "category": cat,
                "labels": labels,
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
                "name": pname,
                "contest_id": row["contest_id"],
                "problem_index": row["problem_index"],
                "rating": row["rating"],
                "solved_count": row["solved_count"] or 0,
                "tags": tags,
                "contest_name": row["contest_name"],
                "user_status": user_status,
                "user_attempts": user_attempts,
            }
        )

    return {
        "owner_scope": OWNER_SCOPE,
        "items": items,
        "total": len(items),
        "all_count": len(rows),
        "categories": sorted(categories_set),
        "labels": sorted(labels_set, key=str.lower),
    }


def upsert_bookmark(
    db_path: Path,
    problem_id: str,
    category: str = "General",
    labels: list[str] | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    pid = _validate_problem_id(problem_id)
    cleaned_cat = (category or "General").strip()[:48] or "General"
    cleaned_labels = _clean_labels(labels or [])
    now = _now_iso()

    with db_session(db_path) as conn:
        existing = conn.execute(
            "SELECT created_at FROM bookmarks WHERE owner_id = ? AND problem_id = ?",
            (owner_id, pid),
        ).fetchone()
        created_at = existing["created_at"] if existing else now
        conn.execute(
            """
            INSERT INTO bookmarks (owner_id, problem_id, category, labels_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(owner_id, problem_id) DO UPDATE SET
                category = excluded.category,
                labels_json = excluded.labels_json,
                updated_at = excluded.updated_at
            """,
            (owner_id, pid, cleaned_cat, json.dumps(cleaned_labels), created_at, now),
        )

    res = list_bookmarks(db_path, owner_id=owner_id)
    for item in res["items"]:
        if item["problem_id"] == pid:
            return item
    raise LearningValidationError("Bookmark saved but could not be reloaded.", status_code=500)


def delete_bookmark(
    db_path: Path, problem_id: str, owner_id: str = LOCAL_OWNER_ID
) -> bool:
    pid = _validate_problem_id(problem_id)
    with db_session(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM bookmarks WHERE owner_id = ? AND problem_id = ?",
            (owner_id, pid),
        )
        return cur.rowcount > 0


def migrate_bookmarks(
    db_path: Path, problem_ids: list[str], owner_id: str = LOCAL_OWNER_ID
) -> dict[str, Any]:
    now = _now_iso()
    imported = 0
    with db_session(db_path) as conn:
        for raw_pid in problem_ids[:500]:
            cleaned = str(raw_pid).strip()
            if not PROBLEM_ID_RE.match(cleaned):
                continue
            cur = conn.execute(
                """
                INSERT INTO bookmarks (owner_id, problem_id, category, labels_json, created_at, updated_at)
                VALUES (?, ?, 'General', '[]', ?, ?)
                ON CONFLICT DO NOTHING
                """,
                (owner_id, cleaned, now, now),
            )
            if cur.rowcount > 0:
                imported += 1

    return {"imported_count": imported, "bookmarks": list_bookmarks(db_path, owner_id=owner_id)}


# ==============================================================================
# CUSTOM STUDY LISTS (LOCAL PRIVATE)
# ==============================================================================


def _serialize_study_list(
    conn: Any,
    list_row: Any,
    canonical_handle: str | None,
    status_map: dict[str, tuple[str, int]],
    *,
    include_items: bool,
) -> dict[str, Any]:
    item_rows = conn.execute(
        """
        SELECT problem_id, position, note, added_at
        FROM study_list_items
        WHERE list_id = ?
        ORDER BY position ASC, added_at ASC
        """,
        (list_row["id"],),
    ).fetchall()

    pids = [r["problem_id"] for r in item_rows]
    meta_map = _fetch_problem_metadata_map(conn, pids) if include_items else {}

    solved_count = 0
    attempted_count = 0
    next_unsolved_id: str | None = pids[0] if pids else None
    found_unsolved = False
    serialized_items: list[dict[str, Any]] = []

    for r in item_rows:
        pid = r["problem_id"]
        u_status, u_attempts = _status_tuple(pid, canonical_handle, status_map)
        if u_status == "solved":
            solved_count += 1
        elif u_status == "attempted":
            attempted_count += 1

        if not found_unsolved and canonical_handle and u_status != "solved":
            next_unsolved_id = pid
            found_unsolved = True

        if include_items:
            meta = meta_map.get(pid)
            serialized_items.append(
                {
                    "problem_id": pid,
                    "position": r["position"],
                    "note": r["note"],
                    "added_at": r["added_at"],
                    "name": meta["name"] if meta else pid,
                    "contest_id": meta["contest_id"] if meta else None,
                    "problem_index": meta["problem_index"] if meta else None,
                    "rating": meta["rating"] if meta else None,
                    "tags": meta["tags"] if meta else [],
                    "user_status": u_status,
                    "user_attempts": u_attempts,
                }
            )

    total = len(item_rows)
    completion_pct = round((solved_count / total) * 100, 1) if total > 0 and canonical_handle else 0.0

    payload: dict[str, Any] = {
        "id": list_row["id"],
        "owner_scope": OWNER_SCOPE,
        "title": list_row["title"],
        "description": list_row["description"],
        "category": list_row["category"],
        "item_count": total,
        "solved_count": solved_count,
        "attempted_count": attempted_count,
        "completion_pct": completion_pct,
        "continue_problem_id": next_unsolved_id,
        "problem_ids": pids,
        "created_at": list_row["created_at"],
        "updated_at": list_row["updated_at"],
    }
    if include_items:
        payload["items"] = serialized_items
    return payload


def list_study_lists(
    db_path: Path,
    handle: str | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    with db_session(db_path) as conn:
        rows = conn.execute(
            """
            SELECT * FROM study_lists
            WHERE owner_id = ?
            ORDER BY updated_at DESC, created_at DESC
            """,
            (owner_id,),
        ).fetchall()
        canonical_handle, status_map = _resolve_problem_status_map(conn, handle)
        items = [
            _serialize_study_list(conn, row, canonical_handle, status_map, include_items=True)
            for row in rows
        ]

    return {"owner_scope": OWNER_SCOPE, "items": items}


def get_study_list(
    db_path: Path,
    list_id: str,
    handle: str | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any] | None:
    with db_session(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM study_lists WHERE id = ? AND owner_id = ?",
            (list_id, owner_id),
        ).fetchone()
        if row is None:
            return None
        canonical_handle, status_map = _resolve_problem_status_map(conn, handle)
        return _serialize_study_list(conn, row, canonical_handle, status_map, include_items=True)


def create_study_list(
    db_path: Path,
    title: str,
    description: str = "",
    category: str = "Custom",
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    cleaned_title = title.strip()[:120]
    if not cleaned_title:
        raise LearningValidationError("List title cannot be empty.", status_code=400)
    list_id = _slugify(cleaned_title)
    now = _now_iso()

    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO study_lists (id, owner_id, title, description, is_curated, category, created_at, updated_at)
            VALUES (?, ?, ?, ?, 0, ?, ?, ?)
            """,
            (list_id, owner_id, cleaned_title, description.strip()[:500], category.strip()[:48] or "Custom", now, now),
        )

    created = get_study_list(db_path, list_id, owner_id=owner_id)
    assert created is not None
    return created


def update_study_list(
    db_path: Path,
    list_id: str,
    title: str | None = None,
    description: str | None = None,
    category: str | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any] | None:
    with db_session(db_path) as conn:
        existing = conn.execute(
            "SELECT * FROM study_lists WHERE id = ? AND owner_id = ?",
            (list_id, owner_id),
        ).fetchone()
        if existing is None:
            return None

        next_title = existing["title"] if title is None else title.strip()[:120]
        if not next_title:
            raise LearningValidationError("List title cannot be empty.", status_code=400)
        next_desc = existing["description"] if description is None else description.strip()[:500]
        next_cat = existing["category"] if category is None else (category.strip()[:48] or "Custom")

        conn.execute(
            """
            UPDATE study_lists
            SET title = ?, description = ?, category = ?, updated_at = ?
            WHERE id = ? AND owner_id = ?
            """,
            (next_title, next_desc, next_cat, _now_iso(), list_id, owner_id),
        )

    return get_study_list(db_path, list_id, owner_id=owner_id)


def delete_study_list(
    db_path: Path, list_id: str, owner_id: str = LOCAL_OWNER_ID
) -> bool:
    with db_session(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM study_lists WHERE id = ? AND owner_id = ?",
            (list_id, owner_id),
        )
        return cur.rowcount > 0


def add_problem_to_list(
    db_path: Path,
    list_id: str,
    problem_id: str,
    note: str = "",
    handle: str | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    pid = _validate_problem_id(problem_id)
    now = _now_iso()
    with db_session(db_path) as conn:
        owner_row = conn.execute(
            "SELECT id FROM study_lists WHERE id = ? AND owner_id = ?",
            (list_id, owner_id),
        ).fetchone()
        if owner_row is None:
            raise LearningValidationError("Custom list not found.", status_code=404)

        existing_item = conn.execute(
            "SELECT position FROM study_list_items WHERE list_id = ? AND problem_id = ?",
            (list_id, pid),
        ).fetchone()
        if existing_item is None:
            max_row = conn.execute(
                "SELECT COALESCE(MAX(position), -1) AS max_pos FROM study_list_items WHERE list_id = ?",
                (list_id,),
            ).fetchone()
            next_pos = int(max_row["max_pos"]) + 1
            conn.execute(
                """
                INSERT INTO study_list_items (list_id, problem_id, position, note, added_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (list_id, pid, next_pos, note.strip()[:300], now),
            )
            conn.execute(
                "UPDATE study_lists SET updated_at = ? WHERE id = ?",
                (now, list_id),
            )

    updated = get_study_list(db_path, list_id, handle=handle, owner_id=owner_id)
    assert updated is not None
    return updated


def remove_problem_from_list(
    db_path: Path,
    list_id: str,
    problem_id: str,
    handle: str | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    pid = _validate_problem_id(problem_id)
    now = _now_iso()
    with db_session(db_path) as conn:
        owner_row = conn.execute(
            "SELECT id FROM study_lists WHERE id = ? AND owner_id = ?",
            (list_id, owner_id),
        ).fetchone()
        if owner_row is None:
            raise LearningValidationError("Custom list not found.", status_code=404)

        conn.execute(
            "DELETE FROM study_list_items WHERE list_id = ? AND problem_id = ?",
            (list_id, pid),
        )
        remaining = conn.execute(
            "SELECT problem_id FROM study_list_items WHERE list_id = ? ORDER BY position ASC",
            (list_id,),
        ).fetchall()
        for idx, r in enumerate(remaining):
            conn.execute(
                "UPDATE study_list_items SET position = ? WHERE list_id = ? AND problem_id = ?",
                (idx, list_id, r["problem_id"]),
            )
        conn.execute("UPDATE study_lists SET updated_at = ? WHERE id = ?", (now, list_id))

    updated = get_study_list(db_path, list_id, handle=handle, owner_id=owner_id)
    assert updated is not None
    return updated


def reorder_study_list(
    db_path: Path,
    list_id: str,
    ordered_problem_ids: list[str],
    handle: str | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    now = _now_iso()
    with db_session(db_path) as conn:
        owner_row = conn.execute(
            "SELECT id FROM study_lists WHERE id = ? AND owner_id = ?",
            (list_id, owner_id),
        ).fetchone()
        if owner_row is None:
            raise LearningValidationError("Custom list not found.", status_code=404)

        existing_rows = conn.execute(
            "SELECT problem_id FROM study_list_items WHERE list_id = ? ORDER BY position ASC",
            (list_id,),
        ).fetchall()
        existing_set = [r["problem_id"] for r in existing_rows]

        # Build canonical new sequence: requested IDs present in list, followed by any omitted ones
        seen: set[str] = set()
        new_order: list[str] = []
        for raw_pid in ordered_problem_ids:
            pid = raw_pid.strip()
            if pid in existing_set and pid not in seen:
                seen.add(pid)
                new_order.append(pid)
        for pid in existing_set:
            if pid not in seen:
                seen.add(pid)
                new_order.append(pid)

        for idx, pid in enumerate(new_order):
            conn.execute(
                "UPDATE study_list_items SET position = ? WHERE list_id = ? AND problem_id = ?",
                (idx, list_id, pid),
            )
        conn.execute("UPDATE study_lists SET updated_at = ? WHERE id = ?", (now, list_id))

    updated = get_study_list(db_path, list_id, handle=handle, owner_id=owner_id)
    assert updated is not None
    return updated


# ==============================================================================
# CURATED STUDY PLANS (VERIFIED DB ENRICHMENT)
# ==============================================================================


def _serialize_curated_plan(
    spec: CuratedStudyPlanSpec,
    meta_map: dict[str, dict[str, Any]],
    canonical_handle: str | None,
    status_map: dict[str, tuple[str, int]],
) -> dict[str, Any]:
    items: list[dict[str, Any]] = []
    solved_count = 0
    attempted_count = 0
    continue_id: str | None = spec.problems[0].problem_id if spec.problems else None
    found_unsolved = False

    for idx, prob in enumerate(spec.problems):
        meta = meta_map.get(prob.problem_id)
        u_status, u_attempts = _status_tuple(prob.problem_id, canonical_handle, status_map)
        if u_status == "solved":
            solved_count += 1
        elif u_status == "attempted":
            attempted_count += 1
        if not found_unsolved and canonical_handle and u_status != "solved":
            continue_id = prob.problem_id
            found_unsolved = True

        items.append(
            {
                "order": idx + 1,
                "problem_id": prob.problem_id,
                "name": meta["name"] if meta else prob.fallback_name,
                "rating": meta["rating"] if meta else prob.fallback_rating,
                "tags": meta["tags"] if meta else list(spec.topics[:2]),
                "solved_count": meta["solved_count"] if meta else 0,
                "contest_name": meta["contest_name"] if meta else None,
                "stage": prob.stage,
                "rationale": prob.rationale,
                "user_status": u_status,
                "user_attempts": u_attempts,
            }
        )

    total = len(items)
    completion_pct = round((solved_count / total) * 100, 1) if total > 0 and canonical_handle else 0.0

    return {
        "id": spec.id,
        "title": spec.title,
        "subtitle": spec.subtitle,
        "category": spec.category,
        "level": spec.level,
        "estimated_hours": spec.estimated_hours,
        "topics": list(spec.topics),
        "disclaimer": spec.disclaimer,
        "problem_count": total,
        "solved_count": solved_count,
        "attempted_count": attempted_count,
        "completion_pct": completion_pct,
        "continue_problem_id": continue_id,
        "items": items,
    }


def list_curated_plans(db_path: Path, handle: str | None = None) -> dict[str, Any]:
    all_pids = [p.problem_id for plan in CURATED_STUDY_PLANS for p in plan.problems]
    with db_session(db_path) as conn:
        meta_map = _fetch_problem_metadata_map(conn, all_pids)
        canonical_handle, status_map = _resolve_problem_status_map(conn, handle)

    plans = [
        _serialize_curated_plan(spec, meta_map, canonical_handle, status_map)
        for spec in CURATED_STUDY_PLANS
    ]
    return {"items": plans, "total": len(plans), "handle": canonical_handle}


# ==============================================================================
# REVISION QUEUE & CALENDAR (LOCAL PRIVATE)
# ==============================================================================


def list_revisions(
    db_path: Path,
    *,
    reason: str | None = None,
    status: str | None = None,
    due_filter: str | None = None,
    date_filter: str | None = None,
    handle: str | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    with db_session(db_path) as conn:
        rows = conn.execute(
            """
            SELECT r.*, p.contest_id, p.problem_index, p.name, p.rating, p.tags_json
            FROM revision_items r
            LEFT JOIN problems p ON r.problem_id = p.problem_id
            WHERE r.owner_id = ?
            ORDER BY
                r.completed ASC,
                CASE WHEN r.next_revision_date IS NULL THEN 1 ELSE 0 END ASC,
                r.next_revision_date ASC,
                r.updated_at DESC
            """,
            (owner_id,),
        ).fetchall()
        canonical_handle, status_map = _resolve_problem_status_map(conn, handle)

    today_str = date.today().isoformat()
    reason_f = (reason or "all").strip()
    status_f = (status or "all").strip()
    due_f = (due_filter or "all").strip()
    date_f = (date_filter or "").strip()

    calendar_counts: dict[str, int] = {}
    pending_count = 0
    completed_count = 0
    due_today_or_overdue = 0
    items: list[dict[str, Any]] = []

    for row in rows:
        is_completed = bool(row["completed"])
        next_dt = row["next_revision_date"]
        if is_completed:
            completed_count += 1
        else:
            pending_count += 1
            if next_dt:
                calendar_counts[next_dt] = calendar_counts.get(next_dt, 0) + 1
                if next_dt <= today_str:
                    due_today_or_overdue += 1

        if reason_f != "all" and row["reason"] != reason_f:
            continue
        if status_f == "pending" and is_completed:
            continue
        if status_f == "completed" and not is_completed:
            continue
        if due_f == "due" and (is_completed or not next_dt or next_dt > today_str):
            continue
        if date_f and next_dt != date_f:
            continue

        try:
            tags = json.loads(row["tags_json"]) if row["tags_json"] else []
        except ValueError:
            tags = []

        pid = row["problem_id"]
        u_status, u_attempts = _status_tuple(pid, canonical_handle, status_map)
        items.append(
            {
                "problem_id": pid,
                "name": row["name"] or pid,
                "contest_id": row["contest_id"],
                "problem_index": row["problem_index"],
                "rating": row["rating"],
                "tags": tags,
                "reason": row["reason"],
                "next_revision_date": next_dt,
                "last_revised_at": row["last_revised_at"],
                "revision_count": int(row["revision_count"] or 0),
                "completed": is_completed,
                "is_overdue": bool(not is_completed and next_dt and next_dt < today_str),
                "is_due_today": bool(not is_completed and next_dt == today_str),
                "notes": row["notes"],
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
                "user_status": u_status,
                "user_attempts": u_attempts,
            }
        )

    return {
        "owner_scope": OWNER_SCOPE,
        "items": items,
        "summary": {
            "total": len(rows),
            "pending": pending_count,
            "completed": completed_count,
            "due_today_or_overdue": due_today_or_overdue,
        },
        "calendar_counts": calendar_counts,
    }


def upsert_revision(
    db_path: Path,
    problem_id: str,
    payload: dict[str, Any],
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    pid = _validate_problem_id(problem_id)
    reason = str(payload.get("reason") or "important").strip()
    if reason not in VALID_REVISION_REASONS:
        raise LearningValidationError("Invalid revision reason.", status_code=400)
    next_date = _validate_iso_date(payload.get("next_revision_date"))
    completed = 1 if bool(payload.get("completed", False)) else 0
    notes = str(payload.get("notes") or "").strip()[:1000]
    now = _now_iso()

    with db_session(db_path) as conn:
        existing = conn.execute(
            "SELECT * FROM revision_items WHERE owner_id = ? AND problem_id = ?",
            (owner_id, pid),
        ).fetchone()
        created_at = existing["created_at"] if existing else now
        rev_count = int(existing["revision_count"]) if existing else 0
        last_revised = existing["last_revised_at"] if existing else None

        conn.execute(
            """
            INSERT INTO revision_items (
                owner_id, problem_id, reason, next_revision_date, last_revised_at,
                revision_count, completed, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(owner_id, problem_id) DO UPDATE SET
                reason = excluded.reason,
                next_revision_date = excluded.next_revision_date,
                completed = excluded.completed,
                notes = excluded.notes,
                updated_at = excluded.updated_at
            """,
            (
                owner_id,
                pid,
                reason,
                next_date,
                last_revised,
                rev_count,
                completed,
                notes,
                created_at,
                now,
            ),
        )

    res = list_revisions(db_path, owner_id=owner_id)
    for item in res["items"]:
        if item["problem_id"] == pid:
            return item
    raise LearningValidationError("Revision saved but could not be reloaded.", status_code=500)


def complete_revision(
    db_path: Path,
    problem_id: str,
    next_revision_date: str | None = None,
    mark_completed: bool = True,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any] | None:
    pid = _validate_problem_id(problem_id)
    validated_next = _validate_iso_date(next_revision_date)
    now = _now_iso()

    with db_session(db_path) as conn:
        existing = conn.execute(
            "SELECT * FROM revision_items WHERE owner_id = ? AND problem_id = ?",
            (owner_id, pid),
        ).fetchone()
        if existing is None:
            return None

        new_count = int(existing["revision_count"] or 0) + 1
        final_next = validated_next if validated_next is not None else existing["next_revision_date"]
        completed_flag = 1 if (mark_completed and validated_next is None) else 0
        if not mark_completed:
            completed_flag = 0

        conn.execute(
            """
            UPDATE revision_items
            SET revision_count = ?, last_revised_at = ?, next_revision_date = ?, completed = ?, updated_at = ?
            WHERE owner_id = ? AND problem_id = ?
            """,
            (new_count, now, final_next, completed_flag, now, owner_id, pid),
        )

    res = list_revisions(db_path, owner_id=owner_id)
    for item in res["items"]:
        if item["problem_id"] == pid:
            return item
    return None


def delete_revision(
    db_path: Path, problem_id: str, owner_id: str = LOCAL_OWNER_ID
) -> bool:
    pid = _validate_problem_id(problem_id)
    with db_session(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM revision_items WHERE owner_id = ? AND problem_id = ?",
            (owner_id, pid),
        )
        return cur.rowcount > 0
