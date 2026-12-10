from pathlib import Path
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def _make_settings(tmp_path: Path) -> Settings:
    return Settings(
        db_path=tmp_path / "test_statements.db",
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=1,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173", "http://localhost:5173"),
    )


def test_statement_import_cache_refresh_delete_and_whitespace(tmp_path: Path) -> None:
    app = create_app(settings=_make_settings(tmp_path))

    with TestClient(app) as client:
        # Initially empty
        assert client.get("/api/problems/4A/statement").status_code == 404
        assert client.get("/api/statements/stats").json() == {"cached_count": 0, "total_bytes": 0}

        # Import 4A, 1850E, and Gym 102961U with exact whitespace & complex math/img
        res_4a = client.post(
            "/api/problems/4A/statement",
            headers={"Origin": "http://127.0.0.1:5173"},
            json={
                "title": "A. Watermelon",
                "time_limit": "1 second",
                "memory_limit": "64 megabytes",
                "statement_html": "<p>Split $$w$$ into two even parts where $$1 \\le w \\le 100$$.</p>",
                "input_spec_html": "<p>Integer $$w$$.</p>",
                "output_spec_html": "<p>YES or NO.</p>",
                "notes_html": "<p>For example, $$8 = 2 + 6$$.</p>",
                "samples": [{"input": "8\n", "output": "YES\n"}],
                "source_url": "https://codeforces.com/problemset/problem/4/A",
                "import_source": "extension",
            },
        )
        assert res_4a.status_code == 200
        assert res_4a.json()["samples"] == [{"input": "8\n", "output": "YES\n"}]

        res_gym = client.post(
            "/api/problems/102961U/statement",
            headers={
                "Origin": "chrome-extension://abcdefghijklmnop",
                "X-ForceCode-Client": "forcecode-extension",
            },
            json={
                "title": "U. Factory Machines",
                "time_limit": "1.0 s",
                "memory_limit": "512 MB",
                "statement_html": "<p>Compute $$\\sum_{i=1}^n \\lfloor T / k_i \\rfloor \\ge t$$.</p><img src=\"https://codeforces.com/predownloaded/demo.png\" alt=\"diagram\"/>",
                "samples": [
                    {"input": "3 7\n3 2 5\n", "output": "8\n"},
                    {"input": "1 1\n10\n", "output": "10\n"},
                ],
                "source_url": "https://codeforces.com/gym/102961/problem/U",
                "import_source": "extension",
            },
        )
        assert res_gym.status_code == 200
        assert len(res_gym.json()["samples"]) == 2
        assert res_gym.json()["samples"][0]["input"] == "3 7\n3 2 5\n"

        stats = client.get("/api/statements/stats").json()
        assert stats["cached_count"] == 2
        assert stats["total_bytes"] > 100

        # Refresh 4A updates timestamp & preserves cache
        res_refresh = client.post(
            "/api/problems/4A/statement",
            headers={"Origin": "http://127.0.0.1:5173"},
            json={
                "title": "A. Watermelon (Refreshed)",
                "time_limit": "1 second",
                "memory_limit": "64 megabytes",
                "statement_html": "<p>Updated statement.</p>",
                "samples": [{"input": "8\n", "output": "YES\n"}],
                "source_url": "https://codeforces.com/problemset/problem/4/A",
                "import_source": "manual",
            },
        )
        assert res_refresh.status_code == 200
        assert client.get("/api/problems/4A/statement").json()["title"] == "A. Watermelon (Refreshed)"

        # Delete cached statement
        del_res = client.delete(
            "/api/problems/4A/statement",
            headers={"Origin": "http://127.0.0.1:5173"},
        )
        assert del_res.status_code == 200
        assert client.get("/api/problems/4A/statement").status_code == 404
        assert client.get("/api/statements/stats").json()["cached_count"] == 1


def test_companion_import_and_security_rejections(tmp_path: Path) -> None:
    app = create_app(settings=_make_settings(tmp_path))

    with TestClient(app) as client:
        # Reject unauthorized website origin
        bad_origin = client.post(
            "/api/problems/1850E/statement",
            headers={"Origin": "https://evil.example.com"},
            json={
                "title": "E. Cardboard for Pictures",
                "statement_html": "<p>Hi</p>",
                "samples": [],
                "source_url": "https://codeforces.com/problemset/problem/1850/E",
            },
        )
        assert bad_origin.status_code == 403

        # Reject extension origin missing X-ForceCode-Client header
        bad_ext = client.post(
            "/api/problems/1850E/statement",
            headers={"Origin": "chrome-extension://abcdefghijklmnop"},
            json={
                "title": "E. Cardboard for Pictures",
                "statement_html": "<p>Hi</p>",
                "samples": [],
                "source_url": "https://codeforces.com/problemset/problem/1850/E",
            },
        )
        assert bad_ext.status_code == 403

        # Reject private group URL
        group_res = client.post(
            "/api/problems/1850E/statement",
            headers={"Origin": "http://127.0.0.1:5173"},
            json={
                "title": "Private Group Problem",
                "statement_html": "<p>Secret</p>",
                "samples": [],
                "source_url": "https://codeforces.com/group/xyz/contest/100/problem/A",
            },
        )
        assert group_res.status_code == 403

        # Reject restricted flag
        restricted_res = client.post(
            "/api/problems/1850E/statement",
            headers={"Origin": "http://127.0.0.1:5173"},
            json={
                "title": "Restricted",
                "statement_html": "<p>Secret</p>",
                "samples": [],
                "source_url": "https://codeforces.com/problemset/problem/1850/E",
                "is_restricted": True,
            },
        )
        assert restricted_res.status_code == 403

        # Reject non-Codeforces URL
        non_cf = client.post(
            "/api/problems/1850E/statement",
            headers={"Origin": "http://127.0.0.1:5173"},
            json={
                "title": "Bad URL",
                "statement_html": "<p>Hi</p>",
                "samples": [],
                "source_url": "https://example.com/problem/1850/E",
            },
        )
        assert non_cf.status_code == 400

        # Reject malformed problem ID
        bad_id = client.post(
            "/api/problems/bad$id/statement",
            headers={"Origin": "http://127.0.0.1:5173"},
            json={
                "title": "Bad ID",
                "statement_html": "<p>Hi</p>",
                "samples": [],
                "source_url": "https://codeforces.com/problemset/problem/1850/E",
            },
        )
        assert bad_id.status_code == 400

        # Reject oversized payload
        oversized = client.post(
            "/api/problems/1850E/statement",
            headers={"Origin": "http://127.0.0.1:5173"},
            json={
                "title": "Huge",
                "statement_html": "x" * 260_000,
                "samples": [],
                "source_url": "https://codeforces.com/problemset/problem/1850/E",
            },
        )
        assert oversized.status_code == 413

        # Competitive Companion import works cleanly
        cc_res = client.post(
            "/api/import/companion",
            headers={"Origin": "http://127.0.0.1:5173"},
            json={
                "name": "E. Cardboard for Pictures",
                "url": "https://codeforces.com/problemset/problem/1850/E",
                "timeLimit": 2000,
                "memoryLimit": 256,
                "tests": [
                    {"input": "2\n3 50\n3 2 1\n1 100\n6\n", "output": "1\n2\n"},
                ],
            },
        )
        assert cc_res.status_code == 200
        assert cc_res.json()["problem_id"] == "1850E"
        assert cc_res.json()["time_limit"] == "2 seconds"
        assert cc_res.json()["memory_limit"] == "256 megabytes"
        assert cc_res.json()["samples"][0]["output"] == "1\n2\n"
