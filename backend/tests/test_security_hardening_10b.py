from datetime import datetime, timedelta, timezone
import logging
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient
import httpx
import jwt

from app.config import Settings
from app.db import db_session, init_db
from app.main import _RedactSensitiveLogFilter, create_app
from app.services.auth_service import _OIDC_CACHE, _hash_token
from app.services.execution_providers import ProviderExecutionResult

TEST_SECRET = "fc_10b_test_secret_32bytes_hmac_key_01234567"


def _settings(
    tmp_path: Path,
    *,
    app_env: str = "production",
    allow_anonymous_private_storage: bool = False,
    allow_public_statement_cache: bool = False,
    exec_allow_anonymous: bool = False,
    exec_daily_user_limit: int = 2,
    cookie_secure: bool = True,
) -> Settings:
    return Settings(
        db_path=tmp_path / "sec_10b.db",
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=1,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("https://forcecode.example.com",),
        app_env=app_env,  # type: ignore[arg-type]
        allow_anonymous_private_storage=allow_anonymous_private_storage,
        allow_public_statement_cache=allow_public_statement_cache,
        exec_allow_anonymous=exec_allow_anonymous,
        exec_daily_user_limit=exec_daily_user_limit,
        cf_client_id="fc_10b_client",
        cf_client_secret=TEST_SECRET,
        cf_redirect_uri="https://forcecode.example.com/api/auth/codeforces/callback",
        cf_oidc_issuer="https://codeforces.com",
        cf_oidc_discovery_url="https://codeforces.com/.well-known/openid-configuration",
        frontend_origin="https://forcecode.example.com",
        session_cookie_name="fc_session",
        session_ttl_seconds=3600,
        cookie_secure=cookie_secure,
    )


