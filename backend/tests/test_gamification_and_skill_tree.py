from datetime import datetime, timedelta, timezone
import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.db import db_session, init_db
from app.main import create_app
from app.services.auth_service import _hash_token


def _settings(tmp_path: Path) -> Settings:
    return Settings(
        db_path=tmp_path / "gamification_test.db",
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=1,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173",),
        cf_client_id="fc_test_client",
        cf_client_secret="fc_test_secret_32bytes_minimum_hmac_key_01234567",
        cf_redirect_uri="http://127.0.0.1:5173/api/auth/codeforces/callback",
        cf_oidc_issuer="https://codeforces.com",
        cf_oidc_discovery_url="https://codeforces.com/.well-known/openid-configuration",
        frontend_origin="http://127.0.0.1:5173",
        session_cookie_name="fc_session",
        session_ttl_seconds=3600,
        cookie_secure=False,
    )


def _create_test_session(db_path: Path, *, owner_id: str, raw_token: str, csrf_token: str) -> None:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=2)
    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO auth_sessions (
                session_id_hash, owner_id, csrf_token, created_at, expires_at, last_seen_at, revoked
            ) VALUES (?, ?, ?, ?, ?, ?, 0)
            """,
            (
                _hash_token(raw_token),
                owner_id,
                csrf_token,
                now.isoformat(),
                expires.isoformat(),
                now.isoformat(),
            ),
        )


def _seed_db(db_path: Path) -> None:
    init_db(db_path)
    now = datetime.now(timezone.utc).isoformat()
    now_epoch = int(datetime.now(timezone.utc).timestamp())
    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO contests (id, name, type, phase, frozen, duration_seconds, start_time_seconds, updated_at)
            VALUES (4, 'Codeforces Beta Round 4', 'CF', 'FINISHED', 0, 7200, 1700000000, ?)
            """,
            (now,),
        )
        problems = [
            ("4A", 4, "A", "Watermelon", "PROGRAMMING", None, 800, 750000, ["brute force", "math"], now),
            ("1850E", 1850, "E", "Cardboard for Pictures", "PROGRAMMING", None, 1100, 40000, ["binary search", "math"], now),
            ("1352C", 1352, "C", "K-th Not Divisible by n", "PROGRAMMING", None, 1200, 52000, ["binary search", "math"], now),
        ]
        for pid, cid, idx, name, ptype, pts, rating, solved_cnt, tags, ts in problems:
            conn.execute(
                """
                INSERT INTO problems (problem_id, contest_id, problem_index, name, problem_type, points, rating, solved_count, tags_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (pid, cid, idx, name, ptype, pts, rating, solved_cnt, json.dumps(tags), ts),
            )
            for t in tags:
                conn.execute("INSERT INTO problem_tags (problem_id, tag) VALUES (?, ?)", (pid, t))

        # Two users: AliceCF (verified) and BobCF (different owner)
        conn.execute(
            """
            INSERT INTO users (handle, handle_lower, rating, max_rating, rank, max_rank, last_synced_at)
            VALUES ('AliceCF', 'alicecf', 1240, 1240, 'pupil', 'pupil', ?)
            """,
            (now,),
        )
        conn.execute(
            """
            INSERT INTO users (handle, handle_lower, rating, max_rating, rank, max_rank, last_synced_at)
            VALUES ('BobCF', 'bobcf', 900, 950, 'newbie', 'newbie', ?)
            """,
            (now,),
        )
        # Multiple OK submissions to the same problem 4A should NOT duplicate XP
        subs = [
            (9001, "AliceCF", 4, "A", "4A", "Watermelon", 800, ["brute force", "math"], "GNU C++20", "OK", 15, 0, now_epoch - 120),
            (9002, "AliceCF", 4, "A", "4A", "Watermelon", 800, ["brute force", "math"], "GNU C++20", "OK", 15, 0, now_epoch - 60),
            (9003, "AliceCF", 1850, "E", "1850E", "Cardboard for Pictures", 1100, ["binary search", "math"], "GNU C++20", "WRONG_ANSWER", 15, 0, now_epoch - 30),
        ]
        for sid, handle, cid, idx, pid, pname, prating, tags, lang, verdict, ms, mem, ts_sec in subs:
            conn.execute(
                """
                INSERT INTO user_submissions (
                    submission_id, handle, contest_id, problem_index, problem_id,
                    problem_name, problem_rating, tags_json, programming_language, verdict,
                    time_consumed_millis, memory_consumed_bytes, creation_time_seconds
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (sid, handle, cid, idx, pid, pname, prating, json.dumps(tags), lang, verdict, ms, mem, ts_sec),
            )

        # Authenticated OIDC accounts & note/intent for Alice only
        conn.execute(
            """
            INSERT INTO accounts (owner_id, cf_sub, cf_handle, cf_handle_lower, is_oidc_verified, migration_dismissed, last_login_at, created_at)
            VALUES ('acct_alice', 'sub_alice', 'AliceCF', 'alicecf', 1, 0, ?, ?)
            """,
            (now, now),
        )
        conn.execute(
            """
            INSERT INTO accounts (owner_id, cf_sub, cf_handle, cf_handle_lower, is_oidc_verified, migration_dismissed, last_login_at, created_at)
            VALUES ('acct_bob', 'sub_bob', 'BobCF', 'bobcf', 1, 0, ?, ?)
            """,
            (now, now),
        )
        conn.execute(
            """
            INSERT INTO submission_intents (
                id, owner_id, cf_handle, problem_id, contest_id, problem_index,
                language_id, handoff_source_code, source_sha256, submit_url, target_mode,
                official_submission_id, verdict, status, created_at, updated_at
            ) VALUES ('intent_alice_ok', 'acct_alice', 'AliceCF', '4A', 4, 'A', 'cpp20', 'int main(){}', 'abc', 'https://codeforces.com/problemset/submit', 'problemset', 9001, 'OK', 'terminal', ?, ?)
            """,
            (now, now),
        )
        conn.execute(
            """
            INSERT INTO problem_notes (owner_id, problem_id, content_markdown, created_at, updated_at)
            VALUES ('acct_alice', '4A', 'Check even > 2', ?, ?)
            """,
            (now, now),
        )


def test_gamification_deduplicates_xp_and_isolates_accounts(tmp_path: Path) -> None:
    cfg = _settings(tmp_path)
    _seed_db(cfg.db_path)
    app = create_app(cfg)
    client = TestClient(app)

    alice_sid = "session_alice_raw_token"
    alice_csrf = "csrf_alice_token"
    bob_sid = "session_bob_raw_token"
    _create_test_session(cfg.db_path, owner_id="acct_alice", raw_token=alice_sid, csrf_token=alice_csrf)
    _create_test_session(cfg.db_path, owner_id="acct_bob", raw_token=bob_sid, csrf_token="csrf_bob_token")

    # First fetch as Alice awards verified solve (4A once), first official AC, and note XP
    res_alice_1 = client.get("/api/gamification", cookies={cfg.session_cookie_name: alice_sid})
    assert res_alice_1.status_code == 200
    data_1 = res_alice_1.json()
    assert data_1["is_verified_account"] is True
    assert data_1["xp_total"] > 0
    assert data_1["goals"]["daily_completed"] == 1
    assert any(a["id"] == "official_first_ac" and a["unlocked"] for a in data_1["achievements"])
    assert "never imply complete mastery" in data_1["disclaimer"]

    # Repeated polling must NEVER award duplicate XP
    res_alice_2 = client.get("/api/gamification", cookies={cfg.session_cookie_name: alice_sid})
    assert res_alice_2.status_code == 200
    data_2 = res_alice_2.json()
    assert data_2["xp_total"] == data_1["xp_total"]
    assert data_2["newly_awarded"] == []

    # Update Alice's goals (requires CSRF token for authenticated session)
    res_goal = client.put(
        "/api/gamification/goals",
        json={"daily_goal": 3, "weekly_goal": 15},
        cookies={cfg.session_cookie_name: alice_sid},
        headers={"X-CSRF-Token": alice_csrf},
    )
    assert res_goal.status_code == 200
    assert res_goal.json()["daily_goal"] == 3
    assert res_goal.json()["weekly_goal"] == 15

    # Bob has zero submissions, zero notes, default goals — zero leakage from Alice
    res_bob = client.get("/api/gamification", cookies={cfg.session_cookie_name: bob_sid})
    assert res_bob.status_code == 200
    bob_data = res_bob.json()
    assert bob_data["xp_total"] == 0
    assert bob_data["goals"]["daily_goal"] == 2
    assert bob_data["goals"]["weekly_goal"] == 10


def test_skill_tree_returns_14_connected_topics_without_mastery_claims(tmp_path: Path) -> None:
    cfg = _settings(tmp_path)
    _seed_db(cfg.db_path)
    app = create_app(cfg)
    client = TestClient(app)

    res = client.get("/api/skill-tree", params={"handle": "AliceCF"})
    assert res.status_code == 200
    payload = res.json()
    nodes = payload["nodes"]
    assert len(nodes) == 14

    ids = {n["id"] for n in nodes}
    expected = {
        "implementation",
        "math",
        "prefix-sums",
        "two-pointers",
        "number-theory",
        "binary-search",
        "greedy",
        "constructive",
        "graphs",
        "trees",
        "data-structures",
        "dp",
        "game-theory",
        "invariants",
    }
    assert ids == expected
    for node in nodes:
        for pre in node["prerequisites"]:
            assert pre in ids
        assert "mastered" not in node["stage_label"].lower()
    assert "never claim complete topic mastery" in payload["disclaimer"].lower()
