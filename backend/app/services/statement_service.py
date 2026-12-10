from datetime import datetime, timezone
import json
from pathlib import Path
import re
from typing import Any
from urllib.parse import urlparse

from app.db import db_session

PROBLEM_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")
PUBLIC_CF_PATH_RE = re.compile(
    r"^/(?:"
    r"problemset/problem/\d+/[A-Za-z0-9]+|"
    r"contest/\d+/problem/[A-Za-z0-9]+|"
    r"gym/\d+/problem/[A-Za-z0-9]+|"
    r"problemsets/acmsguru/problem/\d+/[A-Za-z0-9]+"
    r")/?$"
)

MAX_STATEMENT_CHARS = 250_000
MAX_SECTION_CHARS = 100_000
MAX_SAMPLES = 50
MAX_SAMPLE_CHARS = 100_000


class StatementValidationError(Exception):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def validate_problem_id(problem_id: str) -> str:
    cleaned = problem_id.strip()
    if not PROBLEM_ID_RE.match(cleaned):
        raise StatementValidationError("Invalid problem identifier format.", 400)
    return cleaned


def validate_public_codeforces_url(source_url: str) -> str:
    cleaned = source_url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme != "https" or parsed.netloc.lower() != "codeforces.com":
        raise StatementValidationError(
            "Source URL must be a valid https://codeforces.com problem URL.",
            400,
        )
    if "/group/" in parsed.path.lower() or "/mashup/" in parsed.path.lower():
        raise StatementValidationError(
            "Private group or mashup problem content cannot be cached.",
            403,
        )
    if not PUBLIC_CF_PATH_RE.match(parsed.path):
        raise StatementValidationError(
            "URL does not match a supported public Codeforces problem, Gym, or acmsguru path.",
            400,
        )
    return f"https://codeforces.com{parsed.path.rstrip('/')}"


def extract_problem_id_from_url(source_url: str) -> str:
    normalized = validate_public_codeforces_url(source_url)
    path = urlparse(normalized).path.strip("/")
    parts = path.split("/")
    if parts[0] == "problemsets" and parts[1] == "acmsguru":
        return f"acmsguru-{parts[-1]}"
    return f"{parts[-2]}{parts[-1]}"


def _validate_samples(samples: list[dict[str, Any]]) -> list[dict[str, str]]:
    if len(samples) > MAX_SAMPLES:
        raise StatementValidationError(
            f"Too many sample cases (max {MAX_SAMPLES}).",
            413,
        )
    cleaned: list[dict[str, str]] = []
    for item in samples:
        if not isinstance(item, dict):
            raise StatementValidationError("Each sample test case must be an object.", 400)
        inp = item.get("input")
        out = item.get("output")
        if not isinstance(inp, str) or not isinstance(out, str):
            raise StatementValidationError(
                "Each sample test case must include string 'input' and 'output'.",
                400,
            )
        if len(inp) > MAX_SAMPLE_CHARS or len(out) > MAX_SAMPLE_CHARS:
            raise StatementValidationError("Sample input/output exceeds maximum allowed size.", 413)
        cleaned.append({"input": inp, "output": out})
    return cleaned


def _serialize_statement_row(row: Any) -> dict[str, Any]:
    try:
        samples = json.loads(row["samples_json"]) if row["samples_json"] else []
    except ValueError:
        samples = []
    return {
        "problem_id": row["problem_id"],
        "title": row["title"],
        "time_limit": row["time_limit"],
        "memory_limit": row["memory_limit"],
        "input_format_label": row["input_format_label"],
        "output_format_label": row["output_format_label"],
        "statement_html": row["statement_html"],
        "input_spec_html": row["input_spec_html"],
        "output_spec_html": row["output_spec_html"],
        "notes_html": row["notes_html"],
        "samples": samples,
        "source_url": row["source_url"],
        "import_source": row["import_source"],
        "size_bytes": row["size_bytes"],
        "imported_at": row["imported_at"],
    }


