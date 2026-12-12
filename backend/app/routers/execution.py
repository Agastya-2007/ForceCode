import asyncio
from typing import Any, Literal
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.services.auth_service import (
    require_authenticated_session,
    resolve_owner_for_read,
    resolve_owner_for_write,
)
from app.services.execution_providers import ProviderInfrastructureError
from app.services.execution_service import (
    ExecutionValidationError,
    clear_run_history,
    delete_run_history_item,
    execute_code_cases,
    get_runtimes_info,
    list_run_history,
)

router = APIRouter(prefix="/api/execute", tags=["execution"])


class ExecutionCasePayload(BaseModel):
    label: str = Field(default="Case 1", max_length=48)
    input: str = ""
    expected_output: str | None = None
    is_custom: bool = False


class ExecutionRequestPayload(BaseModel):
    problem_id: str = Field(..., min_length=1, max_length=32)
    language: str = Field(..., min_length=1, max_length=24)
    source_code: str = Field(..., min_length=1, max_length=70000)
    cases: list[ExecutionCasePayload] = Field(..., min_length=1, max_length=8)
    comparison_mode: Literal["normalized", "exact"] = "normalized"


def verify_execution_origin(request: Request) -> None:
    """Restrict execution endpoints strictly to authorized ForceCode origins."""
    origin = request.headers.get("origin")
    allowed_origins = set(request.app.state.settings.cors_origins)
    if origin and origin not in allowed_origins:
        raise HTTPException(
            status_code=403,
            detail="Execution endpoint restricted to authorized ForceCode origins.",
        )


@router.get("/runtimes")
async def api_get_runtimes(request: Request) -> dict[str, Any]:
    providers = getattr(request.app.state, "execution_providers", None)
    return await get_runtimes_info(request.app.state.settings, providers=providers)


@router.post("", dependencies=[Depends(verify_execution_origin)])
async def api_execute_code(
    payload: ExecutionRequestPayload,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    settings = request.app.state.settings
    if not settings.exec_allow_anonymous:
        require_authenticated_session(request, check_csrf=True)
    providers = getattr(request.app.state, "execution_providers", None)
    semaphore: asyncio.Semaphore = request.app.state.exec_semaphore

    if semaphore.locked():
        # Wait briefly in case a quick prior run is finishing; otherwise return 429
        try:
            await asyncio.wait_for(semaphore.acquire(), timeout=1.5)
        except TimeoutError as exc:
            raise HTTPException(
                status_code=429,
                detail={
                    "error": "Too many concurrent code runs in progress. Please wait a moment and try again.",
                    "rate_limited": True,
                },
            ) from exc
    else:
        await semaphore.acquire()

    try:
        return await execute_code_cases(
            db_path=settings.db_path,
            settings=settings,
            problem_id=payload.problem_id,
            language=payload.language,
            source_code=payload.source_code,
            cases=[c.model_dump() for c in payload.cases],
            comparison_mode=payload.comparison_mode,
            owner_id=owner_id,
            providers=providers,
        )
    except ExecutionValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": str(exc)}) from exc
    except ProviderInfrastructureError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={
                "error": exc.message,
                "provider": exc.provider,
                "rate_limited": exc.is_rate_limited,
            },
        ) from exc
    finally:
        semaphore.release()


@router.get("/history/{problem_id}")
def api_list_run_history(
    problem_id: str,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_read),
) -> dict[str, Any]:
    try:
        return list_run_history(
            request.app.state.settings.db_path, problem_id, owner_id=owner_id
        )
    except ExecutionValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": str(exc)}) from exc


@router.delete("/history/{problem_id}/{run_id}", dependencies=[Depends(verify_execution_origin)])
def api_delete_run_history_item(
    problem_id: str,
    run_id: str,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        deleted = delete_run_history_item(
            request.app.state.settings.db_path, problem_id, run_id, owner_id=owner_id
        )
    except ExecutionValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": str(exc)}) from exc
    if not deleted:
        raise HTTPException(status_code=404, detail={"error": "Run history entry not found."})
    return {"deleted": True, "run_id": run_id}


@router.delete("/history/{problem_id}", dependencies=[Depends(verify_execution_origin)])
def api_clear_run_history(
    problem_id: str,
    request: Request,
    owner_id: str = Depends(resolve_owner_for_write),
) -> dict[str, Any]:
    try:
        removed = clear_run_history(
            request.app.state.settings.db_path, problem_id, owner_id=owner_id
        )
        return {"deleted_count": removed, "problem_id": problem_id}
    except ExecutionValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": str(exc)}) from exc
