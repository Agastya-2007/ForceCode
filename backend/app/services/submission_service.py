"""Phase 9: Official Codeforces submission intents, rate-limited verdict tracking, and private source imports."""

from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import secrets
from typing import Any

from app.config import Settings
from app.db import db_session
from app.services.cf_client import CodeforcesAPIError, CodeforcesClient
from app.services.learning_service import PROBLEM_ID_RE
from app.services.sync_service import _build_problem_id, _safe_int
from app.services.user_sync_service import sync_user_profile

MAX_SUBMISSION_BYTES = 65536
MAX_IMPORTED_SOURCE_BYTES = 131072
CF_SUBMISSION_URL_RE = re.compile(
    r"^https://codeforces\.com/(?:contest/\d+/submission/\d+|gym/\d+/submission/\d+|problemset/submission/\d+/\d+)/?$"
)

SUPPORTED_LANGUAGE_MAP: dict[str, dict[str, str]] = {
    "cpp17": {"label": "GNU C++17", "cf_family": "cpp", "cf_standard_hint": "C++17"},
    "cpp20": {"label": "GNU C++20", "cf_family": "cpp", "cf_standard_hint": "C++20"},
    "python3": {"label": "Python 3", "cf_family": "python", "cf_standard_hint": "Python 3"},
    "pypy3": {"label": "PyPy 3", "cf_family": "pypy", "cf_standard_hint": "PyPy 3"},
    "java21": {"label": "Java", "cf_family": "java", "cf_standard_hint": "Java"},
}