def save_problem_statement(
    db_path: Path,
    *,
    problem_id: str,
    title: str,
    time_limit: str | None,
    memory_limit: str | None,
    input_format_label: str | None,
    output_format_label: str | None,
    statement_html: str,
    input_spec_html: str | None,
    output_spec_html: str | None,
    notes_html: str | None,
    samples: list[dict[str, Any]],
    source_url: str,
    import_source: str,
    is_restricted: bool = False,
) -> dict[str, Any]:
    if is_restricted:
        raise StatementValidationError(
            "Restricted or private problem statements cannot be stored in cache.",
            403,
        )

    valid_id = validate_problem_id(problem_id)
    valid_url = validate_public_codeforces_url(source_url)

    clean_title = title.strip()[:300]
    if not clean_title:
        raise StatementValidationError("Problem title cannot be empty.", 400)

    if len(statement_html) > MAX_STATEMENT_CHARS:
        raise StatementValidationError("Statement HTML exceeds 250 KB limit.", 413)
    for label, sec in (
        ("input_spec_html", input_spec_html),
        ("output_spec_html", output_spec_html),
        ("notes_html", notes_html),
    ):
        if sec and len(sec) > MAX_SECTION_CHARS:
            raise StatementValidationError(f"{label} exceeds 100 KB limit.", 413)

    if import_source not in ("extension", "manual", "companion"):
        raise StatementValidationError("Unsupported import_source.", 400)

    clean_samples = _validate_samples(samples)
    samples_json = json.dumps(clean_samples)
    now = _utc_now_iso()

    size_bytes = sum(
        len(s.encode("utf-8"))
        for s in (
            clean_title,
            statement_html,
            input_spec_html or "",
            output_spec_html or "",
            notes_html or "",
            samples_json,
        )
    )

    with db_session(db_path) as conn:
        # Preserve canonical problem_id casing from problems table if present
        prob_row = conn.execute(
            "SELECT problem_id FROM problems WHERE LOWER(problem_id) = LOWER(?)",
            (valid_id,),
        ).fetchone()
        canonical_id = prob_row["problem_id"] if prob_row else valid_id

        conn.execute(
            """
            INSERT INTO problem_statements (
                problem_id, title, time_limit, memory_limit,
                input_format_label, output_format_label,
                statement_html, input_spec_html, output_spec_html, notes_html,
                samples_json, source_url, import_source, is_restricted, size_bytes, imported_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
            ON CONFLICT(problem_id) DO UPDATE SET
                title = excluded.title,
                time_limit = excluded.time_limit,
                memory_limit = excluded.memory_limit,
                input_format_label = excluded.input_format_label,
                output_format_label = excluded.output_format_label,
                statement_html = excluded.statement_html,
                input_spec_html = excluded.input_spec_html,
                output_spec_html = excluded.output_spec_html,
                notes_html = excluded.notes_html,
                samples_json = excluded.samples_json,
                source_url = excluded.source_url,
                import_source = excluded.import_source,
                is_restricted = 0,
                size_bytes = excluded.size_bytes,
                imported_at = excluded.imported_at
            """,
            (
                canonical_id,
                clean_title,
                time_limit.strip()[:120] if time_limit else None,
                memory_limit.strip()[:120] if memory_limit else None,
                input_format_label.strip()[:120] if input_format_label else None,
                output_format_label.strip()[:120] if output_format_label else None,
                statement_html,
                input_spec_html,
                output_spec_html,
                notes_html,
                samples_json,
                valid_url,
                import_source,
                size_bytes,
                now,
            ),
        )
        saved = conn.execute(
            "SELECT * FROM problem_statements WHERE problem_id = ?",
            (canonical_id,),
        ).fetchone()

    return _serialize_statement_row(saved)


def get_problem_statement(db_path: Path, problem_id: str) -> dict[str, Any] | None:
    valid_id = validate_problem_id(problem_id)
    with db_session(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM problem_statements WHERE LOWER(problem_id) = LOWER(?)",
            (valid_id,),
        ).fetchone()
    return _serialize_statement_row(row) if row else None


def delete_problem_statement(db_path: Path, problem_id: str) -> bool:
    valid_id = validate_problem_id(problem_id)
    with db_session(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM problem_statements WHERE LOWER(problem_id) = LOWER(?)",
            (valid_id,),
        )
        return cur.rowcount > 0


def get_statement_cache_stats(db_path: Path) -> dict[str, int]:
    with db_session(db_path) as conn:
        row = conn.execute(
            "SELECT COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS bytes FROM problem_statements"
        ).fetchone()
    return {"cached_count": int(row["cnt"]), "total_bytes": int(row["bytes"])}