def _create_verified_session(db_path: Path, *, owner_id: str, handle: str, raw_sid: str, csrf: str) -> None:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=2)
    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT OR IGNORE INTO accounts (
                owner_id, cf_sub, cf_handle, cf_handle_lower, is_oidc_verified, migration_dismissed, last_login_at, created_at
            ) VALUES (?, ?, ?, ?, 1, 0, ?, ?)
            """,
            (owner_id, f"sub_{owner_id}", handle, handle.lower(), now.isoformat(), now.isoformat()),
        )
        conn.execute(
            """
            INSERT INTO auth_sessions (
                session_id_hash, owner_id, csrf_token, created_at, expires_at, last_seen_at, revoked
            ) VALUES (?, ?, ?, ?, ?, ?, 0)
            """,
            (_hash_token(raw_sid), owner_id, csrf, now.isoformat(), expires.isoformat(), now.isoformat()),
        )


def test_oauth_browser_session_binding_prevents_login_csrf(tmp_path: Path) -> None:
    _OIDC_CACHE.clear()
    cfg = _settings(tmp_path, app_env="development", allow_anonymous_private_storage=True, cookie_secure=False)
    init_db(cfg.db_path)

    def _mock_oidc_handler(request: httpx.Request) -> httpx.Response:
        if str(request.url).endswith("openid-configuration"):
            return httpx.Response(
                200,
                json={
                    "issuer": "https://codeforces.com",
                    "authorization_endpoint": "https://codeforces.com/oauth/authorize",
                    "token_endpoint": "https://codeforces.com/oauth/token",
                    "code_challenge_methods_supported": ["S256"],
                },
            )
        # Inspect nonce from state table or token request; test passes nonce inside state query check below
        return httpx.Response(400, json={"error": "unexpected"})

    app = create_app(cfg, oidc_transport=httpx.MockTransport(_mock_oidc_handler))
    initiator = TestClient(app)

    login_res = initiator.get("/api/auth/codeforces/login", follow_redirects=False)
    assert login_res.status_code == 302
    bind_cookie = login_res.cookies.get("fc_oauth_bind")
    assert bind_cookie
    location = login_res.headers["location"]
    qs = parse_qs(urlparse(location).query)
    state = qs["state"][0]
    nonce = qs["nonce"][0]

    # Swap transport to valid token minting matching our initiated nonce
    now_dt = datetime.now(timezone.utc)
    id_token = jwt.encode(
        {
            "iss": "https://codeforces.com",
            "aud": cfg.cf_client_id,
            "sub": "99901",
            "handle": "SecTester",
            "nonce": nonce,
            "iat": int(now_dt.timestamp()),
            "exp": int((now_dt + timedelta(minutes=5)).timestamp()),
        },
        TEST_SECRET,
        algorithm="HS256",
    )

    def _token_handler(request: httpx.Request) -> httpx.Response:
        if str(request.url).endswith("/oauth/token"):
            return httpx.Response(200, json={"access_token": "at_1", "id_token": id_token, "token_type": "Bearer"})
        return httpx.Response(200, json={"issuer": "https://codeforces.com", "authorization_endpoint": "https://codeforces.com/oauth/authorize", "token_endpoint": "https://codeforces.com/oauth/token", "code_challenge_methods_supported": ["S256"]})

    app.state.oidc_transport = httpx.MockTransport(_token_handler)

    # 1. Victim browser WITHOUT fc_oauth_bind cookie cannot accept attacker's login state (Login CSRF blocked)
    attacker_client = TestClient(app)
    res_no_bind = attacker_client.get(
        f"/api/auth/codeforces/callback?code=auth_code_1&state={state}",
        follow_redirects=False,
    )
    assert res_no_bind.status_code == 302
    assert "auth_error=invalid_state_binding" in res_no_bind.headers["location"]
    assert cfg.session_cookie_name not in res_no_bind.cookies

    # 2. Wrong fc_oauth_bind cookie is also rejected, and state remains unconsumed for legitimate browser
    attacker_client.cookies.set("fc_oauth_bind", "wrong_bind_token")
    res_wrong_bind = attacker_client.get(
        f"/api/auth/codeforces/callback?code=auth_code_1&state={state}",
        follow_redirects=False,
    )
    assert res_wrong_bind.status_code == 302
    assert "auth_error=invalid_state_binding" in res_wrong_bind.headers["location"]

    # 3. Initiating browser WITH matching fc_oauth_bind completes OIDC cleanly
    initiator.cookies.set("fc_oauth_bind", bind_cookie)
    res_ok = initiator.get(
        f"/api/auth/codeforces/callback?code=auth_code_1&state={state}",
        follow_redirects=False,
    )
    assert res_ok.status_code == 302
    assert "auth=verified" in res_ok.headers["location"]
    assert res_ok.cookies.get(cfg.session_cookie_name)


def test_production_mode_blocks_shared_anonymous_storage_spoofed_extension_and_anonymous_exec(
    tmp_path: Path,
) -> None:
    cfg = _settings(tmp_path)
    init_db(cfg.db_path)
    app = create_app(cfg)
    anon = TestClient(app)

    # Seed pre-existing local_default data to verify anonymous HTTP user in production CANNOT touch it
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session(cfg.db_path) as conn:
        conn.execute(
            "INSERT INTO problem_notes (owner_id, problem_id, content_markdown, created_at, updated_at) VALUES ('local_default', '4A', 'secret draft note', ?, ?)",
            (now_iso, now_iso),
        )

    # Private endpoints MUST return 401 when anonymous in production
    for method, path, body in [
        ("GET", "/api/notes/4A", None),
        ("PUT", "/api/notes/4A", {"content_markdown": "hijack"}),
        ("GET", "/api/bookmarks", None),
        ("PUT", "/api/bookmarks/4A", {"category": "General", "labels": []}),
        ("GET", "/api/lists", None),
        ("GET", "/api/revisions", None),
        ("GET", "/api/gamification", None),
        ("GET", "/api/execute/history/4A", None),
        ("POST", "/api/execute", {"problem_id": "4A", "language": "cpp20", "source_code": "int main(){}", "cases": [{"label": "C1", "input": ""}]}),
    ]:
        resp = anon.request(method, path, json=body, headers={"Origin": "https://forcecode.example.com"})
        assert resp.status_code == 401, f"{method} {path} returned {resp.status_code}"

    # Spoofed extension header + chrome-extension Origin cannot write statements in production
    spoof = anon.post(
        "/api/problems/4A/statement",
        json={"title": "Watermelon", "source_url": "https://codeforces.com/problemset/problem/4/A"},
        headers={"Origin": "chrome-extension://spoofed", "X-ForceCode-Client": "forcecode-extension"},
    )
    assert spoof.status_code == 403

    # Shared statement cache disabled in production multi-user mode
    stmt_read = anon.get("/api/problems/4A/statement")
    assert stmt_read.status_code == 404

    # Public non-private catalog & skill tree remain cleanly readable
    assert anon.get("/api/problems").status_code == 200
    assert anon.get("/api/study-plans").status_code == 200
    assert anon.get("/api/skill-tree").status_code == 200


class _StubProvider:
    name = "StubProvider"
    enabled = True

    def version_label(self, language: str) -> str:
        return "GCC 14"

    async def execute_case(self, *, language: str, source_code: str, stdin: str) -> ProviderExecutionResult:
        return ProviderExecutionResult(
            provider=self.name,
            language=language,
            language_version="GCC 14",
            status="ok",
            stdout="YES\n",
            stderr="",
            compile_output="",
            time_ms=5,
            memory_kb=1024,
            provider_status="Accepted",
        )


def test_execution_daily_quota_security_headers_payload_limit_and_log_redaction(tmp_path: Path) -> None:
    cfg = _settings(tmp_path, exec_daily_user_limit=2)
    init_db(cfg.db_path)
    _create_verified_session(
        cfg.db_path,
        owner_id="acct_quota",
        handle="QuotaUser",
        raw_sid="sid_quota_1",
        csrf="csrf_quota_1",
    )
    app = create_app(cfg, execution_providers=[_StubProvider()])
    client = TestClient(app)
    client.cookies.set(cfg.session_cookie_name, "sid_quota_1")

    payload = {
        "problem_id": "4A",
        "language": "cpp20",
        "source_code": "#include <iostream>\nint main(){return 0;}",
        "cases": [{"label": "Case 1", "input": "8\n", "expected_output": "YES\n"}],
    }
    headers = {"Origin": "https://forcecode.example.com", "X-CSRF-Token": "csrf_quota_1"}

    # Runs 1 & 2 succeed cleanly; Run 3 hits per-user daily quota (429)
    r1 = client.post("/api/execute", json=payload, headers=headers)
    assert r1.status_code == 200
    r2 = client.post("/api/execute", json=payload, headers=headers)
    assert r2.status_code == 200
    r3 = client.post("/api/execute", json=payload, headers=headers)
    assert r3.status_code == 429

    # Security headers & Cache-Control on private endpoints
    sess_res = client.get("/api/auth/session")
    assert sess_res.status_code == 200
    assert sess_res.headers["x-content-type-options"] == "nosniff"
    assert sess_res.headers["x-frame-options"] == "DENY"
    assert sess_res.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert "frame-ancestors 'none'" in sess_res.headers["content-security-policy"]
    assert "max-age=31536000" in sess_res.headers["strict-transport-security"]
    assert sess_res.headers["cache-control"] == "no-store"

    # Oversized Content-Length rejected cleanly
    big_res = client.post(
        "/api/notes/4A",
        content=b"{}",
        headers={**headers, "Content-Length": str(5 * 1024 * 1024)},
    )
    assert big_res.status_code == 413

    # Log redaction filter masks secrets
    filt = _RedactSensitiveLogFilter()
    rec = logging.LogRecord(
        name="test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="client_secret=supersecret123 fc_session=tok_abc",
        args=(),
        exc_info=None,
    )
    filt.filter(rec)
    assert "supersecret123" not in rec.msg
    assert "tok_abc" not in rec.msg
    assert "client_secret=[REDACTED]" in rec.msg
    assert "fc_session=[REDACTED]" in rec.msg
