from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient
import httpx
import jwt

from app.config import Settings
from app.db import connect_db
from app.main import create_app
from app.services.auth_service import _OIDC_CACHE
from app.services.cf_client import CodeforcesAPIError

TEST_SECRET = "fc_phase9_test_secret_32bytes_hmac_key_012345"


def _settings(
    tmp_path: Path,
    *,
    submissions_enabled: bool = True,
    allow_live_contest_handoff: bool = True,
) -> Settings:
    return Settings(
        db_path=tmp_path / "phase9.db",
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=1,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173",),
        cf_client_id="fc_phase9_client",
        cf_client_secret=TEST_SECRET,
        cf_redirect_uri="http://127.0.0.1:5173/api/auth/codeforces/callback",
        cf_oidc_issuer="https://codeforces.com",
        cf_oidc_discovery_url="https://codeforces.com/.well-known/openid-configuration",
        frontend_origin="http://127.0.0.1:5173",
        session_cookie_name="fc_session",
        session_ttl_seconds=3600,
        cookie_secure=False,
        submissions_enabled=submissions_enabled,
        allow_live_contest_handoff=allow_live_contest_handoff,
    )


class FakeCodeforcesClient:
    """Deterministic fake CodeforcesClient returning configurable user.status batches."""

    def __init__(self, status_batches: list[list[dict[str, Any]]] | None = None) -> None:
        self.status_batches = list(status_batches or [[]])
        self.raise_rate_limit = False
        self.calls: list[str] = []

    async def fetch_user_info(self, handle: str) -> dict[str, Any]:
        self.calls.append(f"user.info:{handle}")
        return {"handle": handle, "rating": 1420, "maxRating": 1450, "rank": "specialist"}

    async def fetch_user_rating(self, handle: str) -> list[dict[str, Any]]:
        self.calls.append(f"user.rating:{handle}")
        return []

    async def fetch_user_status(
        self, handle: str, *, from_index: int = 1, count: int = 10
    ) -> list[dict[str, Any]]:
        self.calls.append(f"user.status:{handle}:{from_index}:{count}")
        if self.raise_rate_limit:
            raise CodeforcesAPIError(
                "Codeforces API call limit exceeded.",
                status_code=429,
                is_rate_limited=True,
            )
        if len(self.status_batches) > 1:
            return self.status_batches.pop(0)
        return self.status_batches[0]


