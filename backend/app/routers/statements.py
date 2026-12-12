from typing import Any, Literal
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.services.auth_service import require_authenticated_session
from app.services.statement_service import (
    StatementValidationError,
    delete_problem_statement,
    extract_problem_id_from_url,
    get_problem_statement,
    get_statement_cache_stats,
    save_problem_statement,
)

router = APIRouter(prefix="/api", tags=["statements"])


class SampleCasePayload(BaseModel):
    input: str
    output: str


class StatementImportPayload(BaseModel):
    title: str = Field(..., min_length=1, max_length=300)
    time_limit: str | None = Field(default=None, max_length=120)
    memory_limit: str | None = Field(default=None, max_length=120)
    input_format_label: str | None = Field(default=None, max_length=120)
    output_format_label: str | None = Field(default=None, max_length=120)
    statement_html: str = Field(default="")
    input_spec_html: str | None = None
    output_spec_html: str | None = None
    notes_html: str | None = None
    samples: list[SampleCasePayload] = Field(default_factory=list)
    source_url: str
    import_source: Literal["extension", "manual", "companion"] = "extension"
    is_restricted: bool = False


class CompanionPayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=300)
    url: str
    timeLimit: int | None = Field(default=None, ge=0, le=60000)
    memoryLimit: int | None = Field(default=None, ge=0, le=16384)
    tests: list[SampleCasePayload] = Field(default_factory=list)
    group: str | None = None


def verify_local_import_origin(request: Request) -> None:
    """Protect import/delete endpoints from unauthorized origins and unauthenticated spoofed headers in production."""
    settings = request.app.state.settings
    if not settings.allow_public_statement_cache:
        raise HTTPException(
            status_code=403,
            detail="Shared problem statement caching is disabled in public multi-user mode; open the problem on Codeforces.",
        )

    origin = request.headers.get("origin")
    allowed_origins = set(settings.cors_origins)
    client_header = request.headers.get("x-forcecode-client", "")

    if settings.app_env == "production":
        # Never treat Origin or custom client headers alone as authorization in production
        require_authenticated_session(request, check_csrf=True)

    if origin:
        is_allowed_web = origin in allowed_origins
        is_extension = (
            settings.app_env != "production"
            and (origin.startswith("chrome-extension://") or origin.startswith("moz-extension://"))
            and client_header == "forcecode-extension"
        )
        if not (is_allowed_web or is_extension):
            raise HTTPException(
                status_code=403,
                detail="Unauthorized origin for ForceCode statement import.",
            )
    elif settings.app_env == "production":
        raise HTTPException(
            status_code=403,
            detail="Origin header required for statement write operations.",
        )

    if request.method in ("POST", "PUT") and "application/json" not in (
        request.headers.get("content-type") or ""
    ):
        raise HTTPException(
            status_code=415,
            detail="Content-Type must be application/json.",
        )


@router.get("/statements/stats")
def read_statement_cache_stats(request: Request) -> dict[str, int]:
    if not request.app.state.settings.allow_public_statement_cache:
        return {"cached_count": 0, "total_bytes": 0}
    return get_statement_cache_stats(request.app.state.settings.db_path)


@router.get("/problems/{problem_id}/statement")
def read_problem_statement(request: Request, problem_id: str) -> dict[str, Any]:
    if not request.app.state.settings.allow_public_statement_cache:
        raise HTTPException(
            status_code=404,
            detail="Shared statement cache is disabled in public multi-user mode. Open on Codeforces directly.",
        )
    db_path = request.app.state.settings.db_path
    try:
        statement = get_problem_statement(db_path, problem_id)
    except StatementValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    if statement is None:
        raise HTTPException(
            status_code=404,
            detail=f"No locally imported statement cached for '{problem_id}'.",
        )
    return statement


@router.post("/problems/{problem_id}/statement", dependencies=[Depends(verify_local_import_origin)])
def upsert_problem_statement(
    request: Request,
    problem_id: str,
    payload: StatementImportPayload,
) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    try:
        return save_problem_statement(
            db_path,
            problem_id=problem_id,
            title=payload.title,
            time_limit=payload.time_limit,
            memory_limit=payload.memory_limit,
            input_format_label=payload.input_format_label,
            output_format_label=payload.output_format_label,
            statement_html=payload.statement_html,
            input_spec_html=payload.input_spec_html,
            output_spec_html=payload.output_spec_html,
            notes_html=payload.notes_html,
            samples=[s.model_dump() for s in payload.samples],
            source_url=payload.source_url,
            import_source=payload.import_source,
            is_restricted=payload.is_restricted,
        )
    except StatementValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.delete("/problems/{problem_id}/statement", dependencies=[Depends(verify_local_import_origin)])
def remove_problem_statement(request: Request, problem_id: str) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    try:
        deleted = delete_problem_statement(db_path, problem_id)
    except StatementValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    if not deleted:
        raise HTTPException(
            status_code=404,
            detail=f"No cached statement found for '{problem_id}'.",
        )
    return {"deleted": True, "problem_id": problem_id}


@router.post("/import/companion", dependencies=[Depends(verify_local_import_origin)])
def import_from_competitive_companion(
    request: Request,
    payload: CompanionPayload,
) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    try:
        problem_id = extract_problem_id_from_url(payload.url)
        existing = get_problem_statement(db_path, problem_id)
        time_limit = (
            f"{payload.timeLimit / 1000:g} seconds"
            if payload.timeLimit is not None
            else (existing["time_limit"] if existing else None)
        )
        memory_limit = (
            f"{payload.memoryLimit} megabytes"
            if payload.memoryLimit is not None
            else (existing["memory_limit"] if existing else None)
        )
        statement_html = (
            existing["statement_html"]
            if existing and existing["statement_html"].strip()
            else (
                "<p>Sample test cases and limits imported via Competitive Companion. "
                "Use the ForceCode Companion extension on Codeforces to import the full "
                "mathematical statement and diagrams.</p>"
            )
        )
        return save_problem_statement(
            db_path,
            problem_id=problem_id,
            title=payload.name,
            time_limit=time_limit,
            memory_limit=memory_limit,
            input_format_label=existing["input_format_label"] if existing else None,
            output_format_label=existing["output_format_label"] if existing else None,
            statement_html=statement_html,
            input_spec_html=existing["input_spec_html"] if existing else None,
            output_spec_html=existing["output_spec_html"] if existing else None,
            notes_html=existing["notes_html"] if existing else None,
            samples=[t.model_dump() for t in payload.tests],
            source_url=payload.url,
            import_source="companion",
            is_restricted=False,
        )
    except StatementValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
