from datetime import date, timedelta
import json
from pathlib import Path
import sqlite3

from fastapi.testclient import TestClient

from app.config import Settings
from app.data.curated_plans import CURATED_STUDY_PLANS
from app.db import db_session, init_db
from app.main import create_app


def _make_client(tmp_path: Path) -> tuple[TestClient, Path]:
    db_path = tmp_path / "learning.db"
    init_db(db_path)
    now = "2026-12-10T10:00:00+00:00"
    with db_session(db_path) as conn:
        conn.executemany(
            """
            INSERT INTO contests (id, name, type, phase, frozen, duration_seconds, start_time_seconds, updated_at)
            VALUES (?, ?, 'CF', 'FINISHED', 0, 7200, 1700000000, ?)
            """,
            [
                (4, "Codeforces Beta Round 4", now),
                (1850, "Codeforces Round 886 (Div. 4)", now),
                (1915, "Codeforces Round 918 (Div. 4)", now),
                (1352, "Codeforces Round 640 (Div. 4)", now),
            ],
        )
        problems = [
            ("4A", 4, "A", "Watermelon", "PROGRAMMING", None, 800, 750000, ["brute force", "math"], now),
            ("1850E", 1850, "E", "Cardboard for Pictures", "PROGRAMMING", None, 1100, 40000, ["binary search", "math"], now),
            ("1915F", 1915, "F", "Greetings", "PROGRAMMING", None, 1500, 24000, ["data structures", "sortings"], now),
            ("1352C", 1352, "C", "K-th Not Divisible by n", "PROGRAMMING", None, 1200, 52000, ["binary search", "math"], now),
            ("1850F", 1850, "F", "We Were Both Children", "PROGRAMMING", None, 1300, 26000, ["binary search", "number theory"], now),
            ("1915E", 1915, "E", "Romantic Glasses", "PROGRAMMING", None, 1300, 39000, ["data structures", "greedy", "math"], now),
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

        # Seed two synced public users: Agastya_Agarwal and another handle
        conn.execute(
            """
            INSERT INTO users (handle, handle_lower, rating, max_rating, rank, max_rank, is_verified, last_synced_at, sync_status)
            VALUES ('Agastya_Agarwal', 'agastya_agarwal', 1016, 1032, 'newbie', 'newbie', 0, ?, 'ok')
            """,
            (now,),
        )
        conn.execute(
            """
            INSERT INTO users (handle, handle_lower, rating, max_rating, rank, max_rank, is_verified, last_synced_at, sync_status)
            VALUES ('other_user', 'other_user', 1600, 1650, 'expert', 'expert', 0, ?, 'ok')
            """,
            (now,),
        )
        # Agastya solved 4A and 1850E, attempted 1915F (not solved)
        conn.executemany(
            """
            INSERT INTO user_submissions (
                handle, submission_id, problem_id, contest_id, problem_index, problem_name,
                problem_rating, tags_json, programming_language, verdict, testset,
                passed_test_count, time_consumed_millis, memory_consumed_bytes, creation_time_seconds
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'GNU C++20', ?, 'TESTS', 5, 31, 1048576, ?)
            """,
            [
                ("Agastya_Agarwal", 101, "4A", 4, "A", "Watermelon", 800, '["brute force", "math"]', "OK", 1765300000),
                ("Agastya_Agarwal", 102, "1850E", 1850, "E", "Cardboard for Pictures", 1100, '["binary search", "math"]', "OK", 1765350000),
                ("Agastya_Agarwal", 103, "1915F", 1915, "F", "Greetings", 1500, '["data structures", "sortings"]', "TIME_LIMIT_EXCEEDED", 1765360000),
                ("other_user", 201, "1352C", 1352, "C", "K-th Not Divisible by n", 1200, '["binary search", "math"]', "OK", 1765365000),
            ],
        )

    settings = Settings(
        db_path=db_path,
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=1,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173",),
    )
    app = create_app(settings=settings)
    return TestClient(app), db_path


def test_notes_crud_and_private_handle_isolation(tmp_path: Path) -> None:
    client, _ = _make_client(tmp_path)

    empty = client.get("/api/notes/1850E")
    assert empty.status_code == 200
    assert empty.json()["exists"] is False

    saved = client.put(
        "/api/notes/1850E",
        json={
            "approach": "Binary search on border width $w$.",
            "mistakes": "Watch for 64-bit overflow in $\\sum (s_i + 2w)^2$.",
            "time_complexity": "O(n log M)",
            "space_complexity": "O(n)",
            "code_snippet": "using i128 = __int128_t;",
            "content_markdown": "## Notes\nBreak early once sum exceeds $c$.",
        },
    )
    assert saved.status_code == 200
    body = saved.json()
    assert body["exists"] is True
    assert body["owner_scope"] == "local_private"
    assert body["time_complexity"] == "O(n log M)"
    assert body["updated_at"] is not None

    # Public dashboard for another handle must never expose private notes
    other_dash = client.get("/api/users/other_user/dashboard")
    assert other_dash.status_code == 200
    assert "content_markdown" not in json.dumps(other_dash.json())
    assert "i128" not in json.dumps(other_dash.json())

    summaries = client.get("/api/notes").json()
    assert summaries["items"][0]["problem_id"] == "1850E"

    deleted = client.delete("/api/notes/1850E")
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
    assert client.get("/api/notes/1850E").json()["exists"] is False


def test_bookmarks_crud_filters_and_migration(tmp_path: Path) -> None:
    client, _ = _make_client(tmp_path)

    mig = client.post("/api/bookmarks/migrate", json={"problem_ids": ["4A", "1850E", "4A"]})
    assert mig.status_code == 200
    assert mig.json()["imported_count"] == 2

    upd = client.put(
        "/api/bookmarks/1850E",
        json={"category": "Must Revise", "labels": ["binary-search", "overflow-trap"]},
    )
    assert upd.status_code == 200
    assert upd.json()["category"] == "Must Revise"
    assert upd.json()["labels"] == ["binary-search", "overflow-trap"]

    filtered = client.get(
        "/api/bookmarks",
        params={"category": "Must Revise", "label": "overflow-trap", "handle": "Agastya_Agarwal"},
    )
    assert filtered.status_code == 200
    items = filtered.json()["items"]
    assert len(items) == 1
    assert items[0]["problem_id"] == "1850E"
    assert items[0]["user_status"] == "solved"

    rem = client.delete("/api/bookmarks/4A")
    assert rem.status_code == 200
    assert rem.json()["deleted"] is True
    assert client.get("/api/bookmarks").json()["all_count"] == 1


def test_custom_lists_crud_reordering_and_progress(tmp_path: Path) -> None:
    client, _ = _make_client(tmp_path)

    created = client.post(
        "/api/lists",
        json={"title": "Binary Search Drills", "description": "Core problems"},
    )
    assert created.status_code == 200
    list_id = created.json()["id"]

    client.post(f"/api/lists/{list_id}/items", json={"problem_id": "4A"})
    client.post(f"/api/lists/{list_id}/items", json={"problem_id": "1915F"})
    added = client.post(
        f"/api/lists/{list_id}/items?handle=Agastya_Agarwal",
        json={"problem_id": "1352C"},
    ).json()

    assert added["problem_ids"] == ["4A", "1915F", "1352C"]
    assert added["solved_count"] == 1
    assert added["attempted_count"] == 1
    assert added["completion_pct"] == 33.3
    assert added["continue_problem_id"] == "1915F"

    reordered = client.put(
        f"/api/lists/{list_id}/reorder",
        json={"problem_ids": ["1352C", "1915F", "4A"]},
    )
    assert reordered.status_code == 200
    assert reordered.json()["problem_ids"] == ["1352C", "1915F", "4A"]

    renamed = client.patch(f"/api/lists/{list_id}", json={"title": "BS + DS Sheet"})
    assert renamed.status_code == 200
    assert renamed.json()["title"] == "BS + DS Sheet"

    removed = client.delete(f"/api/lists/{list_id}/items/1915F")
    assert removed.status_code == 200
    assert removed.json()["problem_ids"] == ["1352C", "4A"]

    assert client.delete(f"/api/lists/{list_id}").status_code == 200
    assert client.get(f"/api/lists/{list_id}").status_code == 404


def test_curated_study_plans_cover_all_16_tracks_and_match_real_catalog() -> None:
    expected_ids = {
        "beginner-cp",
        "implementation",
        "math-number-theory",
        "binary-search",
        "greedy-algorithms",
        "two-pointers",
        "prefix-sums",
        "dynamic-programming",
        "graphs-and-trees",
        "data-structures",
        "game-theory",
        "constructive-algorithms",
        "invariants-monovariants",
        "road-to-1200",
        "road-to-1400",
        "road-to-1600",
    }
    assert {p.id for p in CURATED_STUDY_PLANS} == expected_ids

    for plan in CURATED_STUDY_PLANS:
        assert "does not guarantee mastery" in plan.disclaimer
        assert len(plan.problems) >= 7
        assert all(p.stage and p.rationale for p in plan.problems)

    live_db = Path(__file__).resolve().parents[1] / "forcecode.db"
    if live_db.exists():
        conn = sqlite3.connect(live_db)
        conn.row_factory = sqlite3.Row
        try:
            for plan in CURATED_STUDY_PLANS:
                for p in plan.problems:
                    row = conn.execute(
                        "SELECT name, rating FROM problems WHERE problem_id = ?",
                        (p.problem_id,),
                    ).fetchone()
                    assert row is not None, f"Missing problem {p.problem_id}"
                    assert row["name"] == p.fallback_name
                    assert row["rating"] == p.fallback_rating
        finally:
            conn.close()


def test_revision_queue_scheduling_and_completion(tmp_path: Path) -> None:
    client, _ = _make_client(tmp_path)
    today = date.today().isoformat()
    in_three = (date.today() + timedelta(days=3)).isoformat()

    bad = client.put(
        "/api/revisions/1850E",
        json={"reason": "solved_with_hints", "next_revision_date": "12/10/2026"},
    )
    assert bad.status_code == 400

    added = client.put(
        "/api/revisions/1850E",
        json={
            "reason": "solved_with_hints",
            "next_revision_date": today,
            "notes": "Re-derive binary search upper bound.",
        },
    )
    assert added.status_code == 200
    assert added.json()["is_due_today"] is True

    listing = client.get("/api/revisions", params={"status": "pending", "handle": "Agastya_Agarwal"}).json()
    assert listing["summary"]["due_today_or_overdue"] == 1
    assert listing["calendar_counts"][today] == 1

    rescheduled = client.post(
        "/api/revisions/1850E/complete",
        json={"next_revision_date": in_three, "mark_completed": False},
    )
    assert rescheduled.status_code == 200
    assert rescheduled.json()["revision_count"] == 1
    assert rescheduled.json()["next_revision_date"] == in_three
    assert rescheduled.json()["completed"] is False

    done = client.post("/api/revisions/1850E/complete", json={"mark_completed": True})
    assert done.status_code == 200
    assert done.json()["completed"] is True
    assert done.json()["revision_count"] == 2

    assert client.delete("/api/revisions/1850E").json()["deleted"] is True


def test_recommendations_exclude_unflagged_solved_and_respect_target_rating(tmp_path: Path) -> None:
    client, _ = _make_client(tmp_path)
    today = date.today().isoformat()

    # Flag 1850E specifically for revision; 4A is solved and NOT in revision
    client.put(
        "/api/revisions/1850E",
        json={"reason": "solved_with_hints", "next_revision_date": today},
    )

    resp = client.get(
        "/api/recommendations",
        params={"handle": "Agastya_Agarwal", "target_rating": 1400, "include_revision": "true"},
    )
    assert resp.status_code == 200
    payload = resp.json()
    assert payload["handle"] == "Agastya_Agarwal"
    assert payload["profile_summary"]["effective_target_rating"] == 1400

    items = payload["items"]
    pids = [i["problem_id"] for i in items]
    # Never recommends unflagged solved problem 4A
    assert "4A" not in pids
    # Revision pick 1850E is explicitly marked as revision_due
    rev_picks = [i for i in items if i["problem_id"] == "1850E"]
    assert len(rev_picks) == 1 and rev_picks[0]["category"] == "revision_due"
    # Unfinished attempt 1915F is recommended
    assert any(i["problem_id"] == "1915F" and i["category"] == "unfinished_attempt" for i in items)
    # Every recommendation carries a transparent human-readable reason
    assert all(len(i["reason"]) > 15 for i in items)