class SubmissionError(Exception):
    """Raised when a Phase 9 submission workflow step fails validation or authorization."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = 400,
        code: str = "submission_error",
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.extra = extra or {}


def _now_dt() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _now_iso() -> str:
    return _now_dt().isoformat()


def _parse_iso_unix(iso_str: str) -> int:
    try:
        return int(datetime.fromisoformat(iso_str).timestamp())
    except Exception:
        return int(_now_dt().timestamp())


def _infer_lang_family(cf_programming_lang: str | None) -> str:
    lowered = (cf_programming_lang or "").lower()
    if "pypy" in lowered:
        return "pypy"
    if "python" in lowered:
        return "python"
    if "java" in lowered:
        return "java"
    if "c++" in lowered or "g++" in lowered or "clang++" in lowered:
        return "cpp"
    return "other"


def _resolve_problem_target(
    db_path: Path,
    problem_id: str,
    *,
    allow_live_contest_handoff: bool,
) -> dict[str, Any]:
    cleaned = problem_id.strip()
    if not cleaned or not PROBLEM_ID_RE.match(cleaned):
        raise SubmissionError(
            "Invalid problem ID format.",
            status_code=400,
            code="invalid_problem_id",
        )
    if cleaned.lower().startswith("acmsguru"):
        raise SubmissionError(
            "acmsguru archive problems are not supported by the standard Codeforces submit form pre-fill.",
            status_code=400,
            code="unsupported_problem_variant",
        )

    contest_id: int | None = None
    problem_index = ""
    contest_phase: str | None = None
    contest_name: str | None = None
    canonical_id = cleaned

    with db_session(db_path) as conn:
        row = conn.execute(
            """
            SELECT p.problem_id, p.contest_id, p.problem_index, c.phase AS contest_phase, c.name AS contest_name
            FROM problems p
            LEFT JOIN contests c ON p.contest_id = c.id
            WHERE LOWER(p.problem_id) = LOWER(?)
            LIMIT 1
            """,
            (cleaned,),
        ).fetchone()

        if row:
            canonical_id = str(row["problem_id"])
            contest_id = _safe_int(row["contest_id"])
            problem_index = str(row["problem_index"] or "").strip()
            contest_phase = str(row["contest_phase"]) if row["contest_phase"] else None
            contest_name = str(row["contest_name"]) if row["contest_name"] else None
        else:
            # Support Gym / non-catalog problems already opened by numeric contestId + index (e.g. 102961U)
            m = re.fullmatch(r"(\d+)([A-Za-z][A-Za-z0-9]*)", cleaned)
            if m:
                contest_id = int(m.group(1))
                problem_index = m.group(2).upper()
                canonical_id = f"{contest_id}{problem_index}"
                c_row = conn.execute(
                    "SELECT phase, name FROM contests WHERE id = ?",
                    (contest_id,),
                ).fetchone()
                if c_row:
                    contest_phase = str(c_row["phase"]) if c_row["phase"] else None
                    contest_name = str(c_row["name"]) if c_row["name"] else None

    if contest_id is None or not problem_index:
        raise SubmissionError(
            "Missing Codeforces contest ID or problem index for submission pre-fill.",
            status_code=400,
            code="unsupported_problem_variant",
        )

    if contest_phase == "CODING" and not allow_live_contest_handoff:
        raise SubmissionError(
            "Submission pre-fill during live contests (CODING phase) is disabled by ForceCode settings.",
            status_code=403,
            code="live_contest_disabled",
        )

    if contest_id >= 100000:
        target_mode = "gym"
        submit_url = f"https://codeforces.com/gym/{contest_id}/submit"
    elif contest_phase == "CODING":
        target_mode = "contest"
        submit_url = f"https://codeforces.com/contest/{contest_id}/submit"
    else:
        target_mode = "problemset"
        submit_url = "https://codeforces.com/problemset/submit"

    return {
        "problem_id": canonical_id,
        "contest_id": contest_id,
        "problem_index": problem_index,
        "target_mode": target_mode,
        "submit_url": submit_url,
        "contest_phase": contest_phase,
        "contest_name": contest_name,
    }


def _serialize_intent(row: Any) -> dict[str, Any]:
    try:
        candidates = json.loads(row["candidates_json"]) if row["candidates_json"] else []
    except ValueError:
        candidates = []

    return {
        "id": row["id"],
        "owner_id": row["owner_id"],
        "cf_handle": row["cf_handle"],
        "problem_id": row["problem_id"],
        "contest_id": row["contest_id"],
        "problem_index": row["problem_index"],
        "language_id": row["language_id"],
        "language_label": SUPPORTED_LANGUAGE_MAP.get(row["language_id"], {}).get(
            "label", row["language_id"]
        ),
        "handoff_source_code": row["handoff_source_code"],
        "source_sha256": row["source_sha256"],
        "submit_url": row["submit_url"],
        "target_mode": row["target_mode"],
        "contest_phase": row["contest_phase"],
        "baseline_submission_id": row["baseline_submission_id"],
        "official_submission_id": row["official_submission_id"],
        "linkage_mode": row["linkage_mode"],
        "status": row["status"],
        "verdict": row["verdict"],
        "programming_language": row["programming_language"],
        "passed_test_count": row["passed_test_count"],
        "time_consumed_millis": row["time_consumed_millis"],
        "memory_consumed_bytes": row["memory_consumed_bytes"],
        "submission_time_seconds": row["submission_time_seconds"],
        "candidates": candidates,
        "status_note": row["status_note"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _match_submission_problem(
    sub: dict[str, Any],
    *,
    contest_id: int | None,
    problem_index: str,
) -> bool:
    prob = sub.get("problem") if isinstance(sub.get("problem"), dict) else {}
    sub_cid = _safe_int(sub.get("contestId")) or _safe_int(prob.get("contestId"))
    sub_idx = str(prob.get("index") or "").strip().upper()
    if contest_id is not None and sub_cid != contest_id:
        return False
    return sub_idx == problem_index.strip().upper()


def _match_submission_author(sub: dict[str, Any], handle: str) -> bool:
    author = sub.get("author") if isinstance(sub.get("author"), dict) else {}
    members = author.get("members") if isinstance(author.get("members"), list) else []
    target_lower = handle.strip().lower()
    return any(
        isinstance(m, dict) and str(m.get("handle") or "").strip().lower() == target_lower
        for m in members
    )


def _submission_to_candidate(sub: dict[str, Any], problem_id: str) -> dict[str, Any]:
    return {
        "submission_id": _safe_int(sub.get("id")),
        "problem_id": problem_id,
        "contest_id": _safe_int(sub.get("contestId")),
        "verdict": sub.get("verdict"),
        "programming_language": str(sub.get("programmingLanguage") or ""),
        "passed_test_count": _safe_int(sub.get("passedTestCount")),
        "time_consumed_millis": _safe_int(sub.get("timeConsumedMillis")),
        "memory_consumed_bytes": _safe_int(sub.get("memoryConsumedBytes")),
        "creation_time_seconds": _safe_int(sub.get("creationTimeSeconds")) or 0,
    }


def _status_from_verdict(verdict: str | None) -> str:
    if verdict is None:
        return "in_queue"
    if str(verdict).upper() == "TESTING":
        return "testing"
    return "terminal"


async def create_submission_intent(
    db_path: Path,
    settings: Settings,
    *,
    owner_id: str,
    cf_handle: str,
    problem_id: str,
    language_id: str,
    source_code: str,
    cf_client: CodeforcesClient | None = None,
) -> dict[str, Any]:
    if not settings.submissions_enabled:
        raise SubmissionError(
            "Official Codeforces submission handoff is currently disabled in server configuration.",
            status_code=503,
            code="submissions_disabled",
        )

    lang_key = language_id.strip().lower()
    if lang_key not in SUPPORTED_LANGUAGE_MAP:
        raise SubmissionError(
            f"Unsupported compiler choice '{language_id}'. Select C++17, C++20, Python 3, PyPy 3, or Java.",
            status_code=400,
            code="unsupported_language",
        )

    if not source_code or not source_code.strip():
        raise SubmissionError(
            "Source code cannot be empty before submitting.",
            status_code=400,
            code="empty_source",
        )
    if len(source_code.encode("utf-8")) > MAX_SUBMISSION_BYTES:
        raise SubmissionError(
            "Source code exceeds the 64 KB safety limit.",
            status_code=400,
            code="source_too_large",
        )

    target = _resolve_problem_target(
        db_path,
        problem_id,
        allow_live_contest_handoff=settings.allow_live_contest_handoff,
    )
    source_sha256 = hashlib.sha256(source_code.encode("utf-8")).hexdigest()
    now_iso = _now_iso()

    with db_session(db_path) as conn:
        # Prevent accidental duplicate submission intents while an identical handoff/tracking is active
        dup = conn.execute(
            """
            SELECT * FROM submission_intents
            WHERE owner_id = ?
              AND LOWER(problem_id) = LOWER(?)
              AND language_id = ?
              AND source_sha256 = ?
              AND status IN ('awaiting_submission', 'in_queue', 'testing')
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (owner_id, target["problem_id"], lang_key, source_sha256),
        ).fetchone()
        if dup is not None:
            age_secs = int(_now_dt().timestamp()) - _parse_iso_unix(str(dup["created_at"]))
            if age_secs < 600:
                raise SubmissionError(
                    "An active submission handoff for this exact problem, language, and code already exists.",
                    status_code=409,
                    code="duplicate_intent",
                    extra={"existing_intent": _serialize_intent(dup)},
                )

        baseline_row = conn.execute(
            "SELECT MAX(submission_id) AS max_id FROM user_submissions WHERE LOWER(handle) = LOWER(?)",
            (cf_handle,),
        ).fetchone()
        baseline_id = _safe_int(baseline_row["max_id"]) if baseline_row else None

    # Refresh baseline safely from Codeforces API if no cached submissions exist or to ensure no prior sub is misattributed
    if cf_client is not None:
        try:
            recent = await cf_client.fetch_user_status(cf_handle, from_index=1, count=5)
            api_max = max((_safe_int(s.get("id")) or 0 for s in recent if isinstance(s, dict)), default=0)
            if api_max > (baseline_id or 0):
                baseline_id = api_max
        except CodeforcesAPIError:
            # Non-fatal when offline/rate-limited; local cached max_id or timestamp window still guards matching
            pass

    intent_id = f"subint_{secrets.token_hex(8)}"
    live_note = (
        "Live contest (CODING phase) detected: confirm contest registration and rules directly on Codeforces before submitting. "
        if target["contest_phase"] == "CODING"
        else ""
    )
    status_note = (
        f"{live_note}Immutable handoff snapshot recorded in ForceCode. Review on Codeforces and click Submit there."
    )

    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO submission_intents (
                id, owner_id, cf_handle, problem_id, contest_id, problem_index,
                language_id, handoff_source_code, source_sha256, submit_url, target_mode,
                contest_phase, baseline_submission_id, official_submission_id, linkage_mode,
                status, status_note, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'unlinked', 'awaiting_submission', ?, ?, ?)
            """,
            (
                intent_id,
                owner_id,
                cf_handle,
                target["problem_id"],
                target["contest_id"],
                target["problem_index"],
                lang_key,
                source_code,
                source_sha256,
                target["submit_url"],
                target["target_mode"],
                target["contest_phase"],
                baseline_id or 0,
                status_note,
                now_iso,
                now_iso,
            ),
        )
        created = conn.execute(
            "SELECT * FROM submission_intents WHERE id = ?",
            (intent_id,),
        ).fetchone()

    return _serialize_intent(created)


def list_submission_intents(
    db_path: Path,
    *,
    owner_id: str,
    problem_id: str | None = None,
    limit: int = 20,
) -> list[dict[str, Any]]:
    with db_session(db_path) as conn:
        if problem_id and problem_id.strip():
            rows = conn.execute(
                """
                SELECT * FROM submission_intents
                WHERE owner_id = ? AND LOWER(problem_id) = LOWER(?)
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (owner_id, problem_id.strip(), limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT * FROM submission_intents
                WHERE owner_id = ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (owner_id, limit),
            ).fetchall()
    return [_serialize_intent(r) for r in rows]


