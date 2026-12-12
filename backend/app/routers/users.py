from typing import Any
from fastapi import APIRouter, HTTPException, Query, Request

from app.services.analytics_service import get_user_dashboard, get_user_submissions_list
from app.services.auth_service import resolve_session_context
from app.services.cf_client import CodeforcesAPIError
from app.services.user_sync_service import sync_user_profile

router = APIRouter(prefix="/api/users", tags=["users"])


def _verified_owner_for_handle(request: Request, handle: str) -> str | None:
    ctx = resolve_session_context(request, strict_cookie=False)
    if (
        ctx.authenticated
        and ctx.handle
        and ctx.handle.strip().lower() == handle.strip().lower()
    ):
        return ctx.owner_id
    return None


@router.post("/{handle}/sync")
async def sync_user(
    request: Request,
    handle: str,
    incremental: bool = Query(default=True),
) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    cf_client = request.app.state.cf_client
    user_sync_lock = request.app.state.user_sync_lock

    if user_sync_lock.locked():
        raise HTTPException(
            status_code=409,
            detail={
                "error": "A user synchronization is already in progress. Please wait.",
                "rate_limited": False,
            },
        )

    async with user_sync_lock:
        try:
            sync_result = await sync_user_profile(
                db_path,
                cf_client,
                handle,
                incremental=incremental,
            )
        except CodeforcesAPIError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail={
                    "error": exc.message,
                    "cf_comment": exc.cf_comment,
                    "rate_limited": exc.is_rate_limited,
                },
            ) from exc

    verified_owner = _verified_owner_for_handle(request, sync_result["handle"])
    dashboard = get_user_dashboard(
        db_path, sync_result["handle"], verified_owner_id=verified_owner
    )
    return {
        "sync": sync_result,
        "dashboard": dashboard,
    }


@router.get("/{handle}/dashboard")
def read_user_dashboard(request: Request, handle: str) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    verified_owner = _verified_owner_for_handle(request, handle)
    dashboard = get_user_dashboard(db_path, handle, verified_owner_id=verified_owner)
    if dashboard is None:
        raise HTTPException(
            status_code=404,
            detail=f"User '{handle}' has not been synced yet.",
        )
    return dashboard


@router.get("/{handle}/submissions")
def read_user_submissions(
    request: Request,
    handle: str,
    problem_id: str | None = Query(default=None, max_length=32),
    verdict: str | None = Query(default=None, max_length=40),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    db_path = request.app.state.settings.db_path
    verified_owner = _verified_owner_for_handle(request, handle)
    res = get_user_submissions_list(
        db_path,
        handle,
        problem_id=problem_id,
        verdict=verdict,
        limit=limit,
        offset=offset,
        verified_owner_id=verified_owner,
    )
    if res is None:
        raise HTTPException(
            status_code=404,
            detail=f"User '{handle}' has not been synced yet.",
        )
    return res
