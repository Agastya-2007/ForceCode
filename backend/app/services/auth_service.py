"""Official Codeforces OpenID Connect (OIDC), HttpOnly sessions, CSRF, and data migration."""

import base64
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
from pathlib import Path
import secrets
import time
from typing import Any
from urllib.parse import urlencode

from fastapi import HTTPException, Request
import httpx
import jwt

from app.config import Settings
from app.db import connect_db, db_session
from app.services.learning_service import LOCAL_OWNER_ID


class AuthError(Exception):
    """Raised when OIDC authentication, session validation, or CSRF fails."""

    def __init__(self, message: str, *, status_code: int = 400, code: str = "auth_error") -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


@dataclass(frozen=True)
class SessionContext:
    authenticated: bool
    owner_id: str
    auth_mode: str  # 'oidc_verified' | 'anonymous_local'
    cf_sub: str | None = None
    handle: str | None = None
    avatar: str | None = None
    rating: int | None = None
    rank: str | None = None
    last_login_at: str | None = None
    csrf_token: str | None = None
    migration_dismissed: bool = False


_OIDC_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}

DEFAULT_CF_DISCOVERY: dict[str, Any] = {
    "issuer": "https://codeforces.com",
    "authorization_endpoint": "https://codeforces.com/oauth/authorize",
    "token_endpoint": "https://codeforces.com/oauth/token",
    "response_types_supported": ["code"],
    "scopes_supported": ["openid"],
    "id_token_signing_alg_values_supported": ["HS256"],
    "token_endpoint_auth_methods_supported": ["client_secret_post"],
}


def _now_dt() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _now_iso() -> str:
    return _now_dt().isoformat()


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _sanitize_next_path(raw: str | None) -> str:
    if not raw or not raw.startswith("/") or raw.startswith("//"):
        return "/dashboard"
    return raw[:200]


def _pkce_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _safe_int(val: Any) -> int | None:
    if val is None or isinstance(val, bool):
        return None
    try:
        return int(val)
    except (TypeError, ValueError):
        return None


def is_oidc_configured(settings: Settings) -> bool:
    return bool(settings.cf_client_id and settings.cf_client_secret and settings.cf_redirect_uri)


async def get_oidc_discovery(
    settings: Settings,
    transport: httpx.AsyncBaseTransport | None = None,
) -> dict[str, Any]:
    url = settings.cf_oidc_discovery_url
    cached = _OIDC_CACHE.get(url)
    if cached and (time.monotonic() - cached[0]) < 21600:
        return cached[1]

    meta = dict(DEFAULT_CF_DISCOVERY)
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(connect=5.0, read=8.0, write=5.0, pool=5.0),
            transport=transport,
            headers={"User-Agent": "ForceCode/0.8 (OIDC discovery)"},
        ) as client:
            resp = await client.get(url)
            if resp.status_code == 200:
                payload = resp.json()
                if isinstance(payload, dict) and payload.get("issuer") == settings.cf_oidc_issuer:
                    auth_ep = str(payload.get("authorization_endpoint") or "")
                    tok_ep = str(payload.get("token_endpoint") or "")
                    if auth_ep.startswith("https://") and tok_ep.startswith("https://"):
                        meta = payload
    except Exception:
        # Preserve verified Codeforces OIDC defaults if discovery fetch hits transient network blip
        pass

    _OIDC_CACHE[url] = (time.monotonic(), meta)
    return meta


