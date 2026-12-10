from datetime import datetime, timezone
from pathlib import Path
from fastapi.testclient import TestClient
import httpx

from app.config import Settings
from app.main import create_app
from app.services.cf_client import CodeforcesClient


def _make_settings(tmp_path: Path) -> Settings:
    return Settings(
        db_path=tmp_path / "test_users.db",
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=2,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173",),
    )


def test_user_sync_analytics_incremental_and_problem_status_filters(tmp_path: Path) -> None:
    now_ts = int(datetime.now(timezone.utc).timestamp())
    yesterday_ts = now_ts - 86400
    status_calls: list[tuple[str | None, str | None]] = []
    incremental_round = False

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path.endswith("/contest.list"):
            return httpx.Response(
                200,
                json={"status": "OK", "result": [{"id": 1850, "name": "Round 886", "phase": "FINISHED"}]},
            )
        if path.endswith("/problemset.problems"):
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "result": {
                        "problems": [
                            {"contestId": 1850, "index": "E", "name": "Cardboard", "rating": 1100, "tags": ["binary search", "math"]},
                            {"contestId": 4, "index": "A", "name": "Watermelon", "rating": 800, "tags": ["math"]},
                            {"contestId": 1915, "index": "F", "name": "Greetings", "rating": 1500, "tags": ["sortings"]},
                        ],
                        "problemStatistics": [
                            {"contestId": 1850, "index": "E", "solvedCount": 100},
                            {"contestId": 4, "index": "A", "solvedCount": 200},
                            {"contestId": 1915, "index": "F", "solvedCount": 50},
                        ],
                    },
                },
            )
        if path.endswith("/user.info"):
            handles = request.url.params.get("handles", "")
            if handles.lower() == "missing_user":
                return httpx.Response(
                    400,
                    json={"status": "FAILED", "comment": "handles: User with handle missing_user not found"},
                )
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "result": [
                        {
                            "handle": "Test_Coder",
                            "rating": 1350,
                            "maxRating": 1410,
                            "rank": "pupil",
                            "maxRank": "specialist",
                            "avatar": "https://userpic.codeforces.org/no-avatar.jpg",
                            "contribution": 5,
                            "registrationTimeSeconds": 1600000000,
                        }
                    ],
                },
            )
        if path.endswith("/user.rating"):
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "result": [
                        {
                            "contestId": 1850,
                            "contestName": "Round 886",
                            "rank": 420,
                            "oldRating": 1200,
                            "newRating": 1350,
                            "ratingUpdateTimeSeconds": yesterday_ts,
                        }
                    ],
                },
            )
        if path.endswith("/user.status"):
            status_calls.append(
                (request.url.params.get("from"), request.url.params.get("count"))
            )
            subs = [
                # Duplicate OK on 1850E should count as 1 solved problem, 2 attempts
                {
                    "id": 103,
                    "contestId": 1850,
                    "creationTimeSeconds": now_ts,
                    "problem": {"contestId": 1850, "index": "E", "name": "Cardboard", "rating": 1100, "tags": ["binary search", "math"]},
                    "programmingLanguage": "GNU C++20",
                    "verdict": "OK",
                    "testset": "TESTS",
                    "passedTestCount": 18,
                    "timeConsumedMillis": 46,
                    "memoryConsumedBytes": 1024000,
                },
                {
                    "id": 102,
                    "contestId": 1850,
                    "creationTimeSeconds": now_ts - 60,
                    "problem": {"contestId": 1850, "index": "E", "name": "Cardboard", "rating": 1100, "tags": ["binary search", "math"]},
                    "programmingLanguage": "GNU C++20",
                    "verdict": "OK",
                    "testset": "TESTS",
                    "passedTestCount": 18,
                    "timeConsumedMillis": 62,
                    "memoryConsumedBytes": 1024000,
                },
                # Attempted (WA) on 4A
                {
                    "id": 101,
                    "contestId": 4,
                    "creationTimeSeconds": yesterday_ts,
                    "problem": {"contestId": 4, "index": "A", "name": "Watermelon", "rating": 800, "tags": ["math"]},
                    "programmingLanguage": "Python 3",
                    "verdict": "WRONG_ANSWER",
                    "testset": "TESTS",
                    "passedTestCount": 2,
                    "timeConsumedMillis": 30,
                    "memoryConsumedBytes": 512000,
                },
            ]
            if incremental_round:
                subs = [
                    {
                        "id": 104,
                        "contestId": 4,
                        "creationTimeSeconds": now_ts,
                        "problem": {"contestId": 4, "index": "A", "name": "Watermelon", "rating": 800, "tags": ["math"]},
                        "programmingLanguage": "GNU C++20",
                        "verdict": "OK",
                        "testset": "TESTS",
                        "passedTestCount": 10,
                        "timeConsumedMillis": 15,
                        "memoryConsumedBytes": 256000,
                    },
                    *subs,
                ]
            return httpx.Response(200, json={"status": "OK", "result": subs})
        return httpx.Response(404)

    cf_client = CodeforcesClient(
        min_interval_seconds=0.0,
        max_retries=1,
        transport=httpx.MockTransport(handler),
    )
    app = create_app(settings=_make_settings(tmp_path), cf_client=cf_client)

    with TestClient(app) as client:
        assert client.post("/api/sync/problems").status_code == 200

        # Non-existent handle -> 404
        res_404 = client.post("/api/users/missing_user/sync")
        assert res_404.status_code == 404

        # Full initial sync
        res = client.post("/api/users/test_coder/sync")
        assert res.status_code == 200
        body = res.json()
        assert body["sync"]["handle"] == "Test_Coder"
        assert body["sync"]["sync_mode"] == "full"
        assert body["sync"]["submissions_fetched"] == 3

        dash = body["dashboard"]
        assert dash["profile"]["is_verified"] is False
        assert dash["profile"]["auth_mode"] == "public_lookup"
        assert dash["summary"]["total_solved"] == 1
        assert dash["summary"]["total_attempted"] == 1
        assert dash["summary"]["total_submissions"] == 3
        assert dash["summary"]["acceptance_rate"] == 66.7
        assert dash["summary"]["current_streak_days"] == 2
        assert dash["summary"]["longest_streak_days"] == 2
        assert len(dash["heatmap"]) == 365
        assert dash["recent_submissions"][0]["source_code"] is None

        # Personal status filters on Problem Bank
        solved = client.get("/api/problems?handle=Test_Coder&user_status=solved").json()
        assert [p["problem_id"] for p in solved["items"]] == ["1850E"]
        assert solved["items"][0]["user_attempts"] == 2

        attempted = client.get("/api/problems?handle=Test_Coder&user_status=attempted").json()
        assert [p["problem_id"] for p in attempted["items"]] == ["4A"]
        assert attempted["items"][0]["user_attempts"] == 1

        unsolved = client.get("/api/problems?handle=Test_Coder&user_status=unsolved").json()
        assert [p["problem_id"] for p in unsolved["items"]] == ["1915F"]
        assert unsolved["items"][0]["user_attempts"] == 0

        # Workspace submissions filter
        ws_subs = client.get("/api/users/Test_Coder/submissions?problem_id=1850E").json()
        assert ws_subs["total"] == 2
        assert ws_subs["items"][0]["source_code"] is None

        # Incremental sync picks up submission #104 using incremental mode
        incremental_round = True
        inc_res = client.post("/api/users/Test_Coder/sync?incremental=true")
        assert inc_res.status_code == 200
        assert inc_res.json()["sync"]["sync_mode"] == "incremental"
        assert inc_res.json()["dashboard"]["summary"]["total_solved"] == 2
        assert inc_res.json()["dashboard"]["summary"]["total_attempted"] == 0


