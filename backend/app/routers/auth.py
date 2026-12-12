from typing import Any, Literal
from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

from app.services.auth_service import (
    AuthError,
    complete_oidc_callback,
    count_local_unclaimed_data,
    is_oidc_configured,
    migrate_local_data_to_account,
    require_authenticated_session,
    resolve_session_context,
    revoke_session_by_cookie,
    start_oidc_login,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class MigratePayload(BaseModel):
    action: Literal["migrate", "dismiss"]


OAUTH_BIND_COOKIE = "fc_oauth_bind"


def _clear_session_cookie(response: Response, request: Request) -> None:
    settings = request.app.state.settings
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


def _clear_oauth_bind_cookie(response: Response, request: Request) -> None:
    settings = request.app.state.settings
    response.delete_cookie(
        key=OAUTH_BIND_COOKIE,
        path="/api/auth/codeforces",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )


@router.get("/session")
def api_get_session(request: Request, response: Response) -> dict[str, Any]:
    settings = request.app.state.settings
    had_cookie = bool(request.cookies.get(settings.session_cookie_name))
    ctx = resolve_session_context(request, strict_cookie=False)
    if had_cookie and not ctx.authenticated:
        _clear_session_cookie(response, request)

    unclaimed = (
        count_local_unclaimed_data(settings.db_path)
        if ctx.authenticated and not ctx.migration_dismissed
        else None
    )
    if unclaimed and unclaimed["total_items"] == 0:
        unclaimed = None

    return {
        "authenticated": ctx.authenticated,
        "auth_mode": ctx.auth_mode,
        "oidc_configured": is_oidc_configured(settings),
        "account": (
            {
                "owner_id": ctx.owner_id,
                "cf_sub": ctx.cf_sub,
                "handle": ctx.handle,
                "avatar": ctx.avatar,
                "rating": ctx.rating,
                "rank": ctx.rank,
                "last_login_at": ctx.last_login_at,
            }
            if ctx.authenticated
            else None
        ),
        "csrf_token": ctx.csrf_token if ctx.authenticated else None,
        "local_migration_summary": unclaimed,
        "permissions": {
            "can_read_public_stats": True,
            "identity_verified": ctx.authenticated,
            "allow_anonymous_private_storage": settings.allow_anonymous_private_storage,
            "exec_requires_auth": not settings.exec_allow_anonymous,
            "submissions_enabled": settings.submissions_enabled,
            "can_submit_official": bool(ctx.authenticated and settings.submissions_enabled),
            "submission_note": (
                "Official submissions use ForceCode Companion to pre-fill Codeforces, require manual confirmation on Codeforces, and track genuine verdicts via user.status."
                if settings.submissions_enabled
                else "Official Codeforces submission handoff is currently disabled by server configuration."
            ),
        },
    }


@router.get("/codeforces/login")
async def api_codeforces_login(
    request: Request,
    next: str = Query(default="/dashboard"),
) -> RedirectResponse:
    settings = request.app.state.settings
    transport = getattr(request.app.state, "oidc_transport", None)
    try:
        authorize_url, browser_bind_token = await start_oidc_login(
            settings, next_path=next, transport=transport
        )
    except AuthError as exc:
        err_qs = urlencode({"auth_error": exc.code, "reason": exc.message})
        return RedirectResponse(url=f"{settings.frontend_origin}/dashboard?{err_qs}", status_code=302)
    resp = RedirectResponse(url=authorize_url, status_code=302)
    resp.set_cookie(
        key=OAUTH_BIND_COOKIE,
        value=browser_bind_token,
        max_age=600,
        path="/api/auth/codeforces",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )
    return resp


@router.get("/codeforces/callback")
async def api_codeforces_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    error_description: str | None = None,
) -> RedirectResponse:
    settings = request.app.state.settings
    transport = getattr(request.app.state, "oidc_transport", None)
    browser_bind_token = request.cookies.get(OAUTH_BIND_COOKIE)
    try:
        raw_session, _ctx, next_path = await complete_oidc_callback(
            settings,
            code=code,
            state=state,
            browser_bind_token=browser_bind_token,
            oauth_error=error,
            oauth_error_description=error_description,
            transport=transport,
        )
    except AuthError as exc:
        err_qs = urlencode({"auth_error": exc.code, "reason": exc.message})
        err_resp = RedirectResponse(url=f"{settings.frontend_origin}/dashboard?{err_qs}", status_code=302)
        _clear_oauth_bind_cookie(err_resp, request)
        return err_resp

    sep = "&" if "?" in next_path else "?"
    resp = RedirectResponse(
        url=f"{settings.frontend_origin}{next_path}{sep}auth=verified",
        status_code=302,
    )
    _clear_oauth_bind_cookie(resp, request)
    resp.set_cookie(
        key=settings.session_cookie_name,
        value=raw_session,
        max_age=settings.session_ttl_seconds,
        path="/",
        httponly=True,
        samesite="lax",
        secure=settings.cookie_secure,
    )
    return resp


@router.post("/logout")
def api_logout(request: Request, response: Response) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    settings = request.app.state.settings
    raw_cookie = request.cookies.get(settings.session_cookie_name)
    revoke_session_by_cookie(settings.db_path, raw_cookie)
    _clear_session_cookie(response, request)
    return {"logged_out": True, "handle": ctx.handle}


@router.post("/migrate")
def api_migrate_local_data(payload: MigratePayload, request: Request) -> dict[str, Any]:
    ctx = require_authenticated_session(request, check_csrf=True)
    try:
        return migrate_local_data_to_account(
            request.app.state.settings.db_path,
            target_owner_id=ctx.owner_id,
            action=payload.action,
        )
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"error": exc.message, "code": exc.code}) from exc