async def start_oidc_login(
    settings: Settings,
    *,
    next_path: str = "/dashboard",
    transport: httpx.AsyncBaseTransport | None = None,
) -> tuple[str, str]:
    if not is_oidc_configured(settings):
        raise AuthError(
            "Codeforces OIDC credentials are not configured on the backend server.",
            status_code=503,
            code="oidc_not_configured",
        )

    discovery = await get_oidc_discovery(settings, transport=transport)
    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    code_verifier = secrets.token_urlsafe(48)
    browser_bind_token = secrets.token_urlsafe(32)
    browser_bind_hash = _hash_token(browser_bind_token)
    clean_next = _sanitize_next_path(next_path)

    now = _now_dt()
    expires = now + timedelta(minutes=10)

    with db_session(settings.db_path) as conn:
        conn.execute("DELETE FROM oauth_states WHERE expires_at <= ?", (now.isoformat(),))
        conn.execute(
            """
            INSERT INTO oauth_states (
                state, nonce, code_verifier, next_path, browser_bind_hash, created_at, expires_at, consumed
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (
                state,
                nonce,
                code_verifier,
                clean_next,
                browser_bind_hash,
                now.isoformat(),
                expires.isoformat(),
            ),
        )

    params: dict[str, str] = {
        "response_type": "code",
        "client_id": settings.cf_client_id or "",
        "redirect_uri": settings.cf_redirect_uri,
        "scope": "openid",
        "state": state,
        "nonce": nonce,
    }
    supported_pkce = discovery.get("code_challenge_methods_supported") or []
    if isinstance(supported_pkce, list) and "S256" in supported_pkce:
        params["code_challenge"] = _pkce_challenge(code_verifier)
        params["code_challenge_method"] = "S256"

    return f"{discovery['authorization_endpoint']}?{urlencode(params)}", browser_bind_token


def verify_codeforces_id_token(
    id_token: str,
    *,
    settings: Settings,
    expected_nonce: str | None,
) -> dict[str, Any]:
    if not settings.cf_client_id or not settings.cf_client_secret:
        raise AuthError("Codeforces OIDC credentials are missing.", status_code=503, code="oidc_not_configured")

    try:
        claims = jwt.decode(
            id_token,
            key=settings.cf_client_secret,
            algorithms=["HS256"],
            audience=settings.cf_client_id,
            issuer=settings.cf_oidc_issuer,
            leeway=30,
            options={"require": ["exp", "iat", "iss", "aud", "sub"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthError("Codeforces ID token has expired.", status_code=401, code="token_expired") from exc
    except jwt.InvalidIssuerError as exc:
        raise AuthError("Codeforces ID token issuer mismatch.", status_code=401, code="invalid_issuer") from exc
    except jwt.InvalidAudienceError as exc:
        raise AuthError("Codeforces ID token audience mismatch.", status_code=401, code="invalid_audience") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthError("Codeforces ID token signature or claims are invalid.", status_code=401, code="invalid_token") from exc

    if expected_nonce and "nonce" in claims:
        if not hmac.compare_digest(str(claims["nonce"]), expected_nonce):
            raise AuthError("Codeforces ID token nonce mismatch.", status_code=401, code="invalid_nonce")

    sub = str(claims.get("sub") or "").strip()
    handle = str(claims.get("handle") or "").strip()
    if not sub or not handle:
        raise AuthError("Codeforces ID token is missing required sub or handle claims.", status_code=401, code="missing_claims")

    return claims


async def complete_oidc_callback(
    settings: Settings,
    *,
    code: str | None,
    state: str | None,
    browser_bind_token: str | None = None,
    oauth_error: str | None = None,
    oauth_error_description: str | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> tuple[str, SessionContext, str]:
    """Validate single-use browser-bound state, exchange authorization code, verify JWT, and create local session."""
    if oauth_error:
        reason = oauth_error_description or oauth_error
        raise AuthError(f"Codeforces login was cancelled or denied ({reason}).", status_code=400, code="login_cancelled")

    if not state or not code:
        raise AuthError("Missing OAuth authorization code or state.", status_code=400, code="invalid_callback")

    if not is_oidc_configured(settings):
        raise AuthError("Codeforces OIDC credentials are not configured.", status_code=503, code="oidc_not_configured")

    now = _now_dt()
    conn = connect_db(settings.db_path)
    try:
        conn.execute("BEGIN IMMEDIATE;")
        state_row = conn.execute(
            "SELECT * FROM oauth_states WHERE state = ?",
            (state,),
        ).fetchone()
        if state_row is None:
            conn.rollback()
            raise AuthError("Invalid or unknown OAuth state.", status_code=400, code="invalid_state")
        if int(state_row["consumed"] or 0) != 0:
            conn.rollback()
            raise AuthError("OAuth state has already been used (replay rejected).", status_code=400, code="state_replayed")
        if str(state_row["expires_at"]) <= now.isoformat():
            conn.rollback()
            raise AuthError("OAuth login state has expired. Please try again.", status_code=400, code="state_expired")

        expected_bind_hash = str(state_row["browser_bind_hash"] or "")
        if expected_bind_hash:
            provided_bind_hash = _hash_token(browser_bind_token) if browser_bind_token else ""
            if not provided_bind_hash or not hmac.compare_digest(provided_bind_hash, expected_bind_hash):
                conn.rollback()
                raise AuthError(
                    "OAuth callback did not match the initiating browser session. Please retry signing in.",
                    status_code=400,
                    code="invalid_state_binding",
                )

        cur = conn.execute(
            "UPDATE oauth_states SET consumed = 1 WHERE state = ? AND consumed = 0",
            (state,),
        )
        if cur.rowcount != 1:
            conn.rollback()
            raise AuthError("OAuth state could not be validated cleanly.", status_code=400, code="invalid_state")
        conn.commit()
    finally:
        conn.close()

    expected_nonce = str(state_row["nonce"])
    code_verifier = str(state_row["code_verifier"])
    next_path = _sanitize_next_path(str(state_row["next_path"]))

    discovery = await get_oidc_discovery(settings, transport=transport)
    token_data: dict[str, str] = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": settings.cf_redirect_uri,
        "client_id": settings.cf_client_id or "",
        "client_secret": settings.cf_client_secret or "",
    }
    supported_pkce = discovery.get("code_challenge_methods_supported") or []
    if isinstance(supported_pkce, list) and "S256" in supported_pkce:
        token_data["code_verifier"] = code_verifier

    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(connect=8.0, read=15.0, write=8.0, pool=8.0),
            transport=transport,
            headers={
                "User-Agent": "ForceCode/0.8 (OIDC client)",
                "Accept": "application/json",
            },
        ) as client:
            token_resp = await client.post(discovery["token_endpoint"], data=token_data)
    except httpx.RequestError as exc:
        raise AuthError(
            f"Network error contacting Codeforces token endpoint: {exc}",
            status_code=503,
            code="token_network_error",
        ) from exc

    if token_resp.status_code != 200:
        raise AuthError(
            f"Codeforces token exchange failed (HTTP {token_resp.status_code}).",
            status_code=401,
            code="token_exchange_failed",
        )

    try:
        token_json = token_resp.json()
    except ValueError as exc:
        raise AuthError("Codeforces token endpoint returned invalid JSON.", status_code=502, code="invalid_token_response") from exc

    if not isinstance(token_json, dict) or token_json.get("error"):
        err_msg = str(token_json.get("error_description") or token_json.get("error") or "Unknown token error")
        raise AuthError(f"Codeforces OAuth error: {err_msg}", status_code=401, code="oauth_token_error")

    raw_id_token = token_json.get("id_token")
    if not isinstance(raw_id_token, str) or not raw_id_token.strip():
        raise AuthError("Codeforces token response missing id_token.", status_code=502, code="missing_id_token")

    claims = verify_codeforces_id_token(
        raw_id_token,
        settings=settings,
        expected_nonce=expected_nonce,
    )

    cf_sub = str(claims["sub"]).strip()
    handle = str(claims["handle"]).strip()
    owner_id = f"cf:{cf_sub}"
    avatar = str(claims.get("avatar") or "").strip() or None
    rating = _safe_int(claims.get("rating"))
    rank: str | None = None

    # Best-effort rank enrichment from existing SQLite cache (and public user.info if missing)
    with db_session(settings.db_path) as conn:
        user_row = conn.execute(
            "SELECT rank, avatar, rating FROM users WHERE handle_lower = LOWER(?)",
            (handle,),
        ).fetchone()
        if user_row:
            rank = user_row["rank"]
            if avatar is None:
                avatar = user_row["avatar"]
            if rating is None:
                rating = _safe_int(user_row["rating"])

    now_iso = _now_iso()
    expires_iso = (_now_dt() + timedelta(seconds=settings.session_ttl_seconds)).isoformat()
    raw_session_token = secrets.token_urlsafe(32)
    session_hash = _hash_token(raw_session_token)
    csrf_token = secrets.token_urlsafe(24)

    with db_session(settings.db_path) as conn:
        conn.execute(
            """
            INSERT INTO accounts (
                owner_id, cf_sub, cf_handle, cf_handle_lower, avatar, rating, rank,
                is_oidc_verified, migration_dismissed, last_login_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
            ON CONFLICT(owner_id) DO UPDATE SET
                cf_handle = excluded.cf_handle,
                cf_handle_lower = excluded.cf_handle_lower,
                avatar = COALESCE(excluded.avatar, accounts.avatar),
                rating = COALESCE(excluded.rating, accounts.rating),
                rank = COALESCE(excluded.rank, accounts.rank),
                last_login_at = excluded.last_login_at
            """,
            (owner_id, cf_sub, handle, handle.lower(), avatar, rating, rank, now_iso, now_iso),
        )
        conn.execute(
            """
            INSERT INTO auth_sessions (
                session_id_hash, owner_id, csrf_token, created_at, expires_at, last_seen_at, revoked
            ) VALUES (?, ?, ?, ?, ?, ?, 0)
            """,
            (session_hash, owner_id, csrf_token, now_iso, expires_iso, now_iso),
        )
        acct = conn.execute("SELECT * FROM accounts WHERE owner_id = ?", (owner_id,)).fetchone()

    ctx = SessionContext(
        authenticated=True,
        owner_id=owner_id,
        auth_mode="oidc_verified",
        cf_sub=cf_sub,
        handle=acct["cf_handle"] if acct else handle,
        avatar=acct["avatar"] if acct else avatar,
        rating=_safe_int(acct["rating"]) if acct else rating,
        rank=acct["rank"] if acct else rank,
        last_login_at=now_iso,
        csrf_token=csrf_token,
        migration_dismissed=bool(acct["migration_dismissed"]) if acct else False,
    )
    return raw_session_token, ctx, next_path


def resolve_session_context(
    request: Request,
    *,
    strict_cookie: bool = True,
) -> SessionContext:
    """Resolve authenticated ForceCode session or isolated anonymous local scope."""
    settings: Settings = request.app.state.settings
    raw_cookie = request.cookies.get(settings.session_cookie_name)
    if not raw_cookie:
        return SessionContext(
            authenticated=False,
            owner_id=LOCAL_OWNER_ID,
            auth_mode="anonymous_local",
        )

    session_hash = _hash_token(raw_cookie)
    now_iso = _now_iso()

    with db_session(settings.db_path) as conn:
        row = conn.execute(
            """
            SELECT s.session_id_hash, s.csrf_token, s.expires_at, s.revoked,
                   a.owner_id, a.cf_sub, a.cf_handle, a.avatar, a.rating, a.rank,
                   a.last_login_at, a.migration_dismissed
            FROM auth_sessions s
            JOIN accounts a ON s.owner_id = a.owner_id
            WHERE s.session_id_hash = ?
            """,
            (session_hash,),
        ).fetchone()

        if row is None or int(row["revoked"] or 0) != 0 or str(row["expires_at"]) <= now_iso:
            if strict_cookie:
                raise HTTPException(
                    status_code=401,
                    detail={"error": "Session expired or invalid. Please sign in again.", "code": "invalid_session"},
                )
            return SessionContext(
                authenticated=False,
                owner_id=LOCAL_OWNER_ID,
                auth_mode="anonymous_local",
            )

        conn.execute(
            "UPDATE auth_sessions SET last_seen_at = ? WHERE session_id_hash = ?",
            (now_iso, session_hash),
        )

    return SessionContext(
        authenticated=True,
        owner_id=row["owner_id"],
        auth_mode="oidc_verified",
        cf_sub=row["cf_sub"],
        handle=row["cf_handle"],
        avatar=row["avatar"],
        rating=_safe_int(row["rating"]),
        rank=row["rank"],
        last_login_at=row["last_login_at"],
        csrf_token=row["csrf_token"],
        migration_dismissed=bool(row["migration_dismissed"]),
    )


def enforce_csrf_if_authenticated(request: Request, ctx: SessionContext) -> None:
    """Enforce CSRF token + approved origin on state-changing requests for signed-in sessions."""
    if request.method.upper() in ("GET", "HEAD", "OPTIONS"):
        return
    origin = request.headers.get("origin")
    allowed = set(request.app.state.settings.cors_origins)
    if origin and origin not in allowed:
        raise HTTPException(status_code=403, detail={"error": "Origin not allowed."})

    if not ctx.authenticated:
        return

    header_csrf = request.headers.get("x-csrf-token") or ""
    if not ctx.csrf_token or not hmac.compare_digest(header_csrf, ctx.csrf_token):
        raise HTTPException(
            status_code=403,
            detail={"error": "Missing or invalid CSRF token for authenticated session.", "code": "csrf_failed"},
        )


def resolve_owner_for_read(request: Request) -> str:
    ctx = resolve_session_context(request, strict_cookie=True)
    if not ctx.authenticated and not request.app.state.settings.allow_anonymous_private_storage:
        raise HTTPException(
            status_code=401,
            detail={
                "error": "Sign in with Codeforces to access personal workspace data.",
                "code": "authentication_required",
            },
        )
    return ctx.owner_id


def resolve_owner_for_write(request: Request) -> str:
    ctx = resolve_session_context(request, strict_cookie=True)
    if not ctx.authenticated and not request.app.state.settings.allow_anonymous_private_storage:
        raise HTTPException(
            status_code=401,
            detail={
                "error": "Sign in with Codeforces to save notes, bookmarks, lists, or run code.",
                "code": "authentication_required",
            },
        )
    enforce_csrf_if_authenticated(request, ctx)
    return ctx.owner_id


def require_authenticated_session(request: Request, *, check_csrf: bool = False) -> SessionContext:
    ctx = resolve_session_context(request, strict_cookie=True)
    if not ctx.authenticated:
        raise HTTPException(
            status_code=401,
            detail={"error": "Verified Codeforces login required.", "code": "unauthenticated"},
        )
    if check_csrf:
        enforce_csrf_if_authenticated(request, ctx)
    return ctx


def revoke_session_by_cookie(db_path: Path, raw_cookie: str | None) -> bool:
    if not raw_cookie:
        return False
    session_hash = _hash_token(raw_cookie)
    with db_session(db_path) as conn:
        cur = conn.execute(
            "UPDATE auth_sessions SET revoked = 1 WHERE session_id_hash = ?",
            (session_hash,),
        )
        return cur.rowcount > 0


def count_local_unclaimed_data(db_path: Path) -> dict[str, int]:
    with db_session(db_path) as conn:
        notes_cnt = int(
            conn.execute("SELECT COUNT(*) FROM problem_notes WHERE owner_id = ?", (LOCAL_OWNER_ID,)).fetchone()[0]
        )
        bookmarks_cnt = int(
            conn.execute("SELECT COUNT(*) FROM bookmarks WHERE owner_id = ?", (LOCAL_OWNER_ID,)).fetchone()[0]
        )
        lists_cnt = int(
            conn.execute("SELECT COUNT(*) FROM study_lists WHERE owner_id = ?", (LOCAL_OWNER_ID,)).fetchone()[0]
        )
        revisions_cnt = int(
            conn.execute("SELECT COUNT(*) FROM revision_items WHERE owner_id = ?", (LOCAL_OWNER_ID,)).fetchone()[0]
        )
        runs_cnt = int(
            conn.execute("SELECT COUNT(*) FROM run_history WHERE owner_id = ?", (LOCAL_OWNER_ID,)).fetchone()[0]
        )

    total = notes_cnt + bookmarks_cnt + lists_cnt + revisions_cnt + runs_cnt
    return {
        "notes_count": notes_cnt,
        "bookmarks_count": bookmarks_cnt,
        "lists_count": lists_cnt,
        "revisions_count": revisions_cnt,
        "runs_count": runs_cnt,
        "total_items": total,
    }


def migrate_local_data_to_account(
    db_path: Path,
    *,
    target_owner_id: str,
    action: str,
) -> dict[str, Any]:
    """Atomically migrate `local_default` private data into verified account without overwriting target conflicts."""
    if target_owner_id == LOCAL_OWNER_ID:
        raise AuthError("Target account must be a verified OIDC owner.", status_code=400)

    if action == "dismiss":
        with db_session(db_path) as conn:
            conn.execute(
                "UPDATE accounts SET migration_dismissed = 1 WHERE owner_id = ?",
                (target_owner_id,),
            )
        return {"action": "dismiss", "migrated": False, "summary": count_local_unclaimed_data(db_path)}

    if action != "migrate":
        raise AuthError("action must be 'migrate' or 'dismiss'.", status_code=400)

    notes_moved = 0
    bookmarks_moved = 0
    lists_moved = 0
    revisions_moved = 0
    runs_moved = 0
    conflicts_preserved = 0

    conn = connect_db(db_path)
    try:
        conn.execute("BEGIN IMMEDIATE;")

        # 1. Problem notes: move non-conflicting notes; preserve both if target already wrote one
        src_notes = conn.execute(
            "SELECT problem_id FROM problem_notes WHERE owner_id = ?",
            (LOCAL_OWNER_ID,),
        ).fetchall()
        for row in src_notes:
            pid = row["problem_id"]
            exists_target = conn.execute(
                "SELECT 1 FROM problem_notes WHERE owner_id = ? AND problem_id = ?",
                (target_owner_id, pid),
            ).fetchone()
            if exists_target:
                conflicts_preserved += 1
            else:
                conn.execute(
                    "UPDATE problem_notes SET owner_id = ? WHERE owner_id = ? AND problem_id = ?",
                    (target_owner_id, LOCAL_OWNER_ID, pid),
                )
                notes_moved += 1

        # 2. Bookmarks
        src_bms = conn.execute(
            "SELECT problem_id FROM bookmarks WHERE owner_id = ?",
            (LOCAL_OWNER_ID,),
        ).fetchall()
        for row in src_bms:
            pid = row["problem_id"]
            exists_target = conn.execute(
                "SELECT 1 FROM bookmarks WHERE owner_id = ? AND problem_id = ?",
                (target_owner_id, pid),
            ).fetchone()
            if exists_target:
                conflicts_preserved += 1
            else:
                conn.execute(
                    "UPDATE bookmarks SET owner_id = ? WHERE owner_id = ? AND problem_id = ?",
                    (target_owner_id, LOCAL_OWNER_ID, pid),
                )
                bookmarks_moved += 1

        # 3. Study lists (disambiguate title if conflict exists, never overwriting target's lists)
        src_lists = conn.execute(
            "SELECT id, title FROM study_lists WHERE owner_id = ?",
            (LOCAL_OWNER_ID,),
        ).fetchall()
        existing_titles = {
            r["title"].strip().lower()
            for r in conn.execute(
                "SELECT title FROM study_lists WHERE owner_id = ?",
                (target_owner_id,),
            ).fetchall()
        }
        for row in src_lists:
            lid = row["id"]
            title = row["title"]
            next_title = title
            if title.strip().lower() in existing_titles:
                next_title = f"{title} (Local)"
                conflicts_preserved += 1
            existing_titles.add(next_title.strip().lower())
            conn.execute(
                "UPDATE study_lists SET owner_id = ?, title = ? WHERE id = ? AND owner_id = ?",
                (target_owner_id, next_title, lid, LOCAL_OWNER_ID),
            )
            lists_moved += 1

        # 4. Revision items
        src_revs = conn.execute(
            "SELECT problem_id FROM revision_items WHERE owner_id = ?",
            (LOCAL_OWNER_ID,),
        ).fetchall()
        for row in src_revs:
            pid = row["problem_id"]
            exists_target = conn.execute(
                "SELECT 1 FROM revision_items WHERE owner_id = ? AND problem_id = ?",
                (target_owner_id, pid),
            ).fetchone()
            if exists_target:
                conflicts_preserved += 1
            else:
                conn.execute(
                    "UPDATE revision_items SET owner_id = ? WHERE owner_id = ? AND problem_id = ?",
                    (target_owner_id, LOCAL_OWNER_ID, pid),
                )
                revisions_moved += 1

        # 5. Local run history (unique run IDs)
        cur_runs = conn.execute(
            "UPDATE run_history SET owner_id = ? WHERE owner_id = ?",
            (target_owner_id, LOCAL_OWNER_ID),
        )
        runs_moved = cur_runs.rowcount

        conn.execute(
            "UPDATE accounts SET migration_dismissed = 1 WHERE owner_id = ?",
            (target_owner_id,),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    return {
        "action": "migrate",
        "migrated": True,
        "notes_migrated": notes_moved,
        "bookmarks_migrated": bookmarks_moved,
        "lists_migrated": lists_moved,
        "revisions_migrated": revisions_moved,
        "runs_migrated": runs_moved,
        "conflicts_preserved": conflicts_preserved,
        "remaining_local": count_local_unclaimed_data(db_path),
    }
