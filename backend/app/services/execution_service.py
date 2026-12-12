"""Remote sandbox orchestration, output comparison policy, and local run history."""

import asyncio
from datetime import datetime, timezone
import json
from pathlib import Path
import secrets
from typing import Any

from app.config import Settings
from app.db import db_session
from app.services.execution_providers import (
    CANONICAL_LANGUAGES,
    ExecutionProvider,
    Judge0Provider,
    ProviderExecutionResult,
    ProviderInfrastructureError,
    WandboxProvider,
    normalize_language_key,
)
from app.services.learning_service import LOCAL_OWNER_ID, OWNER_SCOPE, PROBLEM_ID_RE

MAX_SOURCE_BYTES = 65536
MAX_IO_BYTES = 65536
MAX_CASES_PER_RUN = 8


class ExecutionValidationError(ValueError):
    """Raised when an execution request fails security or input validation."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def _now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def normalize_output(text: str) -> str:
    """Standard competitive programming whitespace normalization:
    - Normalize CRLF/CR to LF
    - Strip trailing whitespace on each line
    - Trim leading/trailing blank lines at EOF
    """
    normalized_lines = [line.rstrip() for line in text.replace("\r\n", "\n").replace("\r", "\n").split("\n")]
    while normalized_lines and normalized_lines[-1] == "":
        normalized_lines.pop()
    return "\n".join(normalized_lines)


def compare_outputs(
    expected: str | None,
    actual: str,
    mode: str,
) -> tuple[str, bool]:
    """Compare actual stdout against expected output.

    Returns `(verdict_status, whitespace_only_diff)`.
    When expected output is absent/empty, returns `('completed', False)` —
    never mislabeling unverified custom runs as 'passed'.
    """
    if expected is None or expected == "":
        return "completed", False

    exact_match = actual == expected
    normalized_match = normalize_output(actual) == normalize_output(expected)

    if mode == "exact":
        return ("passed" if exact_match else "wrong_output"), (not exact_match and normalized_match)

    return ("passed" if normalized_match else "wrong_output"), (not exact_match and normalized_match)


def build_providers(settings: Settings) -> list[ExecutionProvider]:
    providers: list[ExecutionProvider] = []
    if settings.judge0_enabled:
        providers.append(
            Judge0Provider(
                base_url=settings.judge0_url,
                enabled=True,
                api_key=settings.judge0_api_key,
                api_host=settings.judge0_api_host,
                timeout_seconds=settings.exec_timeout_seconds,
            )
        )
    if settings.wandbox_enabled:
        providers.append(
            WandboxProvider(
                base_url=settings.wandbox_url,
                enabled=True,
                timeout_seconds=settings.exec_timeout_seconds,
            )
        )
    return providers


async def get_runtimes_info(settings: Settings, providers: list[ExecutionProvider] | None = None) -> dict[str, Any]:
    active_providers = providers if providers is not None else build_providers(settings)
    provider_summaries: list[dict[str, Any]] = []
    merged_languages: dict[str, dict[str, Any]] = {}

    for provider in active_providers:
        langs = await provider.get_languages()
        provider_summaries.append(
            {
                "name": provider.name,
                "enabled": provider.enabled,
                "languages": [
                    {
                        "key": l.key,
                        "version_label": l.version_label,
                        "available": l.available,
                    }
                    for l in langs
                ],
            }
        )
        for l in langs:
            if l.key not in merged_languages and l.available:
                merged_languages[l.key] = {
                    "key": l.key,
                    "version_label": l.version_label,
                    "primary_provider": provider.name,
                }

    return {
        "languages": [
            merged_languages.get(
                k,
                {
                    "key": k,
                    "version_label": k.upper(),
                    "primary_provider": None,
                },
            )
            for k in CANONICAL_LANGUAGES
        ],
        "providers": provider_summaries,
        "limits": {
            "max_source_bytes": MAX_SOURCE_BYTES,
            "max_io_bytes": MAX_IO_BYTES,
            "max_cases_per_run": MAX_CASES_PER_RUN,
            "cpu_time_limit_seconds": 5.0,
            "memory_limit_kb": 262144,
        },
        "privacy_notice": (
            "When you click Run, only your source code, language selection, and test case inputs "
            "are sent to the configured remote execution sandbox (Judge0 CE primary; Wandbox fallback). "
            "Personal notes, Codeforces handle details, bookmarks, and credentials are never transmitted."
        ),
        "judge_disclaimer": (
            "Remote sandbox runs test only your selected sample or custom inputs. "
            "Sample output matching is NOT equivalent to an official Codeforces Accepted verdict, "
            "especially on constructive, interactive, or multiple-valid-answer problems."
        ),
    }


async def _run_case_with_providers(
    providers: list[ExecutionProvider],
    *,
    language: str,
    source_code: str,
    stdin: str,
    preferred_provider: str | None = None,
) -> tuple[ProviderExecutionResult, bool]:
    ordered = list(providers)
    if preferred_provider:
        ordered.sort(key=lambda p: 0 if p.name == preferred_provider else 1)

    errors: list[ProviderInfrastructureError] = []
    for idx, provider in enumerate(ordered):
        if not provider.enabled:
            continue
        try:
            res = await provider.execute_case(
                language=language,
                source_code=source_code,
                stdin=stdin,
            )
            used_fallback = idx > 0 or (len(errors) > 0)
            return res, used_fallback
        except ProviderInfrastructureError as exc:
            errors.append(exc)
            # Never blindly re-execute on a second provider if the first provider
            # may already have accepted/started execution (e.g., ReadTimeout).
            if exc.may_have_executed:
                raise exc
            continue

    if not errors:
        raise ProviderInfrastructureError(
            "No remote execution providers are currently enabled in backend configuration.",
            provider="none",
            status_code=503,
        )

    is_rate = any(e.is_rate_limited for e in errors)
    combined = " | ".join(f"{e.provider}: {e.message}" for e in errors)
    raise ProviderInfrastructureError(
        f"All configured execution providers failed ({combined}).",
        provider=errors[-1].provider,
        status_code=429 if is_rate else errors[-1].status_code,
        is_rate_limited=is_rate,
    )


async def execute_code_cases(
    *,
    db_path: Path,
    settings: Settings,
    problem_id: str,
    language: str,
    source_code: str,
    cases: list[dict[str, Any]],
    comparison_mode: str = "normalized",
    providers: list[ExecutionProvider] | None = None,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    cleaned_pid = problem_id.strip()
    if not PROBLEM_ID_RE.match(cleaned_pid):
        raise ExecutionValidationError("Invalid problem_id format.", status_code=400)

    lang_key = normalize_language_key(language)
    if lang_key not in CANONICAL_LANGUAGES:
        raise ExecutionValidationError(
            f"Unsupported language '{language}'. Supported: C++17, C++20, Python 3, Java.",
            status_code=400,
        )

    if not source_code.strip():
        raise ExecutionValidationError("Source code cannot be empty.", status_code=400)
    if len(source_code.encode("utf-8")) > MAX_SOURCE_BYTES:
        raise ExecutionValidationError(
            f"Source code exceeds maximum size limit ({MAX_SOURCE_BYTES // 1024} KB).",
            status_code=413,
        )

    if not cases or len(cases) > MAX_CASES_PER_RUN:
        raise ExecutionValidationError(
            f"Provide between 1 and {MAX_CASES_PER_RUN} test cases per run.",
            status_code=400,
        )

    if comparison_mode not in ("normalized", "exact"):
        raise ExecutionValidationError("comparison_mode must be 'normalized' or 'exact'.", status_code=400)

    today_utc_prefix = datetime.now(timezone.utc).date().isoformat()
    with db_session(db_path) as conn:
        daily_runs = int(
            conn.execute(
                "SELECT COUNT(*) FROM run_history WHERE owner_id = ? AND created_at >= ?",
                (owner_id, today_utc_prefix),
            ).fetchone()[0]
        )
    if daily_runs >= settings.exec_daily_user_limit:
        raise ExecutionValidationError(
            f"Daily execution quota reached ({settings.exec_daily_user_limit} runs per UTC day). Please try again tomorrow.",
            status_code=429,
        )

    for idx, c in enumerate(cases):
        inp = str(c.get("input") or "")
        exp = c.get("expected_output")
        if len(inp.encode("utf-8")) > MAX_IO_BYTES:
            raise ExecutionValidationError(
                f"Test case #{idx + 1} input exceeds {MAX_IO_BYTES // 1024} KB limit.",
                status_code=413,
            )
        if exp is not None and len(str(exp).encode("utf-8")) > MAX_IO_BYTES:
            raise ExecutionValidationError(
                f"Test case #{idx + 1} expected output exceeds {MAX_IO_BYTES // 1024} KB limit.",
                status_code=413,
            )

    active_providers = providers if providers is not None else build_providers(settings)
    if not any(p.enabled for p in active_providers):
        raise ProviderInfrastructureError(
            "All execution providers are disabled by backend configuration.",
            provider="none",
            status_code=503,
        )

    case_results: list[dict[str, Any]] = []
    sticky_provider: str | None = None
    used_fallback = False
    compile_error_shared: ProviderExecutionResult | None = None
    final_version_label = lang_key.upper()

    for idx, case in enumerate(cases):
        label = str(case.get("label") or f"Case {idx + 1}")[:48]
        is_custom = bool(case.get("is_custom", False))
        stdin = str(case.get("input") or "")
        expected_raw = case.get("expected_output")
        expected: str | None = None if expected_raw is None else str(expected_raw)

        if compile_error_shared is not None:
            case_results.append(
                {
                    "index": idx,
                    "label": label,
                    "is_custom": is_custom,
                    "status": "compile_error",
                    "stdin": stdin,
                    "expected_output": expected,
                    "actual_output": "",
                    "stderr": compile_error_shared.stderr,
                    "compile_output": compile_error_shared.compile_output,
                    "time_ms": None,
                    "memory_kb": None,
                    "whitespace_only_diff": False,
                    "provider_status": compile_error_shared.provider_status,
                }
            )
            continue

        if idx > 0:
            await asyncio.sleep(0.25)

        exec_res, case_fallback = await _run_case_with_providers(
            active_providers,
            language=lang_key,
            source_code=source_code,
            stdin=stdin,
            preferred_provider=sticky_provider,
        )
        sticky_provider = exec_res.provider
        final_version_label = exec_res.language_version
        if case_fallback:
            used_fallback = True

        if exec_res.status == "compile_error":
            compile_error_shared = exec_res
            case_status = "compile_error"
            whitespace_diff = False
        elif exec_res.status in ("time_limit", "memory_limit", "runtime_error"):
            case_status = exec_res.status
            whitespace_diff = False
        else:
            case_status, whitespace_diff = compare_outputs(expected, exec_res.stdout, comparison_mode)

        case_results.append(
            {
                "index": idx,
                "label": label,
                "is_custom": is_custom,
                "status": case_status,
                "stdin": stdin,
                "expected_output": expected,
                "actual_output": exec_res.stdout,
                "stderr": exec_res.stderr,
                "compile_output": exec_res.compile_output,
                "time_ms": exec_res.time_ms,
                "memory_kb": exec_res.memory_kb,
                "whitespace_only_diff": whitespace_diff,
                "provider_status": exec_res.provider_status,
            }
        )

    statuses = [r["status"] for r in case_results]
    passed_count = sum(1 for s in statuses if s == "passed")
    verifiable_count = sum(1 for r in case_results if r["expected_output"] not in (None, ""))

    if "compile_error" in statuses:
        overall_status = "compile_error"
    elif "time_limit" in statuses:
        overall_status = "time_limit"
    elif "memory_limit" in statuses:
        overall_status = "memory_limit"
    elif "runtime_error" in statuses:
        overall_status = "runtime_error"
    elif "wrong_output" in statuses:
        overall_status = "wrong_output"
    elif verifiable_count > 0 and passed_count == verifiable_count:
        overall_status = "passed"
    else:
        overall_status = "completed"

    run_id = f"run_{secrets.token_hex(6)}"
    now = _now_iso()
    provider_used = sticky_provider or "none"

    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO run_history (
                id, owner_id, problem_id, language, language_version, provider,
                source_code, comparison_mode, overall_status, passed_count, total_count,
                results_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                run_id,
                owner_id,
                cleaned_pid,
                lang_key,
                final_version_label,
                provider_used,
                source_code,
                comparison_mode,
                overall_status,
                passed_count,
                len(case_results),
                json.dumps(case_results),
                now,
            ),
        )
        # Retain at most settings.exec_history_limit runs per owner
        conn.execute(
            """
            DELETE FROM run_history
            WHERE owner_id = ?
              AND id NOT IN (
                  SELECT id FROM run_history
                  WHERE owner_id = ?
                  ORDER BY created_at DESC, rowid DESC
                  LIMIT ?
              )
            """,
            (owner_id, owner_id, settings.exec_history_limit),
        )

    return {
        "run_id": run_id,
        "owner_scope": OWNER_SCOPE,
        "problem_id": cleaned_pid,
        "language": lang_key,
        "language_version": final_version_label,
        "provider": provider_used,
        "fallback_used": used_fallback,
        "comparison_mode": comparison_mode,
        "overall_status": overall_status,
        "passed_count": passed_count,
        "verifiable_count": verifiable_count,
        "total_count": len(case_results),
        "is_official_judge": False,
        "source_code": source_code,
        "cases": case_results,
        "created_at": now,
    }


def list_run_history(
    db_path: Path,
    problem_id: str,
    *,
    limit: int = 25,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    cleaned_pid = problem_id.strip()
    if not PROBLEM_ID_RE.match(cleaned_pid):
        raise ExecutionValidationError("Invalid problem_id format.", status_code=400)

    with db_session(db_path) as conn:
        rows = conn.execute(
            """
            SELECT * FROM run_history
            WHERE owner_id = ? AND problem_id = ?
            ORDER BY created_at DESC, rowid DESC
            LIMIT ?
            """,
            (owner_id, cleaned_pid, max(1, min(limit, 50))),
        ).fetchall()

    items: list[dict[str, Any]] = []
    for r in rows:
        try:
            cases = json.loads(r["results_json"]) if r["results_json"] else []
        except ValueError:
            cases = []
        verifiable = sum(1 for c in cases if c.get("expected_output") not in (None, ""))
        items.append(
            {
                "run_id": r["id"],
                "owner_scope": OWNER_SCOPE,
                "problem_id": r["problem_id"],
                "language": r["language"],
                "language_version": r["language_version"],
                "provider": r["provider"],
                "fallback_used": False,
                "comparison_mode": r["comparison_mode"],
                "overall_status": r["overall_status"],
                "passed_count": r["passed_count"],
                "verifiable_count": verifiable,
                "total_count": r["total_count"],
                "is_official_judge": False,
                "source_code": r["source_code"],
                "cases": cases,
                "created_at": r["created_at"],
            }
        )

    return {"owner_scope": OWNER_SCOPE, "problem_id": cleaned_pid, "items": items}


def delete_run_history_item(
    db_path: Path,
    problem_id: str,
    run_id: str,
    *,
    owner_id: str = LOCAL_OWNER_ID,
) -> bool:
    cleaned_pid = problem_id.strip()
    if not PROBLEM_ID_RE.match(cleaned_pid):
        raise ExecutionValidationError("Invalid problem_id format.", status_code=400)
    with db_session(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM run_history WHERE owner_id = ? AND problem_id = ? AND id = ?",
            (owner_id, cleaned_pid, run_id.strip()),
        )
        return cur.rowcount > 0


def clear_run_history(
    db_path: Path,
    problem_id: str,
    *,
    owner_id: str = LOCAL_OWNER_ID,
) -> int:
    cleaned_pid = problem_id.strip()
    if not PROBLEM_ID_RE.match(cleaned_pid):
        raise ExecutionValidationError("Invalid problem_id format.", status_code=400)
    with db_session(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM run_history WHERE owner_id = ? AND problem_id = ?",
            (owner_id, cleaned_pid),
        )
        return cur.rowcount
