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


def _sample_catalog_handler(request: httpx.Request) -> httpx.Response:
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
                        "startTimeSeconds": 1270000000,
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
                        {
                            "contestId": 4,
                            "index": "A",
                            "name": "Watermelon",
                            "type": "PROGRAMMING",
                            "rating": 800,
                            "tags": ["brute force", "math"],
                        },
                        # Missing rating + missing contestId/points
                        {
                            "index": "Z",
                            "name": "Alpha Unrated Legacy",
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
                        {"contestId": 4, "index": "A", "solvedCount": 750000},
                    ],
                },
            },
        )
    return httpx.Response(404)


def test_sync_handles_missing_ratings_duplicates_and_advanced_queries(tmp_path: Path) -> None:
    cf_client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=1,
        transport=httpx.MockTransport(_sample_catalog_handler),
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
        assert payload["problems_imported"] == 3
        assert payload["duplicates_skipped"] == 1
        assert payload["malformed_skipped"] == 1
        assert payload["unrated_count"] == 1

        # Default sort: most solved
        res_all = client.get("/api/problems")
        assert res_all.status_code == 200
        data_all = res_all.json()
        assert data_all["total"] == 3
        assert [p["problem_id"] for p in data_all["items"]] == ["4A", "1850E", "PS-Z-6557be6c"] or data_all["items"][0]["problem_id"] == "4A"
        assert data_all["items"][1]["tags"] == ["binary search", "math"]

        # Least solved sort
        res_least = client.get("/api/problems?sort=solved_asc")
        assert res_least.json()["items"][0]["solved_count"] == 0

        # Name sort
        res_name = client.get("/api/problems?sort=name_asc")
        assert res_name.json()["items"][0]["name"] == "Alpha Unrated Legacy"

        # Newest vs Oldest sort
        res_newest = client.get("/api/problems?sort=newest")
        assert res_newest.json()["items"][0]["problem_id"] == "1850E"
        res_oldest = client.get("/api/problems?sort=oldest")
        assert res_oldest.json()["items"][0]["problem_id"] == "4A"

        # Rating sorting & unrated exclusion
        res_rated = client.get("/api/problems?include_unrated=false&sort=rating_desc")
        assert [p["problem_id"] for p in res_rated.json()["items"]] == ["1850E", "4A"]

        # Only unrated filter
        res_unrated = client.get("/api/problems?only_unrated=true")
        assert res_unrated.json()["total"] == 1
        assert res_unrated.json()["items"][0]["rating"] is None

        # Multi-tag OR vs AND filtering
        res_or = client.get("/api/problems?tags=binary+search&tags=brute+force&tag_mode=or")
        assert res_or.json()["total"] == 2

        res_and = client.get("/api/problems?tags=binary+search&tags=math&tag_mode=and")
        assert res_and.json()["total"] == 1
        assert res_and.json()["items"][0]["problem_id"] == "1850E"

        res_and_empty = client.get("/api/problems?tags=binary+search&tags=brute+force&tag_mode=and")
        assert res_and_empty.json()["total"] == 0

        # Contest filter + contest search
        assert client.get("/api/problems?contest_id=1850").json()["total"] == 1
        assert client.get("/api/contests?search=886").json()["total"] == 1

        # Single problem endpoint + 404 check
        res_one = client.get("/api/problems/1850e")
        assert res_one.status_code == 200
        assert res_one.json()["contest"]["id"] == 1850

        res_missing = client.get("/api/problems/9999Z")
        assert res_missing.status_code == 404

        assert len(client.get("/api/tags").json()["items"]) == 4


def test_sync_failure_preserves_cached_database_and_last_sync_timestamp(tmp_path: Path) -> None:
    should_fail = False

    def handler(request: httpx.Request) -> httpx.Response:
        if should_fail:
            return httpx.Response(503, text="Service Unavailable")
        return _sample_catalog_handler(request)

    cf_client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=1,
        backoff_base_seconds=0.0,
        transport=httpx.MockTransport(handler),
    )
    app = create_app(settings=_make_settings(tmp_path), cf_client=cf_client)

    with TestClient(app) as client:
        # First sync succeeds
        first = client.post("/api/sync/problems")
        assert first.status_code == 200
        first_ts = first.json()["synced_at"]

        # Subsequent sync fails -> must return 503 AND preserve cached 3 problems + first_ts
        should_fail = True
        failed = client.post("/api/sync/problems")
        assert failed.status_code == 503
        assert "error" in failed.json()["detail"]

        cached = client.get("/api/problems")
        assert cached.status_code == 200
        assert cached.json()["total"] == 3

        health = client.get("/api/health").json()
        assert health["sync_status"] == "failed"
        assert health["last_synced_at"] == first_ts
        assert health["last_sync_error"] is not None
