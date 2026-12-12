from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient
import httpx
import jwt

from app.config import Settings
from app.db import connect_db
from app.main import create_app
from app.services.auth_service import _OIDC_CACHE


TEST_HMAC_SECRET = "fc_test_secret_32bytes_minimum_hmac_key_01234567"


def _test_settings(
    tmp_path: Path,
    *,
    client_id: str | None = "fc_test_client",
    client_secret: str | None = TEST_HMAC_SECRET,
) -> Settings:
    return Settings(
        db_path=tmp_path / "auth_test.db",
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=1,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173",),
        cf_client_id=client_id,
        cf_client_secret=client_secret,
        cf_redirect_uri="http://127.0.0.1:5173/api/auth/codeforces/callback",
        cf_oidc_issuer="https://codeforces.com",
        cf_oidc_discovery_url="https://codeforces.com/.well-known/openid-configuration",
        frontend_origin="http://127.0.0.1:5173",
        session_cookie_name="fc_session",
        session_ttl_seconds=3600,
        cookie_secure=False,
    )


def _mint_id_token(
    *,
    secret: str = TEST_HMAC_SECRET,
    sub: str = "1001",
    handle: str = "AliceCF",
    aud: str = "fc_test_client",
    iss: str = "https://codeforces.com",
    nonce: str | None = None,
    exp_offset_seconds: int = 300,
    rating: int = 1650,
    rank: str = "expert",
    avatar: str = "https://userpic.codeforces.org/1001/title/avatar.jpg",
) -> str:
    now = datetime.now(timezone.utc)
    payload: dict = {
        "sub": sub,
        "iss": iss,
        "aud": aud,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=exp_offset_seconds)).timestamp()),
        "handle": handle,
        "avatar": avatar,
        "rating": rating,
        "rank": rank,
    }
    if nonce is not None:
        payload["nonce"] = nonce
    return jwt.encode(payload, secret, algorithm="HS256")


def _extract_state_nonce_from_db(db_path: Path, state_value: str) -> str | None:
    conn = connect_db(db_path)
    try:
        row = conn.execute(
            "SELECT nonce FROM oauth_states WHERE state = ?",
            (state_value,),
        ).fetchone()
        return row["nonce"] if row else None
    finally:
        conn.close()


def _seed_catalog(db_path: Path) -> None:
    conn = connect_db(db_path)
    try:
        conn.executemany(
            """
            INSERT OR IGNORE INTO problems
            (problem_id, contest_id, problem_index, name, rating, solved_count, tags_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, '2026-12-12T00:00:00+00:00')
            """,
            [
                ("4A", 4, "A", "Watermelon", 800, 900000, '["brute force", "math"]'),
                ("1850E", 1850, "E", "Cardboard for Pictures", 1100, 28000, '["binary search", "math"]'),
            ],
        )
        conn.commit()
    finally:
        conn.close()


def _login_via_mock_oidc(
    client: TestClient,
    settings: Settings,
    *,
    sub: str,
    handle: str,
    rating: int = 1500,
    rank: str = "specialist",
) -> tuple[str, str]:
    """Performs full /login -> /callback OIDC flow against mock Codeforces discovery & token endpoints."""
    _OIDC_CACHE.clear()
    captured: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        if str(request.url) == settings.cf_oidc_discovery_url:
            return httpx.Response(
                200,
                json={
                    "issuer": "https://codeforces.com",
                    "authorization_endpoint": "https://codeforces.com/oauth/authorize",
                    "token_endpoint": "https://codeforces.com/oauth/token",
                    "id_token_signing_alg_values_supported": ["HS256"],
                    "code_challenge_methods_supported": ["S256"],
                },
            )
        if str(request.url) == "https://codeforces.com/oauth/token":
            token = _mint_id_token(
                secret=settings.cf_client_secret or "",
                sub=sub,
                handle=handle,
                nonce=captured.get("nonce"),
                rating=rating,
                rank=rank,
            )
            return httpx.Response(
                200,
                json={"access_token": "cf_access_tok", "token_type": "Bearer", "id_token": token},
            )
        return httpx.Response(404)

    client.app.state.oidc_transport = httpx.MockTransport(handler)
    login_res = client.get("/api/auth/codeforces/login?next=/dashboard", follow_redirects=False)
    assert login_res.status_code == 302
    loc = urlparse(login_res.headers["location"])
    qs = parse_qs(loc.query)
    state = qs["state"][0]
    assert "code_challenge" in qs and qs["code_challenge_method"] == ["S256"]
    captured["nonce"] = _extract_state_nonce_from_db(settings.db_path, state) or ""

    cb_res = client.get(
        f"/api/auth/codeforces/callback?code=auth_code_{sub}&state={state}",
        follow_redirects=False,
    )
    assert cb_res.status_code == 302
    assert "auth=verified" in cb_res.headers["location"]

    session_res = client.get("/api/auth/session")
    assert session_res.status_code == 200
    body = session_res.json()
    assert body["authenticated"] is True
    assert body["account"]["handle"] == handle
    assert body["permissions"]["can_submit_official"] is False
    return body["account"]["owner_id"], body["csrf_token"]


