"""Phase 10A: Verified ForceCode Practice Gamification, Practice Goals, and Skill Tree Telemetry.

All XP awards are strictly deduplicated via `(owner_id, event_key)`, derived from real verified events,
never reward repetitive submissions on the same problem, and never claim topic mastery.
"""

from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
from typing import Any

from app.db import db_session
from app.services.analytics_service import _compute_streaks
from app.data.curated_plans import CURATED_STUDY_PLANS
from app.services.learning_service import LOCAL_OWNER_ID

RATING_TIERS: list[tuple[int, str]] = [
    (1200, "Pupil"),
    (1400, "Specialist"),
    (1600, "Expert"),
    (1900, "Candidate Master"),
    (2100, "Master"),
    (2400, "Grandmaster"),
]

SKILL_TREE_NODES: list[dict[str, Any]] = [
    {
        "id": "implementation",
        "title": "Implementation",
        "tags": ["implementation", "brute force"],
        "prerequisites": [],
        "recommended_ratings": [800, 1200],
        "plan_ids": ["beginner-cp", "implementation"],
        "tier": 0,
        "x": 50,
        "y": 10,
        "summary": "Simulation, clean indexing, edge-case discipline, and translating problem statements accurately into code.",
    },
    {
        "id": "math",
        "title": "Mathematics",
        "tags": ["math", "combinatorics", "probabilities"],
        "prerequisites": ["implementation"],
        "recommended_ratings": [800, 1400],
        "plan_ids": ["math-number-theory"],
        "tier": 1,
        "x": 18,
        "y": 28,
        "summary": "Modular arithmetic, parity, combinatorics, algebraic rewrites, and bounding constraints.",
    },
    {
        "id": "prefix-sums",
        "title": "Prefix Sums",
        "tags": ["implementation", "data structures", "math"],
        "prerequisites": ["implementation"],
        "recommended_ratings": [900, 1400],
        "plan_ids": ["prefix-sums"],
        "tier": 1,
        "x": 50,
        "y": 28,
        "summary": "Precomputing range aggregates, difference arrays, and 2D submatrix queries in O(1).",
    },
    {
        "id": "two-pointers",
        "title": "Two Pointers",
        "tags": ["two pointers", "sortings"],
        "prerequisites": ["implementation"],
        "recommended_ratings": [1000, 1500],
        "plan_ids": ["two-pointers"],
        "tier": 1,
        "x": 82,
        "y": 28,
        "summary": "Monotonic sliding windows and coordinated dual-index scans replacing quadratic loops.",
    },
    {
        "id": "number-theory",
        "title": "Number Theory",
        "tags": ["number theory"],
        "prerequisites": ["math"],
        "recommended_ratings": [1100, 1700],
        "plan_ids": ["math-number-theory"],
        "tier": 2,
        "x": 12,
        "y": 48,
        "summary": "GCD/Euclidean algorithm, primes, sieve factorization, and modular inverses.",
    },
    {
        "id": "binary-search",
        "title": "Binary Search",
        "tags": ["binary search"],
        "prerequisites": ["prefix-sums", "two-pointers"],
        "recommended_ratings": [1000, 1700],
        "plan_ids": ["binary-search"],
        "tier": 2,
        "x": 38,
        "y": 48,
        "summary": "Monotonic predicate search, lower/upper bounds, and binary search on the answer.",
    },
    {
        "id": "greedy",
        "title": "Greedy",
        "tags": ["greedy"],
        "prerequisites": ["two-pointers", "prefix-sums"],
        "recommended_ratings": [900, 1700],
        "plan_ids": ["greedy"],
        "tier": 2,
        "x": 64,
        "y": 48,
        "summary": "Exchange arguments, interval scheduling, sorting criteria, and local optimal steps.",
    },
    {
        "id": "constructive",
        "title": "Constructive Algorithms",
        "tags": ["constructive algorithms"],
        "prerequisites": ["math", "greedy"],
        "recommended_ratings": [1000, 1800],
        "plan_ids": ["constructive-algorithms"],
        "tier": 2,
        "x": 88,
        "y": 48,
        "summary": "Building valid outputs satisfying structural constraints via parity and patterns.",
    },
    {
        "id": "game-theory",
        "title": "Game Theory",
        "tags": ["games"],
        "prerequisites": ["math", "constructive"],
        "recommended_ratings": [1200, 1900],
        "plan_ids": ["game-theory"],
        "tier": 3,
        "x": 16,
        "y": 68,
        "summary": "Winning/losing state symmetry, Nim/Grundy principles, and parity strategies.",
    },
    {
        "id": "data-structures",
        "title": "Data Structures",
        "tags": ["data structures", "bitmasks", "dsu"],
        "prerequisites": ["binary-search", "greedy"],
        "recommended_ratings": [1200, 1900],
        "plan_ids": ["data-structures"],
        "tier": 3,
        "x": 40,
        "y": 68,
        "summary": "Maps, heaps, monotonic stacks, Disjoint Set Union, Fenwick & Segment Trees.",
    },
    {
        "id": "graphs",
        "title": "Graphs",
        "tags": ["graphs", "dfs and similar", "shortest paths"],
        "prerequisites": ["greedy", "data-structures"],
        "recommended_ratings": [1200, 2000],
        "plan_ids": ["graphs-trees"],
        "tier": 3,
        "x": 64,
        "y": 68,
        "summary": "BFS/DFS traversal, connected components, topological order, and shortest paths.",
    },
    {
        "id": "invariants",
        "title": "Invariants & Monovariants",
        "tags": ["math", "constructive algorithms", "greedy"],
        "prerequisites": ["constructive", "math"],
        "recommended_ratings": [1200, 1900],
        "plan_ids": ["invariants-monovariants"],
        "tier": 3,
        "x": 88,
        "y": 68,
        "summary": "Tracking quantities unchanged or strictly monotonic across allowed state transitions.",
    },
    {
        "id": "trees",
        "title": "Trees",
        "tags": ["trees"],
        "prerequisites": ["graphs"],
        "recommended_ratings": [1300, 2000],
        "plan_ids": ["graphs-trees"],
        "tier": 4,
        "x": 52,
        "y": 86,
        "summary": "Subtree aggregation, diameters, LCA, and tree dynamic programming.",
    },
    {
        "id": "dp",
        "title": "Dynamic Programming",
        "tags": ["dp"],
        "prerequisites": ["greedy", "binary-search", "data-structures"],
        "recommended_ratings": [1200, 2100],
        "plan_ids": ["dynamic-programming"],
        "tier": 4,
        "x": 78,
        "y": 86,
        "summary": "State formulation, transitions, knapsack, bitmask, and DAG/tree DP.",
    },
]


