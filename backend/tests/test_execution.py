import base64
import json
from pathlib import Path

from fastapi.testclient import TestClient
import httpx

from app.config import Settings
from app.db import db_session, init_db
from app.main import create_app
from app.services.execution_providers import Judge0Provider, WandboxProvider
from app.services.execution_service import compare_outputs


def _b64(text: str) -> str:
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


def _make_exec_app(
    tmp_path: Path,
    *,
    judge0_handler,
    wandbox_handler,
    judge0_enabled: bool = True,
    wandbox_enabled: bool = True,
    history_limit: int = 10,
) -> tuple[TestClient, Path]:
    db_path = tmp_path / "exec.db"
    init_db(db_path)

    settings = Settings(
        db_path=db_path,
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=1,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173",),
        judge0_enabled=judge0_enabled,
        wandbox_enabled=wandbox_enabled,
        exec_history_limit=history_limit,
    )
    providers = [
        Judge0Provider(
            enabled=judge0_enabled,
            transport=httpx.MockTransport(judge0_handler),
        ),
        WandboxProvider(
            enabled=wandbox_enabled,
            transport=httpx.MockTransport(wandbox_handler),
        ),
    ]
    app = create_app(settings=settings, execution_providers=providers)
    return TestClient(app), db_path


def test_output_comparison_policy_exact_vs_normalized_and_custom_no_expected() -> None:
    assert compare_outputs("42 \n\n", "42\n", "normalized") == ("passed", True)
    assert compare_outputs("42 \n", "42\n", "exact") == ("wrong_output", True)
    assert compare_outputs("42\n", "42\n", "exact") == ("passed", False)
    assert compare_outputs(None, "42\n", "normalized") == ("completed", False)
    assert compare_outputs("", "42\n", "exact") == ("completed", False)


