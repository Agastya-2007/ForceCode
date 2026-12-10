"""Lightweight, transparent Codeforces problem recommendation engine using SQLite telemetry."""

from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
from typing import Any

from app.db import db_session
from app.services.learning_service import LOCAL_OWNER_ID, OWNER_SCOPE


def _round_rating(value: int | None, fallback: int = 800) -> int:
    if value is None or value <= 0:
        return fallback
    return max(800, min(3500, ((value + 50) // 100) * 100))


def get_recommendations(
    db_path: Path,
    *,
    handle: str | None = None,
    target_rating: int | None = None,
    limit: int = 12,
    include_revision: bool = True,
    owner_id: str = LOCAL_OWNER_ID,
) -> dict[str, Any]:
    cleaned_handle = (handle or "").strip()
    if not cleaned_handle:
        return {
            "handle": None,
            "handle_required": True,
            "owner_scope": OWNER_SCOPE,
            "profile_summary": None,
            "items": [],
        }

    with db_session(db_path) as conn:
        user_row = conn.execute(
            "SELECT * FROM users WHERE handle_lower = LOWER(?)",
            (cleaned_handle,),
        ).fetchone()
        if user_row is None:
            return {
                "handle": cleaned_handle,
                "handle_required": True,
                "owner_scope": OWNER_SCOPE,
                "profile_summary": None,
                "items": [],
            }

        canonical = user_row["handle"]
        current_rating = user_row["rating"]
        subs = conn.execute(
            """
            SELECT problem_id, problem_name, problem_rating, tags_json, verdict, creation_time_seconds
            FROM user_submissions
            WHERE handle = ?
            ORDER BY creation_time_seconds DESC
            """,
            (canonical,),
        ).fetchall()

        solved_ids: set[str] = set()
        attempted_counts: dict[str, int] = {}
        topic_solved: dict[str, set[str]] = {}
        topic_attempted: dict[str, set[str]] = {}
        difficulty_dist: dict[int, int] = {}
        recent_tags: dict[str, int] = {}
        recent_ratings: list[int] = []

        cutoff_ts = int((datetime.now(timezone.utc) - timedelta(days=14)).timestamp())

        for row in subs:
            pid = row["problem_id"]
            attempted_counts[pid] = attempted_counts.get(pid, 0) + 1
            if row["verdict"] == "OK":
                solved_ids.add(pid)
                if row["problem_rating"]:
                    r_bucket = int(row["problem_rating"])
                    difficulty_dist[r_bucket] = difficulty_dist.get(r_bucket, 0) + 1

        # Second pass on unique problems for clean topic stats
        seen_sub_problems: set[str] = set()
        for row in subs:
            pid = row["problem_id"]
            try:
                tags = json.loads(row["tags_json"]) if row["tags_json"] else []
            except ValueError:
                tags = []

            if int(row["creation_time_seconds"] or 0) >= cutoff_ts:
                if row["problem_rating"]:
                    recent_ratings.append(int(row["problem_rating"]))
                for t in tags:
                    recent_tags[t] = recent_tags.get(t, 0) + 1

            if pid in seen_sub_problems:
                continue
            seen_sub_problems.add(pid)
            for t in tags:
                if pid in solved_ids:
                    topic_solved.setdefault(t, set()).add(pid)
                else:
                    topic_attempted.setdefault(t, set()).add(pid)

        unfinished_ids = [pid for pid in attempted_counts if pid not in solved_ids]

        # Estimate comfortable base rating from current rating or median solved difficulty
        if current_rating:
            base_rating = _round_rating(current_rating)
        elif difficulty_dist:
            weighted = sum(r * c for r, c in difficulty_dist.items()) // sum(difficulty_dist.values())
            base_rating = _round_rating(weighted)
        else:
            base_rating = 900

        effective_target = (
            max(800, min(3500, target_rating))
            if target_rating is not None
            else min(3500, max(1000, base_rating + 200))
        )
        band_low = max(800, min(base_rating, effective_target) - 100)
        band_high = max(band_low + 100, effective_target)

        # Rank weak topics: attempted > solved, or core foundational tags under-solved
        core_topics = [
            "implementation",
            "math",
            "greedy",
            "binary search",
            "two pointers",
            "dp",
            "graphs",
            "trees",
            "data structures",
            "number theory",
            "constructive algorithms",
        ]
        topic_scores: list[tuple[float, str, int, int]] = []
        all_topic_candidates = set(topic_solved.keys()) | set(topic_attempted.keys()) | set(core_topics)
        for tag in all_topic_candidates:
            s_cnt = len(topic_solved.get(tag, set()))
            a_cnt = len(topic_attempted.get(tag, set()))
            # Higher score = more benefit from practice
            gap_score = (a_cnt * 3.0) + max(0.0, 5.0 - s_cnt) * 0.8 - (s_cnt * 0.15)
            topic_scores.append((gap_score, tag, s_cnt, a_cnt))
        topic_scores.sort(key=lambda x: (-x[0], x[1]))

        weak_topics = [
            {"tag": tag, "solved": s_cnt, "attempted": a_cnt}
            for _, tag, s_cnt, a_cnt in topic_scores[:5]
        ]
        strong_topics = sorted(
            ({"tag": t, "solved": len(pids)} for t, pids in topic_solved.items()),
            key=lambda x: (-x["solved"], x["tag"]),
        )[:4]
        recent_focus_tags = [
            t for t, _ in sorted(recent_tags.items(), key=lambda x: (-x[1], x[0]))[:4]
        ]

        recommendations: list[dict[str, Any]] = []
        picked_ids: set[str] = set()

        # 1. Revision picks ONLY from explicit local revision queue (never unprompted solved picks)
        if include_revision:
            today_str = date.today().isoformat()
            rev_rows = conn.execute(
                """
                SELECT r.problem_id, r.reason, r.next_revision_date,
                       p.name, p.rating, p.solved_count, p.tags_json, p.contest_id, p.problem_index
                FROM revision_items r
                JOIN problems p ON r.problem_id = p.problem_id
                WHERE r.owner_id = ? AND r.completed = 0
                ORDER BY
                    CASE WHEN r.next_revision_date IS NOT NULL AND r.next_revision_date <= ? THEN 0 ELSE 1 END,
                    CASE r.reason WHEN 'solved_with_hints' THEN 0 WHEN 'retry_needed' THEN 1 ELSE 2 END,
                    r.updated_at DESC
                LIMIT 3
                """,
                (owner_id, today_str),
            ).fetchall()
            reason_labels = {
                "solved_with_hints": "Marked 'Solved with hints'",
                "retry_needed": "Marked 'Needs another attempt'",
                "difficult": "Marked 'Difficult'",
                "important": "Marked 'Important'",
                "solved_independently": "Scheduled for spaced repetition",
            }
            for row in rev_rows:
                pid = row["problem_id"]
                picked_ids.add(pid)
                try:
                    tags = json.loads(row["tags_json"]) if row["tags_json"] else []
                except ValueError:
                    tags = []
                due_note = (
                    f" · due {row['next_revision_date']}"
                    if row["next_revision_date"]
                    else ""
                )
                recommendations.append(
                    {
                        "problem_id": pid,
                        "name": row["name"],
                        "contest_id": row["contest_id"],
                        "problem_index": row["problem_index"],
                        "rating": row["rating"],
                        "solved_count": row["solved_count"],
                        "tags": tags,
                        "user_status": "solved" if pid in solved_ids else ("attempted" if pid in unfinished_ids else "unsolved"),
                        "user_attempts": attempted_counts.get(pid, 0),
                        "category": "revision_due",
                        "score": 98.0,
                        "reason": f"Revision pick: {reason_labels.get(row['reason'], row['reason'])}{due_note}.",
                    }
                )

        # 2. Unfinished attempted problems within comfortable/target range
        if unfinished_ids:
            placeholders = ",".join("?" for _ in unfinished_ids)
            att_rows = conn.execute(
                f"""
                SELECT problem_id, contest_id, problem_index, name, rating, solved_count, tags_json
                FROM problems
                WHERE problem_id IN ({placeholders})
                  AND (rating IS NULL OR rating <= ?)
                ORDER BY COALESCE(rating, ?) ASC, solved_count DESC
                LIMIT 10
                """,
                (*unfinished_ids, effective_target + 200, effective_target),
            ).fetchall()

            for row in att_rows:
                if len(recommendations) >= limit:
                    break
                pid = row["problem_id"]
                if pid in picked_ids or pid in solved_ids:
                    continue
                picked_ids.add(pid)
                try:
                    tags = json.loads(row["tags_json"]) if row["tags_json"] else []
                except ValueError:
                    tags = []
                atts = attempted_counts.get(pid, 1)
                rating_part = f"rating {row['rating']}" if row["rating"] else "unrated"
                recommendations.append(
                    {
                        "problem_id": pid,
                        "name": row["name"],
                        "contest_id": row["contest_id"],
                        "problem_index": row["problem_index"],
                        "rating": row["rating"],
                        "solved_count": row["solved_count"],
                        "tags": tags,
                        "user_status": "attempted",
                        "user_attempts": atts,
                        "category": "unfinished_attempt",
                        "score": 92.0 - max(0, ((row["rating"] or effective_target) - effective_target)) * 0.05,
                        "reason": f"Unfinished attempt ({atts} submission{'s' if atts != 1 else ''} without AC) at {rating_part}.",
                    }
                )
                if len([r for r in recommendations if r["category"] == "unfinished_attempt"]) >= 3:
                    break

        # 3. Topic gap + target rating progression problems (strictly excluding solved_ids!)
        target_pool = conn.execute(
            """
            SELECT problem_id, contest_id, problem_index, name, rating, solved_count, tags_json
            FROM problems
            WHERE rating BETWEEN ? AND ?
              AND solved_count >= 500
            ORDER BY solved_count DESC
            LIMIT 250
            """,
            (band_low, band_high),
        ).fetchall()

        weak_tag_rank = {w["tag"]: idx for idx, w in enumerate(weak_topics)}
        scored_candidates: list[tuple[float, Any, list[str], str, str]] = []
        for row in target_pool:
            pid = row["problem_id"]
            if pid in solved_ids or pid in picked_ids:
                continue
            try:
                tags = json.loads(row["tags_json"]) if row["tags_json"] else []
            except ValueError:
                tags = []

            prob_rating = int(row["rating"] or base_rating)
            matched_weak = [t for t in tags if t in weak_tag_rank]
            rating_fit = 40.0 - abs(prob_rating - effective_target) * 0.08
            popularity_bonus = min(15.0, float(row["solved_count"] or 0) / 8000.0)

            if matched_weak:
                best_tag = min(matched_weak, key=lambda t: weak_tag_rank[t])
                s_cnt = len(topic_solved.get(best_tag, set()))
                a_cnt = len(topic_attempted.get(best_tag, set()))
                topic_bonus = (5 - weak_tag_rank[best_tag]) * 5.0
                score = 50.0 + rating_fit + topic_bonus + popularity_bonus
                cat = "topic_gap"
                reason = (
                    f"Strengthens '{best_tag}' ({s_cnt} solved, {a_cnt} attempted) at rating {prob_rating} "
                    f"toward your {effective_target} goal."
                )
            else:
                score = 35.0 + rating_fit + popularity_bonus
                cat = "rating_step"
                delta = prob_rating - (current_rating or base_rating)
                delta_text = f"+{delta}" if delta >= 0 else str(delta)
                reason = (
                    f"Rating progression pick ({prob_rating}, {delta_text} vs current) matched to your {effective_target} target."
                )

            scored_candidates.append((score, row, tags, cat, reason))

        scored_candidates.sort(key=lambda item: -item[0])
        for score, row, tags, cat, reason in scored_candidates:
            if len(recommendations) >= limit:
                break
            pid = row["problem_id"]
            if pid in picked_ids or pid in solved_ids:
                continue
            picked_ids.add(pid)
            recommendations.append(
                {
                    "problem_id": pid,
                    "name": row["name"],
                    "contest_id": row["contest_id"],
                    "problem_index": row["problem_index"],
                    "rating": row["rating"],
                    "solved_count": row["solved_count"],
                    "tags": tags,
                    "user_status": "attempted" if pid in unfinished_ids else "unsolved",
                    "user_attempts": attempted_counts.get(pid, 0),
                    "category": cat,
                    "score": round(score, 1),
                    "reason": reason,
                }
            )

    return {
        "handle": canonical,
        "handle_required": False,
        "owner_scope": OWNER_SCOPE,
        "profile_summary": {
            "current_rating": current_rating,
            "effective_target_rating": effective_target,
            "recommended_band": [band_low, band_high],
            "solved_count": len(solved_ids),
            "unfinished_count": len(unfinished_ids),
            "weak_topics": weak_topics,
            "strong_topics": strong_topics,
            "recent_focus_tags": recent_focus_tags,
            "recent_avg_rating": round(sum(recent_ratings) / len(recent_ratings)) if recent_ratings else None,
        },
        "items": recommendations,
    }
