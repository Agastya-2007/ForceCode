from pathlib import Path
from fastapi.testclient import TestClient
import httpx

from app.config import Settings
from app.main import create_app
from app.services.cf_client import CodeforcesClient


def _make_settings(tmp_path: Path) -> Settings:
    return Settings(
        db_path=tmp_path / "test_forcecode.db",
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=2,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173",),
    )


def test_sync_handles_missing_ratings_duplicates_and_queries(tmp_path: Path) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/contest.list"):
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "result": [
                        {
                            "id": 1850,
                            "name": "Codeforces Round 886 (Div. 4)",
                            "type": "ICPC",
                            "phase": "FINISHED",
                            "frozen": False,
                            "durationSeconds": 7200,
                            "startTimeSeconds": 1690000000,
                        },
                        {
                            "id": 4,
                            "name": "Codeforces Beta Round 4",
                            "type": "ICPC",
                            "phase": "FINISHED",
                        },
                    ],
                },
            )
        if request.url.path.endswith("/problemset.problems"):
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "result": {
                        "problems": [
                            {
                                "contestId": 1850,
                                "index": "E",
                                "name": "Cardboard for Pictures",
                                "type": "PROGRAMMING",
                                "rating": 1100,
                                "tags": ["binary search", "math", "math"],
                            },
                            # Duplicate problem entry should be deduplicated cleanly
                            {
                                "contestId": 1850,
                                "index": "E",
                                "name": "Cardboard for Pictures",
                                "rating": 1100,
                                "tags": ["binary search"],
                            },
                            # Missing rating + missing contestId/points
                            {
                                "index": "Z",
                                "name": "Unrated Legacy Problem",
                                "tags": ["implementation"],
                            },
                            # Malformed entry missing name -> skipped
                            {
                                "contestId": 4,
                                "index": "X",
                                "name": "",
                            },
                        ],
                        "problemStatistics": [
                            {"contestId": 1850, "index": "E", "solvedCount": 38920},
                        ],
                    },
                },
            )
        return httpx.Response(404)

    cf_client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=1,
        transport=httpx.MockTransport(handler),
    )
    app = create_app(settings=_make_settings(tmp_path), cf_client=cf_client)

    with TestClient(app) as client:
        health_before = client.get("/api/health")
        assert health_before.status_code == 200
        assert health_before.json()["problems_count"] == 0

        sync_res = client.post("/api/sync/problems")
        assert sync_res.status_code == 200
        payload = sync_res.json()
        assert payload["contests_synced"] == 2
        assert payload["problems_imported"] == 2
        assert payload["duplicates_skipped"] == 1
        assert payload["malformed_skipped"] == 1
        assert payload["unrated_count"] == 1

        # Query all problems
        res_all = client.get("/api/problems")
        assert res_all.status_code == 200
        data_all = res_all.json()
        assert data_all["total"] == 2
        assert data_all["items"][0]["problem_id"] == "1850E"
        assert data_all["items"][0]["tags"] == ["binary search", "math"]
        assert data_all["items"][0]["contest_name"] == "Codeforces Round 886 (Div. 4)"

        # Exclude unrated
        res_rated = client.get("/api/problems?include_unrated=false")
        assert res_rated.json()["total"] == 1

        # Filter by tag
        res_tag = client.get("/api/problems?tag=binary+search")
        assert res_tag.json()["total"] == 1

        # Single problem endpoint + 404 check
        res_one = client.get("/api/problems/1850e")
        assert res_one.status_code == 200
        assert res_one.json()["contest"]["id"] == 1850

        res_missing = client.get("/api/problems/9999Z")
        assert res_missing.status_code == 404

        # Contests & tags endpoints
        assert client.get("/api/contests").json()["total"] == 2
        tags_items = client.get("/api/tags").json()["items"]
        assert len(tags_items) == 3


def test_sync_failure_returns_explicit_http_error_never_mock_data(tmp_path: Path) -> None:
    def failing_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="Service Unavailable")

    cf_client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=1,
        backoff_base_seconds=0.0,
        transport=httpx.MockTransport(failing_handler),
    )
    app = create_app(settings=_make_settings(tmp_path), cf_client=cf_client)

    with TestClient(app) as client:
        res = client.post("/api/sync/problems")
        assert res.status_code == 503
        assert "error" in res.json()["detail"]

        # Cache must remain empty rather than populated with silent mock data
        problems_res = client.get("/api/problems")
        assert problems_res.status_code == 200
        assert problems_res.json()["total"] == 0

        health_res = client.get("/api/health")
        assert health_res.json()["sync_status"] == "failed"