def _get_owned_intent_or_404(db_path: Path, *, owner_id: str, intent_id: str) -> Any:
    with db_session(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM submission_intents WHERE id = ? AND owner_id = ?",
            (intent_id, owner_id),
        ).fetchone()
    if row is None:
        raise SubmissionError(
            "Submission intent not found for your verified account.",
            status_code=404,
            code="intent_not_found",
        )
    return row


async def link_browser_submission(
    db_path: Path,
    cf_client: CodeforcesClient,
    *,
    owner_id: str,
    verified_handle: str,
    intent_id: str,
    official_submission_id: int,
    browser_handle: str | None = None,
) -> dict[str, Any]:
    if official_submission_id <= 0:
        raise SubmissionError("Invalid Codeforces submission ID.", status_code=400, code="invalid_submission_id")

    if browser_handle and browser_handle.strip().lower() != verified_handle.strip().lower():
        raise SubmissionError(
            f"Browser account (@{browser_handle}) does not match verified ForceCode account (@{verified_handle}).",
            status_code=403,
            code="account_mismatch",
        )

    row = _get_owned_intent_or_404(db_path, owner_id=owner_id, intent_id=intent_id)
    baseline = int(row["baseline_submission_id"] or 0)
    if official_submission_id <= baseline:
        raise SubmissionError(
            f"Submission #{official_submission_id} predates this ForceCode handoff (baseline #{baseline}).",
            status_code=409,
            code="stale_submission_id",
        )

    matched_sub: dict[str, Any] | None = None
    try:
        recent = await cf_client.fetch_user_status(verified_handle, from_index=1, count=25)
        for sub in recent:
            if isinstance(sub, dict) and _safe_int(sub.get("id")) == official_submission_id:
                matched_sub = sub
                break
    except CodeforcesAPIError:
        matched_sub = None

    now_iso = _now_iso()
    profile_synced = False

    if matched_sub is not None:
        if not _match_submission_author(matched_sub, verified_handle):
            raise SubmissionError(
                f"Official submission #{official_submission_id} does not belong to @{verified_handle}.",
                status_code=403,
                code="submission_owner_mismatch",
            )
        if not _match_submission_problem(
            matched_sub,
            contest_id=row["contest_id"],
            problem_index=row["problem_index"],
        ):
            raise SubmissionError(
                f"Official submission #{official_submission_id} is for a different problem than {row['problem_id']}.",
                status_code=409,
                code="submission_problem_mismatch",
            )

        verdict = matched_sub.get("verdict")
        next_status = _status_from_verdict(verdict)
        note = (
            f"Exact submission #{official_submission_id} verified via official Codeforces API."
            if next_status == "terminal"
            else f"Submission #{official_submission_id} detected on Codeforces and verified. Tracking live verdict..."
        )
        with db_session(db_path) as conn:
            conn.execute(
                """
                UPDATE submission_intents
                SET official_submission_id = ?,
                    linkage_mode = 'browser_exact',
                    status = ?,
                    verdict = ?,
                    programming_language = ?,
                    passed_test_count = ?,
                    time_consumed_millis = ?,
                    memory_consumed_bytes = ?,
                    submission_time_seconds = ?,
                    candidates_json = '[]',
                    status_note = ?,
                    updated_at = ?
                WHERE id = ? AND owner_id = ?
                """,
                (
                    official_submission_id,
                    next_status,
                    verdict,
                    str(matched_sub.get("programmingLanguage") or ""),
                    _safe_int(matched_sub.get("passedTestCount")),
                    _safe_int(matched_sub.get("timeConsumedMillis")),
                    _safe_int(matched_sub.get("memoryConsumedBytes")),
                    _safe_int(matched_sub.get("creationTimeSeconds")),
                    note,
                    now_iso,
                    intent_id,
                    owner_id,
                ),
            )

        if next_status == "terminal":
            try:
                await sync_user_profile(db_path, cf_client, verified_handle, incremental=True)
                profile_synced = True
            except CodeforcesAPIError:
                profile_synced = False
    else:
        # Codeforces user.status can lag 1-2s behind instant redirect; mark in_queue and validate strictly on next poll
        with db_session(db_path) as conn:
            conn.execute(
                """
                UPDATE submission_intents
                SET official_submission_id = ?,
                    linkage_mode = 'browser_exact',
                    status = 'in_queue',
                    status_note = ?,
                    updated_at = ?
                WHERE id = ? AND owner_id = ?
                """,
                (
                    official_submission_id,
                    f"Captured submission #{official_submission_id} from Codeforces. Verifying against official user.status...",
                    now_iso,
                    intent_id,
                    owner_id,
                ),
            )

    updated = _get_owned_intent_or_404(db_path, owner_id=owner_id, intent_id=intent_id)
    res = _serialize_intent(updated)
    res["profile_synced"] = profile_synced
    return res