def _now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _xp_for_solved_problem(rating: int | None) -> int:
    if rating is None:
        return 30
    return max(25, min(150, int(rating // 15)))


def _level_from_xp(xp_total: int) -> tuple[int, int, int, int]:
    """Return (level, xp_into_level, xp_needed_for_next, pct)."""
    level = 1
    remaining = max(0, xp_total)
    while True:
        cost = 120 + (level - 1) * 80
        if remaining < cost:
            pct = round((remaining / cost) * 100) if cost > 0 else 0
            return level, remaining, cost, pct
        remaining -= cost
        level += 1


def update_practice_goals(
    db_path: Path,
    *,
    owner_id: str,
    daily_goal: int,
    weekly_goal: int,
) -> dict[str, Any]:
    now_iso = _now_iso()
    d = max(1, min(20, int(daily_goal)))
    w = max(d, min(100, int(weekly_goal)))
    with db_session(db_path) as conn:
        conn.execute(
            """
            INSERT INTO gamification_goals (owner_id, daily_goal, weekly_goal, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(owner_id) DO UPDATE SET
                daily_goal = excluded.daily_goal,
                weekly_goal = excluded.weekly_goal,
                updated_at = excluded.updated_at
            """,
            (owner_id, d, w, now_iso),
        )
    return {"daily_goal": d, "weekly_goal": w, "updated_at": now_iso}


def get_gamification_summary(
    db_path: Path,
    *,
    owner_id: str,
    verified_handle: str | None,
) -> dict[str, Any]:
    """Compute deduplicated XP, levels, daily/weekly goals, and honest milestones."""
    now = datetime.now(timezone.utc)
    today_utc = now.date()
    week_start = today_utc - timedelta(days=6)
    month_start = today_utc - timedelta(days=29)

    is_verified = owner_id != LOCAL_OWNER_ID and bool(verified_handle)
    now_iso = _now_iso()

    with db_session(db_path) as conn:
        goals_row = conn.execute(
            "SELECT daily_goal, weekly_goal FROM gamification_goals WHERE owner_id = ?",
            (owner_id,),
        ).fetchone()
        daily_target = int(goals_row["daily_goal"]) if goals_row else 2
        weekly_target = int(goals_row["weekly_goal"]) if goals_row else 10

        user_row = None
        sub_rows: list[Any] = []
        if is_verified and verified_handle:
            user_row = conn.execute(
                "SELECT handle, rating, max_rating, rank FROM users WHERE handle_lower = LOWER(?)",
                (verified_handle,),
            ).fetchone()
            target_handle = user_row["handle"] if user_row else verified_handle
            sub_rows = conn.execute(
                """
                SELECT submission_id, problem_id, problem_rating, tags_json, verdict, creation_time_seconds
                FROM user_submissions
                WHERE LOWER(handle) = LOWER(?)
                ORDER BY creation_time_seconds ASC, submission_id ASC
                """,
                (target_handle,),
            ).fetchall()

        # Reconcile unique XP awards idempotently only for verified accounts
        newly_awarded: list[dict[str, Any]] = []
        solved_first_date: dict[str, date] = {}
        solved_tags_map: dict[str, set[str]] = {}
        tag_solved_counts: dict[str, int] = {}
        active_dates: set[date] = set()

        weekly_subs = 0
        monthly_subs = 0
        daily_solved_ids: set[str] = set()
        weekly_solved_ids: set[str] = set()
        monthly_solved_ids: set[str] = set()

        for r in sub_rows:
            ts = int(r["creation_time_seconds"] or 0)
            sub_day = datetime.fromtimestamp(ts, tz=timezone.utc).date()
            active_dates.add(sub_day)
            if sub_day >= week_start:
                weekly_subs += 1
            if sub_day >= month_start:
                monthly_subs += 1

            if r["verdict"] == "OK":
                pid = str(r["problem_id"])
                if sub_day == today_utc:
                    daily_solved_ids.add(pid)
                if sub_day >= week_start:
                    weekly_solved_ids.add(pid)
                if sub_day >= month_start:
                    monthly_solved_ids.add(pid)

                if pid not in solved_first_date:
                    solved_first_date[pid] = sub_day
                    try:
                        tags = json.loads(r["tags_json"]) if r["tags_json"] else []
                    except ValueError:
                        tags = []
                    clean_tags = {str(t).strip().lower() for t in tags if str(t).strip()}
                    solved_tags_map[pid] = clean_tags
                    for tg in clean_tags:
                        tag_solved_counts[tg] = tag_solved_counts.get(tg, 0) + 1

        if is_verified:
            # 1. One-time XP per unique solved problem
            for pid, _day in solved_first_date.items():
                # Look up rating from matching sub_row or problems
                r_row = next((r for r in sub_rows if str(r["problem_id"]) == pid and r["verdict"] == "OK"), None)
                xp_amt = _xp_for_solved_problem(int(r_row["problem_rating"]) if r_row and r_row["problem_rating"] is not None else None)
                cur = conn.execute(
                    """
                    INSERT INTO xp_events (owner_id, event_key, category, title, xp_amount, created_at)
                    VALUES (?, ?, 'solve', ?, ?, ?)
                    ON CONFLICT DO NOTHING
                    """,
                    (owner_id, f"solve:{pid}", f"Solved {pid}", xp_amt, now_iso),
                )
                if cur.rowcount == 1:
                    newly_awarded.append({"event_key": f"solve:{pid}", "title": f"Solved {pid}", "xp": xp_amt})

            # 2. First official submission solved via ForceCode workflow
            fc_ac = conn.execute(
                """
                SELECT official_submission_id, problem_id FROM submission_intents
                WHERE owner_id = ? AND status = 'terminal' AND verdict = 'OK'
                ORDER BY updated_at ASC LIMIT 1
                """,
                (owner_id,),
            ).fetchone()
            if fc_ac:
                cur = conn.execute(
                    """
                    INSERT INTO xp_events (owner_id, event_key, category, title, xp_amount, created_at)
                    VALUES (?, 'official_first_ac', 'milestone', ?, 60, ?)
                    ON CONFLICT DO NOTHING
                    """,
                    (owner_id, f"First ForceCode Official AC ({fc_ac['problem_id']})", now_iso),
                )
                if cur.rowcount == 1:
                    newly_awarded.append({"event_key": "official_first_ac", "title": "First ForceCode Official AC", "xp": 60})

            # 3. Verified learning notes (one-time per problem note) & completed revisions
            notes_rows = conn.execute(
                "SELECT problem_id FROM problem_notes WHERE owner_id = ?",
                (owner_id,),
            ).fetchall()
            for nr in notes_rows:
                pid = str(nr["problem_id"])
                cur = conn.execute(
                    """
                    INSERT INTO xp_events (owner_id, event_key, category, title, xp_amount, created_at)
                    VALUES (?, ?, 'notes', ?, 15, ?)
                    ON CONFLICT DO NOTHING
                    """,
                    (owner_id, f"note:{pid}", f"Study Note for {pid}", now_iso),
                )
                if cur.rowcount == 1:
                    newly_awarded.append({"event_key": f"note:{pid}", "title": f"Study Note ({pid})", "xp": 15})

            rev_rows = conn.execute(
                "SELECT problem_id, revision_count FROM revision_items WHERE owner_id = ? AND revision_count >= 1",
                (owner_id,),
            ).fetchall()
            for rr in rev_rows:
                pid = str(rr["problem_id"])
                cur = conn.execute(
                    """
                    INSERT INTO xp_events (owner_id, event_key, category, title, xp_amount, created_at)
                    VALUES (?, ?, 'revision', ?, 20, ?)
                    ON CONFLICT DO NOTHING
                    """,
                    (owner_id, f"revision:{pid}", f"Revised {pid}", now_iso),
                )
                if cur.rowcount == 1:
                    newly_awarded.append({"event_key": f"revision:{pid}", "title": f"Revised {pid}", "xp": 20})

        xp_row = conn.execute(
            "SELECT COALESCE(SUM(xp_amount), 0) AS total FROM xp_events WHERE owner_id = ?",
            (owner_id,),
        ).fetchone()
        xp_total = int(xp_row["total"]) if xp_row else 0
        recent_events = [
            dict(r)
            for r in conn.execute(
                """
                SELECT event_key, category, title, xp_amount, created_at
                FROM xp_events WHERE owner_id = ?
                ORDER BY created_at DESC LIMIT 8
                """,
                (owner_id,),
            ).fetchall()
        ]
        notes_count = conn.execute(
            "SELECT COUNT(*) FROM problem_notes WHERE owner_id = ?", (owner_id,)
        ).fetchone()[0]
        rev_completed_count = conn.execute(
            "SELECT COUNT(*) FROM revision_items WHERE owner_id = ? AND revision_count >= 1",
            (owner_id,),
        ).fetchone()[0]
        has_official_fc_ac = bool(
            is_verified
            and conn.execute(
                "SELECT 1 FROM submission_intents WHERE owner_id = ? AND status = 'terminal' AND verdict = 'OK' LIMIT 1",
                (owner_id,),
            ).fetchone()
        )

    level, current_level_xp, next_level_xp, level_pct = _level_from_xp(xp_total)
    current_streak, longest_streak = _compute_streaks(active_dates, today_utc)

    # Rating milestone progress
    current_rating = int(user_row["rating"]) if user_row and user_row["rating"] is not None else None
    max_rating = int(user_row["max_rating"]) if user_row and user_row["max_rating"] is not None else None
    ref_rating = max(current_rating or 0, max_rating or 0)
    next_tier = next(((r, name) for r, name in RATING_TIERS if r > ref_rating), (3000, "Legendary GM"))
    prev_floor = max((r for r, _ in RATING_TIERS if r <= ref_rating), default=0)
    tier_span = max(1, next_tier[0] - prev_floor)
    tier_pct = min(100, max(0, round(((ref_rating - prev_floor) / tier_span) * 100))) if ref_rating > 0 else 0

    total_unique_solved = len(solved_first_date)
    graph_solved = sum(tag_solved_counts.get(t, 0) for t in ("graphs", "dfs and similar", "shortest paths"))
    bs_solved = tag_solved_counts.get("binary search", 0)
    dp_solved = tag_solved_counts.get("dp", 0)

    achievements = [
        {
            "id": "official_first_ac",
            "title": "First Official Accepted",
            "description": "Receive your first verified Accepted verdict submitted through ForceCode.",
            "unlocked": has_official_fc_ac,
            "progress": 1 if has_official_fc_ac else 0,
            "target": 1,
        },
        {
            "id": "solved_10",
            "title": "Ten Problems Solved",
            "description": "Solve 10 unique Codeforces problems (verified via user.status).",
            "unlocked": total_unique_solved >= 10,
            "progress": min(total_unique_solved, 10),
            "target": 10,
        },
        {
            "id": "solved_50",
            "title": "Fifty Problems Solved",
            "description": "Solve 50 unique Codeforces problems.",
            "unlocked": total_unique_solved >= 50,
            "progress": min(total_unique_solved, 50),
            "target": 50,
        },
        {
            "id": "graph_explorer",
            "title": "Graph Explorer",
            "description": "Solve 5 problems tagged graphs, DFS, or shortest paths (practice milestone, not mastery).",
            "unlocked": graph_solved >= 5,
            "progress": min(graph_solved, 5),
            "target": 5,
        },
        {
            "id": "binary_search_specialist",
            "title": "Binary Search Explorer",
            "description": "Solve 5 binary search problems (practice milestone, not mastery).",
            "unlocked": bs_solved >= 5,
            "progress": min(bs_solved, 5),
            "target": 5,
        },
        {
            "id": "dp_builder",
            "title": "Dynamic Programming Builder",
            "description": "Solve 5 dynamic programming problems.",
            "unlocked": dp_solved >= 5,
            "progress": min(dp_solved, 5),
            "target": 5,
        },
        {
            "id": "streak_7d",
            "title": "7-Day Practice Streak",
            "description": "Record Codeforces submissions across 7 consecutive UTC days.",
            "unlocked": max(current_streak, longest_streak) >= 7,
            "progress": min(max(current_streak, longest_streak), 7),
            "target": 7,
        },
        {
            "id": "rating_1200",
            "title": "1200+ Rating Milestone",
            "description": "Reach a Codeforces rating of 1200 (Pupil) or higher.",
            "unlocked": (max_rating or 0) >= 1200,
            "progress": min(max_rating or 0, 1200),
            "target": 1200,
        },
        {
            "id": "notes_5",
            "title": "Reflective Learner",
            "description": "Write personal solution notes for 5 problems.",
            "unlocked": notes_count >= 5,
            "progress": min(notes_count, 5),
            "target": 5,
        },
        {
            "id": "revision_5",
            "title": "Consistent Reviewer",
            "description": "Complete 5 spaced-repetition problem reviews.",
            "unlocked": rev_completed_count >= 5,
            "progress": min(rev_completed_count, 5),
            "target": 5,
        },
    ]

    return {
        "is_verified_account": is_verified,
        "disclaimer": (
            "ForceCode XP and milestones are local practice metrics tracked separately from official "
            "Codeforces ratings and never imply complete mastery of any topic."
        ),
        "xp_total": xp_total,
        "level": level,
        "current_level_xp": current_level_xp,
        "next_level_xp": next_level_xp,
        "level_progress_pct": level_pct,
        "newly_awarded": newly_awarded,
        "goals": {
            "daily_goal": daily_target,
            "daily_completed": len(daily_solved_ids),
            "weekly_goal": weekly_target,
            "weekly_completed": len(weekly_solved_ids),
        },
        "periods": {
            "weekly_submissions": weekly_subs,
            "weekly_solved": len(weekly_solved_ids),
            "monthly_submissions": monthly_subs,
            "monthly_solved": len(monthly_solved_ids),
            "current_streak_days": current_streak,
            "longest_streak_days": longest_streak,
        },
        "rating_milestone": {
            "current_rating": current_rating,
            "max_rating": max_rating,
            "target_rating": next_tier[0],
            "target_rank": next_tier[1],
            "progress_pct": tier_pct,
        },
        "achievements": achievements,
        "recent_events": recent_events,
    }


def get_skill_tree_data(
    db_path: Path,
    *,
    handle: str | None = None,
) -> dict[str, Any]:
    """Build interactive DSA Skill Tree progress, prerequisites, study plans, and recommendations."""
    plan_by_id = {p.id: p for p in CURATED_STUDY_PLANS}
    solved_ids: set[str] = set()
    attempted_ids: set[str] = set()
    tag_solved: dict[str, int] = {}
    tag_attempted: dict[str, int] = {}

    with db_session(db_path) as conn:
        canonical_handle: str | None = None
        if handle and handle.strip():
            u_row = conn.execute(
                "SELECT handle FROM users WHERE handle_lower = LOWER(?)",
                (handle.strip(),),
            ).fetchone()
            if u_row:
                canonical_handle = str(u_row["handle"])
                subs = conn.execute(
                    "SELECT problem_id, verdict, tags_json FROM user_submissions WHERE handle = ?",
                    (canonical_handle,),
                ).fetchall()
                prob_tags: dict[str, set[str]] = {}
                for s in subs:
                    pid = str(s["problem_id"])
                    if pid not in prob_tags:
                        try:
                            prob_tags[pid] = {str(t).strip().lower() for t in json.loads(s["tags_json"] or "[]")}
                        except ValueError:
                            prob_tags[pid] = set()
                    if s["verdict"] == "OK":
                        solved_ids.add(pid)
                    else:
                        attempted_ids.add(pid)
                attempted_only = attempted_ids - solved_ids
                for pid in solved_ids:
                    for tg in prob_tags.get(pid, ()):
                        tag_solved[tg] = tag_solved.get(tg, 0) + 1
                for pid in attempted_only:
                    for tg in prob_tags.get(pid, ()):
                        tag_attempted[tg] = tag_attempted.get(tg, 0) + 1

        # Fetch sample curated/catalog recommended problems per node
        nodes_out: list[dict[str, Any]] = []
        for node in SKILL_TREE_NODES:
            matched_plans = [
                {
                    "id": plan_by_id[pid].id,
                    "title": plan_by_id[pid].title,
                    "level": plan_by_id[pid].level,
                }
                for pid in node["plan_ids"]
                if pid in plan_by_id
            ]
            # Collect candidate problems from matching curated plans first, fallback to problem_tags
            plan_problem_ids: list[str] = []
            for pid in node["plan_ids"]:
                if pid in plan_by_id:
                    for item in plan_by_id[pid].problems:
                        if item.problem_id not in plan_problem_ids:
                            plan_problem_ids.append(item.problem_id)

            rec_problems: list[dict[str, Any]] = []
            for p_code in plan_problem_ids:
                if p_code in solved_ids:
                    continue
                p_row = conn.execute(
                    "SELECT problem_id, name, rating, solved_count FROM problems WHERE problem_id = ?",
                    (p_code,),
                ).fetchone()
                if p_row:
                    rec_problems.append(
                        {
                            "problem_id": p_row["problem_id"],
                            "name": p_row["name"],
                            "rating": p_row["rating"],
                            "status": "attempted" if p_row["problem_id"] in attempted_ids else "unsolved",
                        }
                    )
                if len(rec_problems) >= 4:
                    break

            if len(rec_problems) < 4 and node["tags"]:
                placeholders = ",".join("?" for _ in node["tags"])
                min_r, max_r = node["recommended_ratings"]
                extra_rows = conn.execute(
                    f"""
                    SELECT DISTINCT p.problem_id, p.name, p.rating, p.solved_count
                    FROM problems p
                    JOIN problem_tags pt ON p.problem_id = pt.problem_id
                    WHERE pt.tag IN ({placeholders})
                      AND p.rating BETWEEN ? AND ?
                    ORDER BY p.solved_count DESC
                    LIMIT 12
                    """,
                    [*node["tags"], min_r, max_r],
                ).fetchall()
                existing_ids = {r["problem_id"] for r in rec_problems}
                for p_row in extra_rows:
                    if p_row["problem_id"] in solved_ids or p_row["problem_id"] in existing_ids:
                        continue
                    rec_problems.append(
                        {
                            "problem_id": p_row["problem_id"],
                            "name": p_row["name"],
                            "rating": p_row["rating"],
                            "status": "attempted" if p_row["problem_id"] in attempted_ids else "unsolved",
                        }
                    )
                    if len(rec_problems) >= 4:
                        break

            # Sum unique-ish topic solves across node tags cleanly (avoiding false "mastered" claims)
            node_solved = max((tag_solved.get(tg, 0) for tg in node["tags"]), default=0)
            node_attempted = max((tag_attempted.get(tg, 0) for tg in node["tags"]), default=0)
            if node_solved >= 5:
                stage_label = "Practiced"
            elif node_solved > 0 or node_attempted > 0:
                stage_label = "Exploring"
            else:
                stage_label = "Not Started"

            nodes_out.append(
                {
                    **node,
                    "solved_count": node_solved,
                    "attempted_count": node_attempted,
                    "stage_label": stage_label,
                    "study_plans": matched_plans,
                    "recommended_problems": rec_problems,
                }
            )

    return {
        "handle": canonical_handle,
        "disclaimer": "Stage labels reflect logged Codeforces practice breadth and never claim complete topic mastery.",
        "nodes": nodes_out,
    }