def test_judge0_languages_user_errors_and_never_falls_back_on_non_infra_failures(
    tmp_path: Path,
) -> None:
    judge0_calls: list[dict] = []
    wandbox_calls: list[dict] = []

    def judge0_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/languages":
            return httpx.Response(
                200,
                json=[
                    {"id": 105, "name": "C++ (GCC 14.1.0)"},
                    {"id": 109, "name": "Python (3.13.2)"},
                    {"id": 91, "name": "Java (JDK 17.0.6)"},
                ],
            )
        body = json.loads(request.content.decode())
        judge0_calls.append(body)
        src = base64.b64decode(body["source_code"]).decode()

        if "COMPILE_ERR" in src:
            return httpx.Response(
                200,
                json={
                    "status": {"id": 6, "description": "Compilation Error"},
                    "compile_output": _b64("main.cpp:2: error: syntax"),
                },
            )
        if "INF_LOOP" in src:
            return httpx.Response(
                200,
                json={"status": {"id": 5, "description": "Time Limit Exceeded"}, "time": "5.001", "memory": 4096},
            )
        if "DIV_ZERO" in src:
            return httpx.Response(
                200,
                json={"status": {"id": 11, "description": "Runtime Error (SIGFPE)"}, "stderr": _b64("ZeroDivisionError")},
            )
        stdin_text = base64.b64decode(body["stdin"]).decode().strip()
        return httpx.Response(
            200,
            json={
                "status": {"id": 3, "description": "Accepted"},
                "stdout": _b64(f"{stdin_text}!\n"),
                "time": "0.012",
                "memory": 3200,
            },
        )

    def wandbox_handler(request: httpx.Request) -> httpx.Response:
        wandbox_calls.append(json.loads(request.content.decode()))
        return httpx.Response(200, json={"status": "0", "program_output": "fallback"})

    client, db_path = _make_exec_app(tmp_path, judge0_handler=judge0_handler, wandbox_handler=wandbox_handler)

    # Verify verified runtimes endpoint
    rt = client.get("/api/execute/runtimes")
    assert rt.status_code == 200
    langs = {x["key"]: x["version_label"] for x in rt.json()["languages"]}
    assert langs["cpp17"] == "C++17 (GCC 14.1.0)"
    assert langs["cpp20"] == "C++20 (GCC 14.1.0)"
    assert langs["python3"] == "Python (3.13.2)"
    assert langs["java"] == "Java (JDK 17.0.6)"

    # C++17 multiple cases
    res = client.post(
        "/api/execute",
        json={
            "problem_id": "4A",
            "language": "cpp17",
            "source_code": "int main() { return 0; }",
            "cases": [
                {"label": "Case 1", "input": "YES", "expected_output": "YES!\n", "is_custom": False},
                {"label": "Case 2", "input": "NO", "expected_output": "NO!\n", "is_custom": False},
            ],
            "comparison_mode": "normalized",
        },
    )
    assert res.status_code == 200
    payload = res.json()
    assert payload["provider"] == "judge0"
    assert payload["overall_status"] == "passed"
    assert payload["passed_count"] == 2
    assert payload["is_official_judge"] is False
    assert judge0_calls[0]["compiler_options"] == "-std=c++17 -O2"
    assert judge0_calls[0]["enable_network"] is False

    # Compile error must stop after Case 1 cleanly AND NEVER invoke Wandbox fallback
    ce = client.post(
        "/api/execute",
        json={
            "problem_id": "4A",
            "language": "cpp20",
            "source_code": "COMPILE_ERR",
            "cases": [
                {"label": "Case 1", "input": "1", "expected_output": "1", "is_custom": False},
                {"label": "Case 2", "input": "2", "expected_output": "2", "is_custom": False},
            ],
        },
    )
    assert ce.status_code == 200 and ce.json()["overall_status"] == "compile_error"
    assert "main.cpp:2: error: syntax" in ce.json()["cases"][0]["compile_output"]
    assert len(judge0_calls) == 3  # only +1 call for compile_error, skipped Case 2

    # TLE & Runtime Error also never trigger fallback
    tle = client.post(
        "/api/execute",
        json={
            "problem_id": "4A",
            "language": "python3",
            "source_code": "INF_LOOP",
            "cases": [{"label": "Case 1", "input": "", "expected_output": "1", "is_custom": False}],
        },
    )
    assert tle.json()["overall_status"] == "time_limit"

    re_resp = client.post(
        "/api/execute",
        json={
            "problem_id": "4A",
            "language": "python3",
            "source_code": "DIV_ZERO",
            "cases": [{"label": "Case 1", "input": "", "expected_output": None, "is_custom": True}],
        },
    )
    assert re_resp.json()["overall_status"] == "runtime_error"
    assert len(wandbox_calls) == 0

    # Confirm user_submissions untouched
    with db_session(db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM user_submissions").fetchone()[0] == 0


def test_fallback_on_429_and_no_duplicate_on_read_timeout(tmp_path: Path) -> None:
    wandbox_payloads: list[dict] = []
    mode = "429"

    def judge0_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/languages":
            return httpx.Response(503, text="down")
        if mode == "429":
            return httpx.Response(429, text="rate limited")
        raise httpx.ReadTimeout("slow execution", request=request)

    def wandbox_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode())
        wandbox_payloads.append(body)
        return httpx.Response(
            200,
            json={"status": "0", "program_output": "42\n", "compiler_error": "", "program_error": ""},
        )

    client, _ = _make_exec_app(tmp_path, judge0_handler=judge0_handler, wandbox_handler=wandbox_handler)

    # 1. Judge0 429 -> clean fallback to Wandbox with Java `public class Main` adaptation
    resp = client.post(
        "/api/execute",
        json={
            "problem_id": "1850E",
            "language": "java21",
            "source_code": "public class Main { public static void main(String[] a) { System.out.println(42); } }",
            "cases": [{"label": "Custom", "input": "", "expected_output": None, "is_custom": True}],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["provider"] == "wandbox"
    assert body["fallback_used"] is True
    assert body["overall_status"] == "completed"  # no expected output -> completed, never passed
    assert body["cases"][0]["time_ms"] is None
    assert body["cases"][0]["memory_kb"] is None
    assert "public class Main" not in wandbox_payloads[0]["code"]
    assert "class Main" in wandbox_payloads[0]["code"]

    # 2. Judge0 ReadTimeout (already transmitted) -> must NOT duplicate run on Wandbox
    mode = "read_timeout"
    before_wb_count = len(wandbox_payloads)
    timeout_resp = client.post(
        "/api/execute",
        json={
            "problem_id": "1850E",
            "language": "python3",
            "source_code": "print(42)",
            "cases": [{"label": "Case 1", "input": "", "expected_output": "42\n", "is_custom": False}],
        },
    )
    assert timeout_resp.status_code == 504
    assert len(wandbox_payloads) == before_wb_count


def test_security_validation_history_retention_and_deletion(tmp_path: Path) -> None:
    def ok_j0(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/languages":
            return httpx.Response(200, json=[])
        return httpx.Response(
            200,
            json={"status": {"id": 3, "description": "Accepted"}, "stdout": _b64("ok\n"), "time": "0.01", "memory": 2000},
        )

    client, _ = _make_exec_app(
        tmp_path,
        judge0_handler=ok_j0,
        wandbox_handler=lambda _r: httpx.Response(200, json={"status": "0"}),
        history_limit=10,
    )

    # Unauthorized origin blocked
    bad_origin = client.post(
        "/api/execute",
        headers={"Origin": "https://untrusted.example"},
        json={
            "problem_id": "4A",
            "language": "python3",
            "source_code": "print('ok')",
            "cases": [{"label": "Case 1", "input": "", "expected_output": "ok\n"}],
        },
    )
    assert bad_origin.status_code == 403

    # Oversized input blocked (413)
    huge_io = client.post(
        "/api/execute",
        json={
            "problem_id": "4A",
            "language": "python3",
            "source_code": "print('ok')",
            "cases": [{"label": "Case 1", "input": "a" * 70000, "expected_output": "ok"}],
        },
    )
    assert huge_io.status_code == 413

    # History retention pruning & delete
    run_ids: list[str] = []
    for idx in range(12):
        r = client.post(
            "/api/execute",
            json={
                "problem_id": "4A",
                "language": "python3",
                "source_code": f"print({idx})",
                "cases": [{"label": "Case 1", "input": "", "expected_output": "ok\n"}],
            },
        )
        assert r.status_code == 200
        run_ids.append(r.json()["run_id"])

    hist = client.get("/api/execute/history/4A").json()
    assert len(hist["items"]) == 10  # retained cap respected

    del_one = client.delete(f"/api/execute/history/4A/{run_ids[-1]}")
    assert del_one.status_code == 200
    assert len(client.get("/api/execute/history/4A").json()["items"]) == 9

    cleared = client.delete("/api/execute/history/4A")
    assert cleared.status_code == 200
    assert len(client.get("/api/execute/history/4A").json()["items"]) == 0