def _seed_catalog(db_path: Path) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = connect_db(db_path)
    try:
        conn.executemany(
            """
            INSERT OR IGNORE INTO contests (id, name, type, phase, frozen, duration_seconds, start_time_seconds, updated_at)
            VALUES (?, ?, 'CF', ?, 0, 7200, 1700000000, ?)
            """,
            [
                (1850, "Codeforces Round 886 (Div. 4)", "FINISHED", now_iso),
                (2099, "Live Ongoing Contest", "CODING", now_iso),
                (102961, "CSES Gym Mirror", "FINISHED", now_iso),
            ],
        )
        conn.executemany(
            """
            INSERT OR IGNORE INTO problems (problem_id, contest_id, problem_index, name, rating, solved_count, tags_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                ("1850E", 1850, "E", "Cardboard for Pictures", 1100, 28000, '["binary search", "math"]', now_iso),
                ("2099A", 2099, "A", "Live Problem", 900, 500, '["implementation"]', now_iso),
                ("acmsguru-100", 100, "100", "A+B", None, 40000, '["math"]', now_iso),
            ],
        )
        conn.commit()
    finally:
        conn.close()


def _login_user(client: TestClient, settings: Settings, *, sub: str, handle: str) -> str:
    _OIDC_CACHE.clear()
    captured: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        if "openid-configuration" in str(request.url):
            return httpx.Response(
                200,
                json={
                    "issuer": "https://codeforces.com",
                    "authorization_endpoint": "https://codeforces.com/oauth/authorize",
                    "token_endpoint": "https://codeforces.com/oauth/token",
                },
            )
        if "oauth/token" in str(request.url):
            now = datetime.now(timezone.utc)
            tok = jwt.encode(
                {
                    "sub": sub,
                    "iss": "https://codeforces.com",
                    "aud": "fc_phase9_client",
                    "iat": int(now.timestamp()),
                    "exp": int((now + timedelta(minutes=5)).timestamp()),
                    "handle": handle,
                    "nonce": captured.get("nonce"),
                },
                TEST_SECRET,
                algorithm="HS256",
            )
            return httpx.Response(200, json={"id_token": tok})
        return httpx.Response(404)

    client.app.state.oidc_transport = httpx.MockTransport(handler)
    lr = client.get("/api/auth/codeforces/login", follow_redirects=False)
    st = parse_qs(urlparse(lr.headers["location"]).query)["state"][0]
    conn = connect_db(settings.db_path)
    captured["nonce"] = conn.execute(
        "SELECT nonce FROM oauth_states WHERE state = ?", (st,)
    ).fetchone()["nonce"]
    conn.close()

    cb = client.get(f"/api/auth/codeforces/callback?code=c_{sub}&state={st}", follow_redirects=False)
    assert "auth=verified" in cb.headers["location"]
    return client.get("/api/auth/session").json()["csrf_token"]


def test_submission_intent_auth_csrf_duplicates_variants_and_gym_mapping(tmp_path: Path) -> None:
    cfg = _settings(tmp_path, allow_live_contest_handoff=False)
    fake_cf = FakeCodeforcesClient([[{"id": 5000, "creationTimeSeconds": 1700000100}]])
    app = create_app(settings=cfg, cf_client=fake_cf)  # type: ignore[arg-type]

    with TestClient(app) as client:
        _seed_catalog(cfg.db_path)

        # Unauthenticated calls must 401
        assert client.get("/api/submissions/intents").status_code == 401
        assert client.post(
            "/api/submissions/intents",
            json={"problem_id": "1850E", "language_id": "cpp20", "source_code": "int main(){}"},
        ).status_code == 401

        csrf = _login_user(client, cfg, sub="101", handle="Agastya_Agarwal")

        # Missing/wrong CSRF returns 403
        assert client.post(
            "/api/submissions/intents",
            json={"problem_id": "1850E", "language_id": "cpp20", "source_code": "int main(){}"},
        ).status_code == 403

        # Unsupported variant (acmsguru) & live contest disabled -> clean rejections
        bad_acmsguru = client.post(
            "/api/submissions/intents",
            json={"problem_id": "acmsguru-100", "language_id": "cpp20", "source_code": "int main(){}"},
            headers={"X-CSRF-Token": csrf},
        )
        assert bad_acmsguru.status_code == 400
        assert bad_acmsguru.json()["detail"]["code"] == "unsupported_problem_variant"

        live_blocked = client.post(
            "/api/submissions/intents",
            json={"problem_id": "2099A", "language_id": "cpp20", "source_code": "int main(){}"},
            headers={"X-CSRF-Token": csrf},
        )
        assert live_blocked.status_code == 403
        assert live_blocked.json()["detail"]["code"] == "live_contest_disabled"

        # Valid PyPy 3 creation + baseline capture
        created = client.post(
            "/api/submissions/intents",
            json={"problem_id": "1850E", "language_id": "pypy3", "source_code": "print(42)"},
            headers={"X-CSRF-Token": csrf},
        )
        assert created.status_code == 200
        intent = created.json()
        assert intent["submit_url"] == "https://codeforces.com/problemset/submit"
        assert intent["language_id"] == "pypy3"
        assert intent["baseline_submission_id"] == 5000
        assert intent["linkage_mode"] == "unlinked"

        # Duplicate active identical intent is blocked (409)
        dup = client.post(
            "/api/submissions/intents",
            json={"problem_id": "1850E", "language_id": "pypy3", "source_code": "print(42)"},
            headers={"X-CSRF-Token": csrf},
        )
        assert dup.status_code == 409
        assert dup.json()["detail"]["code"] == "duplicate_intent"

        # Gym problem URL mapping (102961U)
        gym = client.post(
            "/api/submissions/intents",
            json={"problem_id": "102961U", "language_id": "cpp17", "source_code": "int main(){}"},
            headers={"X-CSRF-Token": csrf},
        )
        assert gym.status_code == 200
        assert gym.json()["target_mode"] == "gym"
        assert gym.json()["submit_url"] == "https://codeforces.com/gym/102961/submit"


def test_exact_browser_linkage_candidate_non_autobind_verdict_progression_and_cancel(tmp_path: Path) -> None:
    cfg = _settings(tmp_path)
    now_ts = int(datetime.now(timezone.utc).timestamp())
    sub_testing = {
        "id": 5120,
        "contestId": 1850,
        "creationTimeSeconds": now_ts,
        "problem": {"contestId": 1850, "index": "E", "name": "Cardboard for Pictures"},
        "author": {"members": [{"handle": "Agastya_Agarwal"}]},
        "programmingLanguage": "PyPy 3-64",
        "verdict": "TESTING",
        "testset": "TESTS",
        "passedTestCount": 4,
        "timeConsumedMillis": 0,
        "memoryConsumedBytes": 0,
    }
    sub_ok = {
        **sub_testing,
        "verdict": "OK",
        "passedTestCount": 21,
        "timeConsumedMillis": 140,
        "memoryConsumedBytes": 4096000,
    }
    sub_other_problem = {
        **sub_testing,
        "id": 5125,
        "problem": {"contestId": 1850, "index": "A", "name": "Other"},
    }
    fake_cf = FakeCodeforcesClient([
        [{"id": 5100, "creationTimeSeconds": now_ts - 600}],  # baseline check
        [sub_testing],  # /browser-link check
        [sub_ok],       # /track check -> terminal + auto sync!
        [sub_ok],       # sync_user_profile user.status batch
    ])
    app = create_app(settings=cfg, cf_client=fake_cf)  # type: ignore[arg-type]

    with TestClient(app) as client:
        _seed_catalog(cfg.db_path)
        csrf = _login_user(client, cfg, sub="101", handle="Agastya_Agarwal")

        intent = client.post(
            "/api/submissions/intents",
            json={"problem_id": "1850E", "language_id": "pypy3", "source_code": "print(1)"},
            headers={"X-CSRF-Token": csrf},
        ).json()
        assert intent["baseline_submission_id"] == 5100

        # Browser account mismatch blocked (403)
        mismatch = client.post(
            f"/api/submissions/intents/{intent['id']}/browser-link",
            json={"official_submission_id": 5120, "browser_handle": "SomeoneElse"},
            headers={"X-CSRF-Token": csrf},
        )
        assert mismatch.status_code == 403

        # Stale ID rejected (409)
        stale = client.post(
            f"/api/submissions/intents/{intent['id']}/browser-link",
            json={"official_submission_id": 5090, "browser_handle": "Agastya_Agarwal"},
            headers={"X-CSRF-Token": csrf},
        )
        assert stale.status_code == 409

        # Exact capture -> TESTING
        linked = client.post(
            f"/api/submissions/intents/{intent['id']}/browser-link",
            json={"official_submission_id": 5120, "browser_handle": "Agastya_Agarwal"},
            headers={"X-CSRF-Token": csrf},
        )
        assert linked.status_code == 200
        assert linked.json()["linkage_mode"] == "browser_exact"
        assert linked.json()["status"] == "testing"

        # Rate-limit handling returns 503 rate_limited without fabricating verdict
        fake_cf.raise_rate_limit = True
        rl = client.post(f"/api/submissions/intents/{intent['id']}/track", headers={"X-CSRF-Token": csrf})
        assert rl.status_code == 503
        assert rl.json()["detail"]["rate_limited"] is True
        fake_cf.raise_rate_limit = False

        # Terminal OK triggers incremental profile sync automatically
        done = client.post(f"/api/submissions/intents/{intent['id']}/track", headers={"X-CSRF-Token": csrf})
        assert done.status_code == 200
        assert done.json()["status"] == "terminal"
        assert done.json()["verdict"] == "OK"
        assert done.json()["profile_synced"] is True

        dash = client.get("/api/users/Agastya_Agarwal/dashboard").json()
        assert dash["summary"]["total_solved"] == 1

        # Second intent WITHOUT browser link -> candidate matching must NEVER auto-bind even 1 match
        fake_cf.status_batches = [
            [{"id": 5120, "creationTimeSeconds": now_ts}],
            [sub_other_problem, {**sub_ok, "id": 5130, "creationTimeSeconds": now_ts + 5}],
            [{**sub_ok, "id": 5130, "creationTimeSeconds": now_ts + 5}],
            [{**sub_ok, "id": 5130, "creationTimeSeconds": now_ts + 5}],
        ]
        intent2 = client.post(
            "/api/submissions/intents",
            json={"problem_id": "1850E", "language_id": "cpp20", "source_code": "int main(){return 0;}"},
            headers={"X-CSRF-Token": csrf},
        ).json()
        tracked = client.post(
            f"/api/submissions/intents/{intent2['id']}/track",
            headers={"X-CSRF-Token": csrf},
        ).json()
        assert tracked["status"] == "needs_confirmation"
        assert tracked["linkage_mode"] == "unlinked"
        assert tracked["official_submission_id"] is None
        assert len(tracked["candidates"]) == 1
        assert tracked["candidates"][0]["submission_id"] == 5130

        # Confirm explicitly
        confirmed = client.post(
            f"/api/submissions/intents/{intent2['id']}/confirm",
            json={"official_submission_id": 5130},
            headers={"X-CSRF-Token": csrf},
        ).json()
        assert confirmed["linkage_mode"] == "user_confirmed"
        assert confirmed["official_submission_id"] == 5130

        # Third intent cancelled locally
        intent3 = client.post(
            "/api/submissions/intents",
            json={"problem_id": "1850E", "language_id": "cpp17", "source_code": "int main(){return 1;}"},
            headers={"X-CSRF-Token": csrf},
        ).json()
        cancelled = client.post(
            f"/api/submissions/intents/{intent3['id']}/cancel",
            headers={"X-CSRF-Token": csrf},
        ).json()
        assert cancelled["status"] == "cancelled"
        assert "Does not cancel" in cancelled["status_note"]


def test_cross_account_source_isolation_and_historical_import(tmp_path: Path) -> None:
    cfg = _settings(tmp_path)
    now_ts = int(datetime.now(timezone.utc).timestamp())
    sub_alpha = {
        "id": 9101,
        "contestId": 1850,
        "creationTimeSeconds": now_ts,
        "problem": {"contestId": 1850, "index": "E", "name": "Cardboard for Pictures"},
        "author": {"members": [{"handle": "AlphaUser"}]},
        "programmingLanguage": "GNU C++20",
        "verdict": "OK",
        "testset": "TESTS",
        "passedTestCount": 12,
        "timeConsumedMillis": 46,
        "memoryConsumedBytes": 1024000,
    }
    fake_cf = FakeCodeforcesClient([[sub_alpha]])
    app = create_app(settings=cfg, cf_client=fake_cf)  # type: ignore[arg-type]

    with TestClient(app) as client_alpha:
        _seed_catalog(cfg.db_path)
        csrf_a = _login_user(client_alpha, cfg, sub="1001", handle="AlphaUser")
        client_alpha.post("/api/users/AlphaUser/sync")

        # Author mismatch & bad URL blocked cleanly
        assert client_alpha.post(
            "/api/submissions/sources",
            json={
                "submission_id": 9101,
                "problem_id": "1850E",
                "contest_id": 1850,
                "author_handle": "BetaUser",
                "programming_language": "GNU C++20",
                "source_code": "int main(){}",
                "source_url": "https://codeforces.com/contest/1850/submission/9101",
            },
            headers={"X-CSRF-Token": csrf_a},
        ).status_code == 403

        assert client_alpha.post(
            "/api/submissions/sources",
            json={
                "submission_id": 9101,
                "problem_id": "1850E",
                "contest_id": 1850,
                "author_handle": "AlphaUser",
                "programming_language": "GNU C++20",
                "source_code": "int main(){}",
                "source_url": "https://evil.example/contest/1850/submission/9101",
            },
            headers={"X-CSRF-Token": csrf_a},
        ).status_code == 400

        # Valid import stores source privately under AlphaUser
        saved = client_alpha.post(
            "/api/submissions/sources",
            json={
                "submission_id": 9101,
                "problem_id": "1850E",
                "contest_id": 1850,
                "author_handle": "AlphaUser",
                "programming_language": "GNU C++20",
                "source_code": "int main() { return 0; }",
                "source_url": "https://codeforces.com/contest/1850/submission/9101",
            },
            headers={"X-CSRF-Token": csrf_a},
        )
        assert saved.status_code == 200

        # AlphaUser sees imported source in their own /users/AlphaUser/submissions response
        alpha_subs = client_alpha.get("/api/users/AlphaUser/submissions").json()["items"]
        assert alpha_subs[0]["source_origin"] == "codeforces_imported"
        assert alpha_subs[0]["source_code"] == "int main() { return 0; }"

    # User Beta & anonymous users must NEVER see AlphaUser's private source or intents!
    with TestClient(app) as client_beta:
        # Anonymous public lookup hides private source
        anon_subs = client_beta.get("/api/users/AlphaUser/submissions").json()["items"]
        assert anon_subs[0]["source_origin"] == "codeforces_historical"
        assert anon_subs[0]["source_code"] is None

        csrf_b = _login_user(client_beta, cfg, sub="2002", handle="BetaUser")
        assert client_beta.get("/api/submissions/sources/9101").status_code == 404
        assert client_beta.delete("/api/submissions/sources/9101", headers={"X-CSRF-Token": csrf_b}).status_code == 404

        beta_lookup_alpha = client_beta.get("/api/users/AlphaUser/submissions").json()["items"]
        assert beta_lookup_alpha[0]["source_origin"] == "codeforces_historical"
        assert beta_lookup_alpha[0]["source_code"] is None


def test_multiline_whitespace_indentation_and_reimport_repair(tmp_path: Path) -> None:
    cfg = _settings(tmp_path)
    app = create_app(settings=cfg, cf_client=FakeCodeforcesClient([[]]))  # type: ignore[arg-type]

    cpp_code = (
        "#include <bits/stdc++.h>\n"
        "using namespace std;\n"
        "\n"
        "// Solve test case\n"
        "int main() {\n"
        "\tint a = 1, b = 2;\n"
        "    if (a < b && b > 0) {\n"
        "        cout << \"YES\\n\";\n"
        "    }\n"
        "    return 0;\n"
        "}"
    )
    python_code = (
        "import sys\n"
        "\n"
        "# Nested indentation must stay intact\n"
        "def solve():\n"
        "    for i in range(3):\n"
        "        if i % 2 == 0:\n"
        "            print(i)\n"
        "\n"
        "solve()"
    )
    java_code = (
        "import java.io.*;\n"
        "\n"
        "public class Main {\n"
        "    public static void main(String[] args) {\n"
        "        // Special chars: & < >\n"
        "        System.out.println(\"OK\");\n"
        "    }\n"
        "}"
    )

    with TestClient(app) as client:
        _seed_catalog(cfg.db_path)
        csrf = _login_user(client, cfg, sub="303", handle="IndentTester")

        for idx, (lang, code) in enumerate(
            [
                ("C++20 (GCC 13-64)", cpp_code),
                ("Python 3", python_code),
                ("Java 21", java_code),
            ],
            start=1,
        ):
            sub_id = 7000 + idx
            # First simulate an older corrupted single-line import, then repair via re-import
            assert (
                client.post(
                    "/api/submissions/sources",
                    json={
                        "submission_id": sub_id,
                        "problem_id": "1850E",
                        "contest_id": 1850,
                        "author_handle": "IndentTester",
                        "programming_language": lang,
                        "source_code": code.replace("\n", ""),
                        "source_url": f"https://codeforces.com/contest/1850/submission/{sub_id}",
                    },
                    headers={"X-CSRF-Token": csrf},
                ).status_code
                == 200
            )
            reimported = client.post(
                "/api/submissions/sources",
                json={
                    "submission_id": sub_id,
                    "problem_id": "1850E",
                    "contest_id": 1850,
                    "author_handle": "IndentTester",
                    "programming_language": lang,
                    "source_code": code,
                    "source_url": f"https://codeforces.com/contest/1850/submission/{sub_id}",
                },
                headers={"X-CSRF-Token": csrf},
            )
            assert reimported.status_code == 200
            fetched = client.get(f"/api/submissions/sources/{sub_id}").json()
            assert fetched["source_code"] == code