def test_gym_and_non_catalog_problems_counted_and_openable_in_workspace(tmp_path: Path) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path.endswith("/contest.list"):
            return httpx.Response(200, json={"status": "OK", "result": []})
        if path.endswith("/problemset.problems"):
            return httpx.Response(
                200,
                json={"status": "OK", "result": {"problems": [], "problemStatistics": []}},
            )
        if path.endswith("/user.info"):
            return httpx.Response(200, json={"status": "OK", "result": [{"handle": "Gym_User"}]})
        if path.endswith("/user.rating"):
            return httpx.Response(200, json={"status": "OK", "result": []})
        if path.endswith("/user.status"):
            return httpx.Response(
                200,
                json={
                    "status": "OK",
                    "result": [
                        {
                            "id": 501,
                            "contestId": 102961,
                            "creationTimeSeconds": 1760000000,
                            "problem": {
                                "contestId": 102961,
                                "index": "U",
                                "name": "Factory Machines",
                                "tags": [],
                            },
                            "programmingLanguage": "GNU C++20",
                            "verdict": "OK",
                            "passedTestCount": 12,
                            "timeConsumedMillis": 78,
                            "memoryConsumedBytes": 1024000,
                        },
                        {
                            "id": 502,
                            "creationTimeSeconds": 1760000100,
                            "problem": {
                                "problemsetName": "acmsguru",
                                "index": "100",
                                "name": "A+B",
                                "tags": ["*special"],
                            },
                            "programmingLanguage": "Python 3",
                            "verdict": "OK",
                            "passedTestCount": 1,
                            "timeConsumedMillis": 15,
                            "memoryConsumedBytes": 256000,
                        },
                    ],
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
        sync = client.post("/api/users/Gym_User/sync")
        assert sync.status_code == 200
        assert sync.json()["dashboard"]["summary"]["total_solved"] == 2

        # Gym problem not in catalog is still retrievable for Workspace
        gym_prob = client.get("/api/problems/102961U?handle=Gym_User")
        assert gym_prob.status_code == 200
        assert gym_prob.json()["name"] == "Factory Machines"
        assert gym_prob.json()["user_status"] == "solved"
        assert gym_prob.json()["user_attempts"] == 1
        assert gym_prob.json()["contest"]["type"] == "GYM"

        # acmsguru problem without contestId uses stable problemsetName ID
        guru_prob = client.get("/api/problems/acmsguru-100?handle=Gym_User")
        assert guru_prob.status_code == 200
        assert guru_prob.json()["name"] == "A+B"
        assert guru_prob.json()["user_status"] == "solved"
