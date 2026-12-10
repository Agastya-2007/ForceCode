# ForceCode Development Progress

## Phase 0 — Architecture & Planning
- **Status:** Completed & Approved
- **Key Decisions:**
  - Confirmed live Codeforces OIDC endpoints via `https://codeforces.com/.well-known/openid-configuration`.
  - Planned compliant user-triggered problem statement rendering (`DOMPurify` + `KaTeX`) and Pre-Phase 7 execution verification gate.
  - Enforced `< 500 MB` total project storage budget with per-phase `du -sh` audits.

## Phase 1 — Website Foundation & Visual Design
- **Status:** Completed & Checkpointed (`8f6bddf`)
- **Disk Usage:** `159 MB` total.

## Phase 1.5 — Obsidian Ember UI & Workspace IDE Upgrade
- **Status:** Completed & Checkpointed (`3bc29c1`)
- **Disk Usage:** `176 MB` total.

## Phase 2 — Real Codeforces API Integration
- **Status:** Completed & Checkpointed (`b78f2c1`)
- **Live Sync:** `11,565` problems (`321` unrated), `2,176` contests, `38` distinct tags in `backend/forcecode.db` (`6.1 MB`).
- **Disk Usage:** `228 MB` total.

## Phase 3 — Real Problem Bank & Filters
- **Status:** Completed & Checkpointed (`88b68d9`)
- **Disk Usage:** `228 MB` total.

## Phase 4 — User Dashboard & Analytics
- **Status:** Completed (Awaiting Review & Phase 5 Approval)
- **Implemented:**
  - **SQLite User Tables & Client Extensions ([db.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/db.py), [cf_client.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/cf_client.py)):** Added `users`, `user_rating_changes`, and `user_submissions` tables plus `fetch_user_info`, `fetch_user_rating`, and `fetch_user_status` (mapping Codeforces 400 `"not found"` responses cleanly to HTTP 404).
  - **Incremental User Sync & Analytics ([user_sync_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/user_sync_service.py), [analytics_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/analytics_service.py), [users.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/users.py)):** Full and incremental submission sync, deduplicated solved/attempted counts, acceptance rate, 365-day UTC heatmap, current & longest streaks, topic-wise & difficulty-wise analytics, and `POST /api/users/{handle}/sync`, `GET /api/users/{handle}/dashboard`, `GET /api/users/{handle}/submissions`.
  - **Personal Problem Bank Filters ([problems.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/problems.py)):** Extended `/api/problems` and `/api/problems/{id}` with `handle` + `user_status` (`solved`, `attempted`, `unsolved`) and per-problem `user_attempts`.
  - **Frontend Handle Context, Dashboard & Workspace ([useActiveHandle.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/hooks/useActiveHandle.tsx), [DashboardPage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/dashboard/DashboardPage.tsx), [ProblemsPage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/problems/ProblemsPage.tsx), [WorkspacePage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/WorkspacePage.tsx)):** Removed remaining mock user statistics (`SAMPLE_USER`, `SAMPLE_SUBMISSIONS`, etc.), clearly distinguished unverified `Public Handle Lookup Mode` from Phase 8 Codeforces OIDC login, enabled personal status filters & attempt counts in Problem Bank, and connected Workspace Submissions tab to real synced Codeforces history (never fabricating historical source code).
- **Live Sync Verification (`Agastya_Agarwal` at `2026-12-10T10:13:55+00:00`):**
  - Profile: `Agastya_Agarwal` · Rank `newbie` · Rating `1016` (Max `1032`)
  - `10` rated contests, `214` total submissions, `82` unique solved (`83` accepted, `1` duplicate `OK` on `2237C`), `31` attempted, `38.8%` acceptance rate, `6d` longest streak.
  - **87 vs 82 Discrepancy Investigation:** Raw `user.status` returned `214` public submissions (`83` `OK`, `82` unique problems including Gym `102961U` *Factory Machines*). The 5-problem gap against Codeforces' web profile (`87`) comes from Codeforces' unauthenticated `user.status` API omitting private Group / Mashup / Edu submissions (which Codeforces' web profile includes in its all-time total). Fixed non-catalog Gym problem lookup (`GET /api/problems/102961U`), Gym URL generation (`/gym/{id}/problem/{idx}`), `problemsetName` ID stability (`acmsguru-*`), and Dashboard public-API scope labelling.
- **Tests:**
  - Backend (`pytest -v`): `8 passed (8)` ([test_user_analytics.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/tests/test_user_analytics.py) + Phase 2/3 suites).
  - Frontend (`npm test`): `2` test files, `12 passed (12)` ([App.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/App.test.tsx), [WorkspaceEditor.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/WorkspaceEditor.test.tsx)).
  - Production Build (`npm run build`): Passed (`dist/assets/index-BlilqakH.js` `392.72 kB`, `dist/assets/codemirror-Cz1rXVS6.js` `528.81 kB`, `dist/assets/index-BQWUIk1_.css` `33.25 kB`).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `228 MB` (Target: `< 500 MB`, `272 MB` headroom remaining)
  - `frontend/`: `175 MB` (`node_modules`: `174 MB`, `dist`: `948 KB`)
  - `backend/`: `52 MB` (`.venv`: `46 MB`, `forcecode.db`: `6.1 MB`)
  - `.git`: `852 KB`