def test_oidc_rejects_invalid_expired_replay_nonce_signature_issuer_audience_and_cancellation(tmp_path: Path) -> None:
    _OIDC_CACHE.clear()
    settings = _test_settings(tmp_path)
    app = create_app(settings=settings)

    with TestClient(app) as client:
        # 1. Invalid state
        r = client.get("/api/auth/codeforces/callback?code=c1&state=bogus_state", follow_redirects=False)
        assert r.status_code == 302
        assert "auth_error=invalid_state" in r.headers["location"]
        assert client.cookies.get("fc_session") is None

        # 2. Expired state
        login_r = client.get("/api/auth/codeforces/login", follow_redirects=False)
        expired_state = parse_qs(urlparse(login_r.headers["location"]).query)["state"][0]
        conn = connect_db(settings.db_path)
        conn.execute("UPDATE oauth_states SET expires_at = '2020-01-01T00:00:00+00:00'")
        conn.commit()
        conn.close()
        r = client.get(f"/api/auth/codeforces/callback?code=c2&state={expired_state}", follow_redirects=False)
        assert "auth_error=state_expired" in r.headers["location"]

        # Helper to run a fresh login and test one bad id_token case
        def run_bad_token_case(token_builder, expected_err: str) -> None:
            _OIDC_CACHE.clear()
            app.state.oidc_transport = httpx.MockTransport(
                lambda req: httpx.Response(200, json={"id_token": token_builder()})
                if "oauth/token" in str(req.url)
                else httpx.Response(200, json={
                    "issuer": "https://codeforces.com",
                    "authorization_endpoint": "https://codeforces.com/oauth/authorize",
                    "token_endpoint": "https://codeforces.com/oauth/token",
                })
            )
            lr = client.get("/api/auth/codeforces/login", follow_redirects=False)
            st = parse_qs(urlparse(lr.headers["location"]).query)["state"][0]
            cb = client.get(f"/api/auth/codeforces/callback?code=c_bad&state={st}", follow_redirects=False)
            assert cb.status_code == 302
            assert f"auth_error={expected_err}" in cb.headers["location"]
            assert client.get("/api/auth/session").json()["authenticated"] is False

        # 3. Wrong nonce
        run_bad_token_case(lambda: _mint_id_token(nonce="wrong_nonce"), "invalid_nonce")
        # 4. Expired ID token
        run_bad_token_case(lambda: _mint_id_token(exp_offset_seconds=-120), "token_expired")
        # 5. Wrong HS256 signature
        run_bad_token_case(
            lambda: _mint_id_token(secret="wrong_secret_32bytes_minimum_hmac_key_999"),
            "invalid_token",
        )
        # 6. Wrong issuer
        run_bad_token_case(lambda: _mint_id_token(iss="https://evil.example"), "invalid_issuer")
        # 7. Wrong audience
        run_bad_token_case(lambda: _mint_id_token(aud="other_app"), "invalid_audience")

        # 8. OAuth cancellation
        lr = client.get("/api/auth/codeforces/login", follow_redirects=False)
        st_cancel = parse_qs(urlparse(lr.headers["location"]).query)["state"][0]
        cb_cancel = client.get(
            f"/api/auth/codeforces/callback?error=access_denied&state={st_cancel}",
            follow_redirects=False,
        )
        assert cb_cancel.status_code == 302
        assert "auth_error=login_cancelled" in cb_cancel.headers["location"]

        # 9. Callback replay attack using single-use consumed state
        lr2 = client.get("/api/auth/codeforces/login", follow_redirects=False)
        st2 = parse_qs(urlparse(lr2.headers["location"]).query)["state"][0]
        client.app.state.oidc_transport = httpx.MockTransport(
            lambda req: httpx.Response(
                200,
                json={
                    "id_token": _mint_id_token(
                        sub="555",
                        handle="ReplayCheck",
                        nonce=_extract_state_nonce_from_db(settings.db_path, st2),
                    )
                },
            )
            if "oauth/token" in str(req.url)
            else httpx.Response(404)
        )
        first = client.get(f"/api/auth/codeforces/callback?code=c_ok&state={st2}", follow_redirects=False)
        assert "auth=verified" in first.headers["location"]
        replay = client.get(f"/api/auth/codeforces/callback?code=c_ok&state={st2}", follow_redirects=False)
        assert "auth_error=state_replayed" in replay.headers["location"]