async def track_submission_intent(
    db_path: Path,
    cf_client: CodeforcesClient,
    *,
    owner_id: str,
    verified_handle: str,
    intent_id: str,
) -> dict[str, Any]:
    row = _get_owned_intent_or_404(db_path, owner_id=owner_id, intent_id=intent_id)
    current_status = str(row["status"])
    if current_status in ("terminal", "cancelled"):
        res = _serialize_intent(row)
        res["profile_synced"] = False
        return res

    now_iso = _now_iso()
    profile_synced = False
    linked_id = _safe_int(row["official_submission_id"])

    try:
        recent = await cf_client.fetch_user_status(verified_handle, from_index=1, count=30)
    except CodeforcesAPIError as exc:
        raise SubmissionError(
            exc.message,
            status_code=503 if exc.is_rate_limited or exc.status_code >= 500 else exc.status_code,
            code="rate_limited" if exc.is_rate_limited else "tracking_api_error",
            extra={"rate_limited": exc.is_rate_limited},
        ) from exc

    if linked_id is not None:
        matched_sub = next(
            (s for s in recent if isinstance(s, dict) and _safe_int(s.get("id")) == linked_id),
            None,
        )
        if matched_sub is not None:
            if not _match_submission_author(matched_sub, verified_handle) or not _match_submission_problem(
                matched_sub,
                contest_id=row["contest_id"],
                problem_index=row["problem_index"],
            ):
                # Reject spoofed or cross-problem browser link cleanly!
                with db_session(db_path) as conn:
                    conn.execute(
                        """
                        UPDATE submission_intents
                        SET official_submission_id = NULL,
                            linkage_mode = 'unlinked',
                            status = 'needs_confirmation',
                            status_note = ?,
                            updated_at = ?
                        WHERE id = ? AND owner_id = ?
                        """,
                        (
                            f"Rejected unverified linkage for #{linked_id}: submission author or problem did not match {row['problem_id']}.",
                            now_iso,
                            intent_id,
                            owner_id,
                        ),
                    )
            else:
                verdict = matched_sub.get("verdict")
                next_status = _status_from_verdict(verdict)
                passed = _safe_int(matched_sub.get("passedTestCount"))
                if next_status == "in_queue":
                    note = f"Submission #{linked_id} is in Codeforces queue..."
                elif next_status == "testing":
                    note = (
                        f"Submission #{linked_id} testing on test {(passed or 0) + 1}..."
                        if passed is not None
                        else f"Submission #{linked_id} is currently testing on Codeforces..."
                    )
                else:
                    note = f"Official verdict recorded for submission #{linked_id}: {verdict}."

                with db_session(db_path) as conn:
                    conn.execute(
                        """
                        UPDATE submission_intents
                        SET status = ?,
                            verdict = ?,
                            programming_language = ?,
                            passed_test_count = ?,
                            time_consumed_millis = ?,
                            memory_consumed_bytes = ?,
                            submission_time_seconds = ?,
                            status_note = ?,
                            updated_at = ?
                        WHERE id = ? AND owner_id = ?
                        """,
                        (
                            next_status,
                            verdict,
                            str(matched_sub.get("programmingLanguage") or ""),
                            passed,
                            _safe_int(matched_sub.get("timeConsumedMillis")),
                            _safe_int(matched_sub.get("memoryConsumedBytes")),
                            _safe_int(matched_sub.get("creationTimeSeconds")),
                            note,
                            now_iso,
                            intent_id,
                            owner_id,
                        ),
                    )
                if next_status == "terminal":
                    try:
                        await sync_user_profile(db_path, cf_client, verified_handle, incremental=True)
                        profile_synced = True
                    except CodeforcesAPIError:
                        profile_synced = False
    else:
        # Unlinked: search strictly for candidates WITHOUT auto-binding code snapshot to submission_id!
        baseline = int(row["baseline_submission_id"] or 0)
        created_ts = _parse_iso_unix(str(row["created_at"]))
        candidates: list[dict[str, Any]] = []
        for sub in recent:
            if not isinstance(sub, dict):
                continue
            sid = _safe_int(sub.get("id"))
            cts = _safe_int(sub.get("creationTimeSeconds")) or 0
            if sid is None or sid <= baseline:
                continue
            if cts < created_ts - 120:
                continue
            if not _match_submission_author(sub, verified_handle):
                continue
            if not _match_submission_problem(
                sub,
                contest_id=row["contest_id"],
                problem_index=row["problem_index"],
            ):
                continue
            candidates.append(_submission_to_candidate(sub, str(row["problem_id"])))

        if candidates:
            with db_session(db_path) as conn:
                conn.execute(
                    """
                    UPDATE submission_intents
                    SET status = 'needs_confirmation',
                        candidates_json = ?,
                        status_note = ?,
                        updated_at = ?
                    WHERE id = ? AND owner_id = ?
                    """,
                    (
                        json.dumps(candidates[:10]),
                        f"Found {len(candidates)} recent candidate submission(s) for {row['problem_id']} without exact browser capture. Confirm which submission ID you actually submitted on Codeforces.",
                        now_iso,
                        intent_id,
                        owner_id,
                    ),
                )

    updated = _get_owned_intent_or_404(db_path, owner_id=owner_id, intent_id=intent_id)
    res = _serialize_intent(updated)
    res["profile_synced"] = profile_synced
    return res


