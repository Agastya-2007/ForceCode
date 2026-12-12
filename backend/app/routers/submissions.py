"""Phase 9: Authenticated Official Codeforces Submission & Private Source Import Router."""

from typing import Any
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

from app.services.auth_service import require_authenticated_session
from app.services.submission_service import (
    SubmissionError,
    cancel_submission_tracking,
    confirm_submission_candidate,
    create_submission_intent,
    delete_imported_submission_source,
    get_imported_submission_source,
    link_browser_submission,
    list_submission_intents,
    save_imported_submission_source,
    track_submission_intent,
)

router = APIRouter(prefix="/api/submissions", tags=["submissions"])


class CreateIntentPayload(BaseModel):
    problem_id: str = Field(..., min_length=1, max_length=32)
    language_id: str = Field(..., min_length=1, max_length=24)
    source_code: str = Field(..., min_length=1, max_length=70000)


class BrowserLinkPayload(BaseModel):
    official_submission_id: int = Field(..., ge=1)
    browser_handle: str | None = Field(default=None, max_length=64)


class ConfirmCandidatePayload(BaseModel):
    official_submission_id: int = Field(..., ge=1)


class ImportSourcePayload(BaseModel):
    submission_id: int = Field(..., ge=1)
    problem_id: str = Field(..., min_length=1, max_length=32)
    contest_id: int | None = None
    author_handle: str = Field(..., min_length=1, max_length=64)
    programming_language: str = Field(default="", max_length=64)
    source_code: str = Field(..., min_length=1, max_length=140000)
    source_url: str = Field(..., min_length=1, max_length=300)


def _raise_submission_error(exc: SubmissionError) -> None:
    detail: dict[str, Any] = {"error": exc.message, "code": exc.code}
    detail.update(exc.extra)
    raise HTTPException(status_code=exc.status_code, detail=detail) from exc


@router.get("/intents")
def api_list_intents(
    request: Request,
    problem_id: str | None = Query(default=None, max_length=32),
    limit: int = Query(default=20, ge=1, le=50),
) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=False)
    items = list_submission_intents(
        request.app.state.settings.db_path,
        owner_id=ctx.owner_id,
        problem_id=problem_id,
        limit=limit,
    )
    return {"owner_id": ctx.owner_id, "handle": ctx.handle, "items": items}


@router.post("/intents")
async def api_create_intent(
    payload: CreateIntentPayload,
    request: Request,
) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    if not ctx.handle:
        raise HTTPException(status_code=401, detail={"error": "Verified Codeforces handle unavailable."})
    try:
        return await create_submission_intent(
            request.app.state.settings.db_path,
            request.app.state.settings,
            owner_id=ctx.owner_id,
            cf_handle=ctx.handle,
            problem_id=payload.problem_id,
            language_id=payload.language_id,
            source_code=payload.source_code,
            cf_client=request.app.state.cf_client,
        )
    except SubmissionError as exc:
        _raise_submission_error(exc)


@router.post("/intents/{intent_id}/browser-link")
async def api_link_browser_submission(
    intent_id: str,
    payload: BrowserLinkPayload,
    request: Request,
) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    try:
        return await link_browser_submission(
            request.app.state.settings.db_path,
            request.app.state.cf_client,
            owner_id=ctx.owner_id,
            verified_handle=ctx.handle or "",
            intent_id=intent_id,
            official_submission_id=payload.official_submission_id,
            browser_handle=payload.browser_handle,
        )
    except SubmissionError as exc:
        _raise_submission_error(exc)


@router.post("/intents/{intent_id}/track")
async def api_track_intent(intent_id: str, request: Request) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    try:
        return await track_submission_intent(
            request.app.state.settings.db_path,
            request.app.state.cf_client,
            owner_id=ctx.owner_id,
            verified_handle=ctx.handle or "",
            intent_id=intent_id,
        )
    except SubmissionError as exc:
        _raise_submission_error(exc)


@router.post("/intents/{intent_id}/confirm")
async def api_confirm_intent_candidate(
    intent_id: str,
    payload: ConfirmCandidatePayload,
    request: Request,
) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    try:
        return await confirm_submission_candidate(
            request.app.state.settings.db_path,
            request.app.state.cf_client,
            owner_id=ctx.owner_id,
            verified_handle=ctx.handle or "",
            intent_id=intent_id,
            official_submission_id=payload.official_submission_id,
        )
    except SubmissionError as exc:
        _raise_submission_error(exc)


@router.post("/intents/{intent_id}/cancel")
def api_cancel_intent_tracking(intent_id: str, request: Request) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    try:
        return cancel_submission_tracking(
            request.app.state.settings.db_path,
            owner_id=ctx.owner_id,
            intent_id=intent_id,
        )
    except SubmissionError as exc:
        _raise_submission_error(exc)


@router.get("/sources/{submission_id}")
def api_get_submission_source(submission_id: int, request: Request) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=False)
    item = get_imported_submission_source(
        request.app.state.settings.db_path,
        owner_id=ctx.owner_id,
        submission_id=submission_id,
    )
    if item is None:
        raise HTTPException(status_code=404, detail={"error": "No imported official source stored for this submission."})
    return item


@router.post("/sources")
def api_save_submission_source(payload: ImportSourcePayload, request: Request) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    try:
        return save_imported_submission_source(
            request.app.state.settings.db_path,
            owner_id=ctx.owner_id,
            verified_handle=ctx.handle or "",
            submission_id=payload.submission_id,
            problem_id=payload.problem_id,
            contest_id=payload.contest_id,
            author_handle=payload.author_handle,
            programming_language=payload.programming_language,
            source_code=payload.source_code,
            source_url=payload.source_url,
        )
    except SubmissionError as exc:
        _raise_submission_error(exc)


@router.delete("/sources/{submission_id}")
def api_delete_submission_source(submission_id: int, request: Request) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    deleted = delete_imported_submission_source(
        request.app.state.settings.db_path,
        owner_id=ctx.owner_id,
        submission_id=submission_id,
    )
    if not deleted:
        raise HTTPException(status_code=404, detail={"error": "Imported source entry not found."})
    return {"deleted": True, "submission_id": submission_id}