def test_session_authz_csrf_expiration_logout_missing_config_and_network_errors(tmp_path: Path) -> None:
    _OIDC_CACHE.clear()
    # Missing env config check
    unconfigured = create_app(settings=_test_settings(tmp_path, client_id=None, client_secret=None))
    with TestClient(unconfigured) as client_unconf:
        sess = client_unconf.get("/api/auth/session").json()
        assert sess["oidc_configured"] is False
        assert sess["authenticated"] is False
        redir = client_unconf.get("/api/auth/codeforces/login", follow_redirects=False)
        assert redir.status_code == 302
        assert "auth_error=oidc_not_configured" in redir.headers["location"]

    # Configured app checks
    settings = _test_settings(tmp_path)
    app = create_app(settings=settings)
    with TestClient(app) as client:
        _seed_catalog(settings.db_path)

        # Unauthenticated calls to auth-only endpoints must 401
        assert client.post("/api/auth/logout").status_code == 401
        assert client.post("/api/auth/migrate", json={"action": "migrate"}).status_code == 401

        # Forged/invalid session cookie must be rejected with 401 on private endpoints
        client.cookies.set("fc_session", "forged-cookie-value")
        assert client.get("/api/notes").status_code == 401
        assert client.get("/api/bookmarks").status_code == 401
        assert client.get("/api/lists").status_code == 401
        assert client.get("/api/revisions").status_code == 401
        assert client.get("/api/execute/history/1850E").status_code == 401
        assert client.put("/api/notes/1850E", json={"content_markdown": "x"}).status_code == 401
        client.cookies.clear()

        # Token endpoint network failure handled cleanly
        app.state.oidc_transport = httpx.MockTransport(
            lambda req: (_ for _ in ()).throw(httpx.ConnectError("DNS unavailable", request=req))
        )
        lr = client.get("/api/auth/codeforces/login", follow_redirects=False)
        st = parse_qs(urlparse(lr.headers["location"]).query)["state"][0]
        net_cb = client.get(f"/api/auth/codeforces/callback?code=c_net&state={st}", follow_redirects=False)
        assert net_cb.status_code == 302
        assert "auth_error=token_network_error" in net_cb.headers["location"]

        # Real mock login -> CSRF enforcement on state-changing routes
        _, csrf = _login_via_mock_oidc(client, settings, sub="777", handle="CsrfTester")
        assert client.put("/api/notes/1850E", json={"content_markdown": "missing csrf"}).status_code == 403
        assert client.put(
            "/api/notes/1850E",
            json={"content_markdown": "bad csrf"},
            headers={"X-CSRF-Token": "wrong"},
        ).status_code == 403
        assert client.put(
            "/api/notes/1850E",
            json={"content_markdown": "verified note"},
            headers={"X-CSRF-Token": csrf},
        ).status_code == 200

        # Logout revokes session & clears cookie
        assert client.post("/api/auth/logout").status_code == 403
        out = client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})
        assert out.status_code == 200
        assert out.json()["logged_out"] is True
        assert client.get("/api/auth/session").json()["authenticated"] is False

        # Re-login then simulate session expiration in SQLite
        _, csrf2 = _login_via_mock_oidc(client, settings, sub="777", handle="CsrfTester")
        conn = connect_db(settings.db_path)
        conn.execute("UPDATE auth_sessions SET expires_at = '2020-01-01T00:00:00+00:00'")
        conn.commit()
        conn.close()
        assert client.get("/api/notes").status_code == 401
        assert client.put(
            "/api/notes/1850E",
            json={"content_markdown": "expired"},
            headers={"X-CSRF-Token": csrf2},
        ).status_code == 401
        assert client.get("/api/auth/session").json()["authenticated"] is False