async def confirm_submission_candidate(
    db_path: Path,
    cf_client: CodeforcesClient,
    *,
    owner_id: str,
    verified_handle: str,
    intent_id: str,
    official_submission_id: int,
) -> dict[str, Any]:
    row = _get_owned_intent_or_404(db_path, owner_id=owner_id, intent_id=intent_id)
    baseline = int(row["baseline_submission_id"] or 0)
    if official_submission_id <= baseline:
        raise SubmissionError(
            "Selected submission predates this handoff intent.",
            status_code=400,
            code="stale_submission_id",
        )

    recent = await cf_client.fetch_user_status(verified_handle, from_index=1, count=40)
    matched = next(
        (s for s in recent if isinstance(s, dict) and _safe_int(s.get("id")) == official_submission_id),
        None,
    )
    if matched is None:
        raise SubmissionError(
            f"Submission #{official_submission_id} was not found in @{verified_handle}'s recent Codeforces submissions.",
            status_code=404,
            code="submission_not_found",
        )
    if not _match_submission_author(matched, verified_handle) or not _match_submission_problem(
        matched,
        contest_id=row["contest_id"],
        problem_index=row["problem_index"],
    ):
        raise SubmissionError(
            f"Submission #{official_submission_id} does not match @{verified_handle} and {row['problem_id']}.",
            status_code=403,
            code="submission_mismatch",
        )

    verdict = matched.get("verdict")
    next_status = _status_from_verdict(verdict)
    now_iso = _now_iso()
    note = (
        f"User-confirmed association with submission #{official_submission_id}. Note: ForceCode handoff snapshot may differ if edited on Codeforces."
    )

    with db_session(db_path) as conn:
        conn.execute(
            """
            UPDATE submission_intents
            SET official_submission_id = ?,
                linkage_mode = 'user_confirmed',
                status = ?,
                verdict = ?,
                programming_language = ?,
                passed_test_count = ?,
                time_consumed_millis = ?,
                memory_consumed_bytes = ?,
                submission_time_seconds = ?,
                candidates_json = '[]',
                status_note = ?,
                updated_at = ?
            WHERE id = ? AND owner_id = ?
            """,
            (
                official_submission_id,
                next_status,
                verdict,
                str(matched.get("programmingLanguage") or ""),
                _safe_int(matched.get("passedTestCount")),
                _safe_int(matched.get("timeConsumedMillis")),
                _safe_int(matched.get("memoryConsumedBytes")),
                _safe_int(matched.get("creationTimeSeconds")),
                note,
                now_iso,
                intent_id,
                owner_id,
            ),
        )

    profile_synced = False
    if next_status == "terminal":
        try:
            await sync_user_profile(db_path, cf_client, verified_handle, incremental=True)
            profile_synced = True
        except CodeforcesAPIError:
            profile_synced = False

    updated = _get_owned_intent_or_404(db_path, owner_id=owner_id, intent_id=intent_id)
    res = _serialize_intent(updated)
    res["profile_synced"] = profile_synced
    return res


def cancel_submission_tracking(
    db_path: Path,
    *,
    owner_id: str,
    intent_id: str,
) -> dict[str, Any]:
    row = _get_owned_intent_or_404(db_path, owner_id=owner_id, intent_id=intent_id)
    now_iso = _now_iso()
    if str(row["status"]) != "terminal":
        with db_session(db_path) as conn:
            conn.execute(
                """
                UPDATE submission_intents
                SET status = 'cancelled',
                    status_note = 'Stopped local tracking in ForceCode. (Does not cancel any submission already sent on Codeforces.)',
                    updated_at = ?
                WHERE id = ? AND owner_id = ?
                """,
                (now_iso, intent_id, owner_id),
            )
    updated = _get_owned_intent_or_404(db_path, owner_id=owner_id, intent_id=intent_id)
    return _serialize_intent(updated)


def save_imported_submission_source(
    db_path: Path,
    *,
    owner_id: str,
    verified_handle: str,
    submission_id: int,
    problem_id: str,
    contest_id: int | None,
    author_handle: str,
    programming_language: str,
    source_code: str,
    source_url: str,
) -> dict[str, Any]:
    if submission_id <= 0:
        raise SubmissionError("Invalid submission ID.", status_code=400, code="invalid_submission_id")
    if not CF_SUBMISSION_URL_RE.match(source_url.strip()):
        raise SubmissionError(
            "Source URL must be an official Codeforces submission page.",
            status_code=400,
            code="invalid_source_url",
        )
    if author_handle.strip().lower() != verified_handle.strip().lower():
        raise SubmissionError(
            f"Refused import: submission #{submission_id} author (@{author_handle}) does not match verified account (@{verified_handle}).",
            status_code=403,
            code="author_mismatch",
        )
    if not source_code or len(source_code.encode("utf-8")) > MAX_IMPORTED_SOURCE_BYTES:
        raise SubmissionError(
            "Imported source code must be non-empty and under 128 KB.",
            status_code=400,
            code="invalid_source_size",
        )

    now_iso = _now_iso()
    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO submission_sources (
                owner_id, submission_id, problem_id, contest_id, author_handle,
                programming_language, source_code, source_url, imported_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(owner_id, submission_id) DO UPDATE SET
                problem_id = excluded.problem_id,
                contest_id = excluded.contest_id,
                author_handle = excluded.author_handle,
                programming_language = excluded.programming_language,
                source_code = excluded.source_code,
                source_url = excluded.source_url,
                imported_at = excluded.imported_at
            """,
            (
                owner_id,
                submission_id,
                problem_id.strip(),
                contest_id,
                author_handle.strip(),
                programming_language.strip(),
                source_code,
                source_url.strip(),
                now_iso,
            ),
        )
        saved = conn.execute(
            "SELECT * FROM submission_sources WHERE owner_id = ? AND submission_id = ?",
            (owner_id, submission_id),
        ).fetchone()
    return dict(saved)


def get_imported_submission_source(
    db_path: Path,
    *,
    owner_id: str,
    submission_id: int,
) -> dict[str, Any] | None:
    with db_session(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM submission_sources WHERE owner_id = ? AND submission_id = ?",
            (owner_id, submission_id),
        ).fetchone()
    return dict(row) if row else None


def delete_imported_submission_source(
    db_path: Path,
    *,
    owner_id: str,
    submission_id: int,
) -> bool:
    with db_session(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM submission_sources WHERE owner_id = ? AND submission_id = ?",
            (owner_id, submission_id),
        )
    return cur.rowcount > 0