def test_cross_account_isolation_and_conflict_safe_local_migration(tmp_path: Path) -> None:
    _OIDC_CACHE.clear()
    settings = _test_settings(tmp_path)
    app = create_app(settings=settings)

    with TestClient(app) as anon_client:
        _seed_catalog(settings.db_path)
        # Anonymous local_default creates local data
        anon_client.put("/api/notes/4A", json={"content_markdown": "Local 4A note"})
        anon_client.put("/api/notes/1850E", json={"content_markdown": "Local 1850E note"})
        anon_client.put("/api/bookmarks/4A", json={"category": "LocalCat", "labels": ["warm"]})
        anon_client.put("/api/bookmarks/1850E", json={"category": "BinarySearch", "labels": []})
        anon_client.post("/api/lists", json={"title": "Local Practice Sheet", "description": "from anon"})
        anon_client.put("/api/revisions/4A", json={"reason": "important", "next_revision_date": "2026-12-20"})
        conn = connect_db(settings.db_path)
        conn.execute(
            """
            INSERT INTO run_history (id, owner_id, problem_id, language, language_version, provider, source_code, comparison_mode, overall_status, passed_count, total_count, results_json, created_at)
            VALUES ('run_local_1', 'local_default', '1850E', 'cpp20', 'GCC', 'judge0', 'int main(){}', 'normalized', 'passed', 1, 1, '[]', '2026-12-12T00:00:00+00:00')
            """
        )
        conn.commit()
        conn.close()

    # User A logs in, creates conflicting 4A data BEFORE migrating, and should NOT see local_default yet
    with TestClient(app) as client_a:
        _, csrf_a = _login_via_mock_oidc(client_a, settings, sub="1001", handle="UserAlpha")
        assert client_a.get("/api/notes").json()["items"] == []
        assert client_a.get("/api/bookmarks").json()["items"] == []
        assert client_a.get("/api/lists").json()["items"] == []
        assert client_a.get("/api/revisions").json()["items"] == []
        assert client_a.get("/api/execute/history/1850E").json()["items"] == []

        # Create UserAlpha's own 4A note, bookmark, and revision (conflicts with local_default 4A!)
        client_a.put(
            "/api/notes/4A",
            json={"content_markdown": "Alpha OWN 4A note"},
            headers={"X-CSRF-Token": csrf_a},
        )
        client_a.put(
            "/api/bookmarks/4A",
            json={"category": "AlphaKeep", "labels": ["mine"]},
            headers={"X-CSRF-Token": csrf_a},
        )
        client_a.put(
            "/api/revisions/4A",
            json={"reason": "difficult", "next_revision_date": "2026-12-25"},
            headers={"X-CSRF-Token": csrf_a},
        )

        # Explicitly confirm conflict-safe migration
        mig = client_a.post(
            "/api/auth/migrate",
            json={"action": "migrate"},
            headers={"X-CSRF-Token": csrf_a},
        )
        assert mig.status_code == 200
        mig_data = mig.json()
        assert mig_data["action"] == "migrate"
        assert mig_data["migrated"] is True
        assert mig_data["notes_migrated"] == 1  # 1850E moved, 4A skipped
        assert mig_data["bookmarks_migrated"] == 1
        assert mig_data["lists_migrated"] == 1
        assert mig_data["revisions_migrated"] == 0
        assert mig_data["runs_migrated"] == 1
        assert mig_data["conflicts_preserved"] == 3  # 4A note + bookmark + revision preserved

        # Verify UserAlpha kept its own 4A note and received 1850E note, list, run_history
        assert client_a.get("/api/notes/4A").json()["content_markdown"] == "Alpha OWN 4A note"
        assert client_a.get("/api/notes/1850E").json()["content_markdown"] == "Local 1850E note"
        assert len(client_a.get("/api/lists").json()["items"]) == 1
        assert len(client_a.get("/api/execute/history/1850E").json()["items"]) == 1

    # User B logs in: must be 100% isolated from UserAlpha AND local_default even when passing ?handle=UserAlpha
    with TestClient(app) as client_b:
        _, _csrf_b = _login_via_mock_oidc(client_b, settings, sub="2002", handle="UserBeta")
        assert client_b.get("/api/notes").json()["items"] == []
        assert client_b.get("/api/bookmarks?handle=UserAlpha").json()["items"] == []
        assert client_b.get("/api/lists?handle=UserAlpha").json()["items"] == []
        assert client_b.get("/api/revisions?handle=UserAlpha").json()["items"] == []
        assert client_b.get("/api/execute/history/1850E").json()["items"] == []
