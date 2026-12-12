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

## Phase 5 — Integrated Problem Statements
- **Status:** Completed & Checkpointed (`76bfb18`)
- **Dependencies Added:** `katex` (`0.19.1`, includes bundled TypeScript types) and `dompurify` (includes bundled TypeScript types).
- **Implemented:**
  - **SQLite Statement Cache & Origin-Protected Endpoints ([db.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/db.py), [statement_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/statement_service.py), [statements.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/statements.py)):** Added `problem_statements` table and endpoints `GET /api/statements/stats`, `GET/POST/DELETE /api/problems/{problem_id}/statement`, and `POST /api/import/companion`. Enforced strict validation for problem IDs, public `https://codeforces.com/...` URLs (supporting contest, problemset, Gym, and acmsguru), payload size caps, rejection of `/group/`, `/mashup/`, and `is_restricted=true`, and local origin + `X-ForceCode-Client: forcecode-extension` checks.
  - **Safe Rendering, KaTeX & Multi-Sample Console ([StatementRenderer.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/components/StatementRenderer.tsx), [TestCaseConsole.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/TestCaseConsole.tsx), [StatementImportPanel.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/StatementImportPanel.tsx), [WorkspacePage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/WorkspacePage.tsx)):** Two-stage `DOMPurify` HTML sanitization (stripping scripts/iframes/handlers, rewriting relative Codeforces image paths to `https://codeforces.com/...` with `referrerpolicy="no-referrer"`), `KaTeX` math rendering (`$$$...$$$`, `$$...$$`, `$...$`, `\[...\]`, `\(...\)` with `trust: false`), multi-sample console (`Case 1`, `Case 2`, ..., editable/addable `Custom` cases, `Copy`, `Load into Custom`), exact whitespace preservation, Codeforces attribution, and `Refresh` / `Edit / Paste` / `Clear` cache controls. Run and Submit remain disabled until Phases 7 and 9.
  - **Manifest V3 Companion Extension ([extension/manifest.json](file:///Users/agastya_agarwal/Developer/ForceCode/extension/manifest.json), [background.js](file:///Users/agastya_agarwal/Developer/ForceCode/extension/background.js), [cf_extractor.js](file:///Users/agastya_agarwal/Developer/ForceCode/extension/cf_extractor.js), [forcecode_bridge.js](file:///Users/agastya_agarwal/Developer/ForceCode/extension/forcecode_bridge.js), [popup.html](file:///Users/agastya_agarwal/Developer/ForceCode/extension/popup.html), [popup.js](file:///Users/agastya_agarwal/Developer/ForceCode/extension/popup.js)):** Lightweight plain-JS MV3 extension (`52 KB`) with Obsidian Ember branding, minimal permissions (`activeTab`, `scripting`, ForceCode localhost + Codeforces problem hosts), zero cookie/password capture, explicit Cloudflare handoff if challenged, and commented hooks reserved for Phase 9.
- **Tests:**
  - Backend (`pytest -v`): `10 passed (10)` (including [test_statements.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/tests/test_statements.py)).
  - Frontend (`npm test`): `3` test files, `15 passed (15)` ([StatementWorkspace.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/StatementWorkspace.test.tsx), [WorkspaceEditor.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/WorkspaceEditor.test.tsx), [App.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/App.test.tsx)).
  - Production Build (`tsc -b && vite build`): Passed (`dist/` `2.4M`: `index-lB6UkFMD.js` `716.69 kB`, `codemirror-Cz1rXVS6.js` `528.81 kB`, `index-CkT_V43G.css` `67.09 kB`, plus bundled KaTeX fonts).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `238M` (Target: `< 500 MB`, `262 MB` headroom remaining)
  - `frontend/`: `185M` (`node_modules`: `182M`, `dist`: `2.4M`)
  - `backend/`: `52M` (`.venv`: `46M`, `forcecode.db`: `6.1M`)
  - `extension/`: `52K`
  - `.git/`: `1.1M`

## Phase 6 — Personalised Learning & Practice
- **Status:** Completed & Checkpointed (`dcc7f44`)
- **Dependencies Added:** None (`0` new npm/Python packages installed).
- **Implemented:**
  - **SQLite Private Learning Schema & Privacy Isolation ([db.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/db.py), [learning_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/learning_service.py), [learning.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/learning.py)):** Added `problem_notes`, `bookmarks`, `study_lists`, `study_list_items`, and `revision_items` scoped strictly by `owner_id` (`local_default`, `owner_scope: 'local_private'`), keeping personal notes, bookmarks, custom lists, and revisions isolated from public Codeforces handle lookups ahead of Phase 8 OIDC authentication.
  - **Verified Curated Study Plans ([curated_plans.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/data/curated_plans.py)):** Added all 16 pedagogical tracks (*Beginner CP*, *Implementation*, *Mathematics & Number Theory*, *Binary Search*, *Greedy*, *Two Pointers*, *Prefix Sums*, *Dynamic Programming*, *Graphs & Trees*, *Data Structures*, *Game Theory*, *Constructive Algorithms*, *Invariants & Monovariants*, *Road to 1200*, *Road to 1400*, *Road to 1600*) covering `102` distinct problems verified against `backend/forcecode.db` (`Mismatches: []`), ordered by pedagogical stage with explicit non-mastery disclaimers.
  - **Transparent Smart Recommendations ([recommendation_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/recommendation_service.py), [RecommendationsPanel.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/dashboard/RecommendationsPanel.tsx)):** Lightweight SQLite-based scoring across unfinished attempts, topic gaps, target-rating step-ups, and explicitly queued due revisions (never recommending unflagged solved problems as new practice), displaying clear per-problem explanations.
  - **Rich Workspace Notes, Bookmarks Page, Custom Lists & Revision Calendar ([NotesEditor.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/NotesEditor.tsx), [QuickLearningActions.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/QuickLearningActions.tsx), [BookmarksPage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/bookmarks/BookmarksPage.tsx), [StudyPlansPage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/studyPlans/StudyPlansPage.tsx), [RevisionPage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/revision/RevisionPage.tsx), [AddToListModal.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/components/AddToListModal.tsx)):** Upgraded Workspace Notes to support Markdown + `KaTeX` equations + code snippets + approach/mistakes/complexity fields + debounced autosave + last edited timestamps; added `/bookmarks` with search, categories, personal labels, and `localStorage` migration (`useBookmarks.ts`); added custom list creation, renaming, deletion, reordering, completion progress, and `Continue Practice`; added `/revision` queue and interactive month calendar.
- **Tests:**
  - Backend (`pytest -v`): `16 passed (16)` (including 6 new tests in [test_learning_and_recommendations.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/tests/test_learning_and_recommendations.py)).
  - Frontend (`npm test`): `4` test files, `19 passed (19)` (including 4 new tests in [LearningFeatures.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/LearningFeatures.test.tsx)).
  - Production Build (`tsc -b && vite build`): Passed in `1.80s` (`dist/` `2.5M`: `index-d4fKfGRg.js` `786.06 kB`, `codemirror-Cz1rXVS6.js` `528.81 kB`, `index--2LO9yxo.css` `71.37 kB`).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `239M` (Target: `< 500 MB`, `261 MB` headroom remaining)
  - `frontend/`: `185M` (`node_modules`: `182M`, `dist`: `2.5M`)
  - `backend/`: `53M` (`.venv`: `46M`, `forcecode.db`: `6.1M`)
  - `extension/`: `52K`
  - `.git/`: `1.3M`

## Phase 7 — Real Code Execution
- **Status:** Completed & Checkpointed (`a7f7d35`)
- **Dependencies Added:** None (`0` new npm/Python packages installed; reuses `httpx`).
- **Implemented:**
  - **Modular Execution Providers & Safe Fallback ([config.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/config.py), [execution_providers.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/execution_providers.py), [execution_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/execution_service.py), [execution.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/execution.py)):** Added `ExecutionProvider` interface with `Judge0Provider` (dynamically verifying `/languages`: `GCC 14.1.0`, `Python 3.14.0`/`3.13.2`, `JDK 17.0.6`, base64-safe I/O, `enable_network=false`, CPU/memory caps) and `WandboxProvider` (pinned `gcc-13.2.0`, `cpython-3.13.18`, `openjdk-jdk-21+35` with `public class Main` adaptation for `prog.java`). Infrastructure errors fail over cleanly without duplicating accepted `ReadTimeout` requests or falling back on user compile/runtime/TLE/WA errors.
  - **Security, Comparison Policy & Separate Run History ([db.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/db.py)):** Added `run_history` table (capped retention, never polluting `user_submissions`), origin checks (`403`), source/I/O size validation (`64 KB`, `<= 8` cases), concurrent semaphore throttling (`429`), and explicit `normalized` vs `exact` comparison (with `Execution Completed` status for unverified custom runs).
  - **Workspace Run Console, Shortcuts & Local Runs Tab ([CodeEditor.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/components/CodeEditor.tsx), [TestCaseConsole.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/TestCaseConsole.tsx), [RunHistoryPanel.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/RunHistoryPanel.tsx), [WorkspacePage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/WorkspacePage.tsx)):** Enabled **Run**, added `C++17`, `Cmd+Enter`/`Ctrl+Enter` shortcut, cancellation (`AbortController`), expandable compile diagnostics, side-by-side expected vs actual whitespace-preserved output, copy buttons, external sandbox & constructive-problem disclaimers, and the `Runs` history tab while keeping **Submit (Phase 9)** disabled.
- **Tests & Live Verification:**
  - Backend (`pytest -v`): `21 passed (21)` (including 4 new test groups in [test_execution.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/tests/test_execution.py)).
  - Frontend (`npm test`): `5` test files, `20 passed (20)` (including [ExecutionWorkspace.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/ExecutionWorkspace.test.tsx)).
  - Live Execution Verified via Vite Proxy (`http://127.0.0.1:5173/api/execute`): `C++20 (GCC 14.1.0)` multi-sample (`3 ms`, `3144 KB`), `Python (3.14.0)` (`1024 ms`), `Java (JDK 17.0.6)` (`62 ms`), Wrong Output, `C++17` Compilation Error, Python Runtime Error, and Infinite Loop TLE (`5087 ms`).
  - Production Build (`tsc -b && vite build`): Passed in `1.68s` (`dist/` = `2.5M`).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `240M` (Target: `< 500 MB`, `260 MB` headroom remaining)
  - `frontend/`: `185M`
  - `backend/`: `53M` (`forcecode.db`: `6.1M`)
  - `extension/`: `52K`
  - `.git/`: `1.6M`

## Phase 8 — Official Codeforces Authentication (OIDC)
- **Status:** Completed & Checkpointed (`63ad359`)
- **Dependencies Added:** `PyJWT` (`2.15.1`, `33 KB` wheel) and `python-dotenv` (`1.2.4`, `23 KB` wheel) in `backend/.venv`. Zero new npm dependencies added.
- **Implemented:**
  - **Environment Security & Config ([config.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/config.py), [.env.example](file:///Users/agastya_agarwal/Developer/ForceCode/backend/.env.example), [.gitignore](file:///Users/agastya_agarwal/Developer/ForceCode/.gitignore)):** Confirmed `backend/.env` is ignored and untracked by Git; loaded OIDC configuration strictly backend-side without logging or exposing credentials.
  - **OIDC Discovery, JWT Verification & Session Store ([db.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/db.py), [auth_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/auth_service.py), [auth.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/auth.py)):** Added `accounts`, `oauth_states`, and `auth_sessions` tables. Implemented Authorization Code flow against verified Codeforces OIDC discovery (`https://codeforces.com/.well-known/openid-configuration`), `PyJWT` `HS256` signature + `iss` + `aud` + `exp` + `iat` + `sub` + `nonce` verification, single-use `BEGIN IMMEDIATE` `consumed = 1` replay prevention, conditional PKCE `S256`, `HttpOnly` + `SameSite=Lax` + hashed session cookies, `X-CSRF-Token` validation on state-changing requests, explicit `401` on invalid/expired/revoked session cookies, and explicit conflict-safe local migration.
  - **Server-Side Ownership Enforcement ([learning.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/learning.py), [execution.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/execution.py), [main.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/main.py)):** Wired `resolve_owner_for_read` / `resolve_owner_for_write` across all notes, bookmarks, custom study lists, revisions, run history, and recommendations endpoints, ensuring verified accounts (`cf:<sub>`) stay strictly isolated from anonymous `local_default` and other verified users regardless of `?handle=`.
  - **Obsidian Ember Auth UI, Migration Dialog & Draft Isolation ([client.ts](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/api/client.ts), [useAuth.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/hooks/useAuth.tsx), [draftStorage.ts](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/utils/draftStorage.ts), [LocalDataMigrationModal.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/components/LocalDataMigrationModal.tsx), [Navbar.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/components/Navbar.tsx), [DashboardPage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/dashboard/DashboardPage.tsx), [WorkspacePage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/WorkspacePage.tsx), [NotesEditor.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/NotesEditor.tsx), [useBookmarks.ts](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/hooks/useBookmarks.ts)):** Added **Sign in with Codeforces**, verified avatar/handle/rating/rank badge + account dropdown + Logout (`X-CSRF-Token`), explicit migration confirmation modal covering SQLite records and owner-scoped `localStorage` code drafts, preserved clearly-labeled **Public Handle Lookup (Unverified)**, and kept official Codeforces **Submit** disabled until Phase 9.
- **Security & Regression Tests:**
  - Backend (`pytest -v`): `24 passed (24)` (including [test_auth_and_security.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/tests/test_auth_and_security.py) covering invalid/expired state, replay attack, nonce mismatch, expired token, bad HS256 signature, wrong issuer/audience, missing config, network failure, cancellation, `401` invalid/expired session, `403` missing/bad CSRF, logout revocation, cross-account isolation, and conflict-safe migration).
  - Frontend (`npm test`): `6` test files, `23 passed (23)` (including [AuthSession.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/AuthSession.test.tsx)).
  - Live Proxy Verification (`http://127.0.0.1:5173`): `/api/auth/session` returned HTTP `200` (`oidc_configured: true`, `can_submit_official: false`); `/api/auth/codeforces/login` returned HTTP `302` to `https://codeforces.com/oauth/authorize`; forged session cookie on `/api/notes` returned HTTP `401`.
  - Production Build (`tsc -b && vite build`): Passed in `2.46s` (`dist/assets/index-sDbhn1q1.js` `828.74 kB`, `codemirror-B8j1dUY5.js` `528.82 kB`, `index-C36KTgt0.css` `72.61 kB`).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `240M` (Target: `< 500 MB`, `260M` headroom remaining)
  - `frontend/`: `185M`
  - `backend/`: `53M` (`forcecode.db`: `6.1M`)
  - `extension/`: `52K`
  - `.git/`: `1.8M`

## Phase 9 — Official Codeforces Submissions & Historical Source Import
- **Status:** Completed (Awaiting Manual User Submission Verification & Phase 10 Approval)
- **Dependencies Added:** None (`0` new npm or Python packages installed; reuses HTTPX, PyJWT, CodeforcesClient, and existing Chrome MV3 extension).
- **Implemented:**
  - **Submission Intents & Private Source Store ([db.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/db.py), [config.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/config.py), [submission_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/submission_service.py), [submissions.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/submissions.py)):** Added `submission_intents` and `submission_sources` SQLite tables scoped strictly by authenticated `owner_id`, `FORCECODE_SUBMISSIONS_ENABLED` / `FORCECODE_ALLOW_LIVE_CONTEST_HANDOFF` toggles, duplicate intent guard (`409`), Gym (`gym/{id}/submit`), problemset, and live-contest routing, `acmsguru` rejection, exact browser capture vs user-confirmed candidate matching (`needs_confirmation`—never auto-binding code snapshots from timestamps alone), bounded `user.status` polling with automatic incremental profile sync upon terminal verdict, and private source import/deletion strictly matching verified handle.
  - **Private Provenance Enrichment ([analytics_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/analytics_service.py), [users.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/users.py), [auth.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/auth.py)):** Enabled `can_submit_official` for OIDC-verified sessions and attached `submission_sources` / `submission_intents` provenance strictly when an authenticated session views its own handle (`source_code: None` for public/mismatched lookups).
  - **ForceCode Companion MV3 Extension v0.2.1 ([manifest.json](file:///Users/agastya_agarwal/Developer/ForceCode/extension/manifest.json), [cf_submit_helper.js](file:///Users/agastya_agarwal/Developer/ForceCode/extension/cf_submit_helper.js), [background.js](file:///Users/agastya_agarwal/Developer/ForceCode/extension/background.js), [forcecode_bridge.js](file:///Users/agastya_agarwal/Developer/ForceCode/extension/forcecode_bridge.js), [popup.html](file:///Users/agastya_agarwal/Developer/ForceCode/extension/popup.html)):** Extended existing extension with minimal permissions (`activeTab`, `scripting`), zero cookie/password capture, pre-fill account verification blocking mismatches (`ACCOUNT_MISMATCH`) and logged-out CF sessions (`CF_SESSION_EXPIRED`), dynamic runtime `<select name="programTypeId">` inspection for `GNU C++17`, `GNU C++20`, `Python 3`, `PyPy 3`, and `Java`, auto-detection of post-submit redirects with one-click **Return to ForceCode**, and user-triggered per-`<ol class="linenums"> > li` line-preserving extraction of `<pre id="program-source-text">` (preserving indentation, tabs, blank lines, comments, and entities).
  - **Obsidian Ember Verdict Panel & Provenance UI ([OfficialVerdictPanel.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/OfficialVerdictPanel.tsx), [SubmissionDetailView.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/SubmissionDetailView.tsx), [CodeEditor.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/components/CodeEditor.tsx), [WorkspacePage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/WorkspacePage.tsx), [DashboardPage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/dashboard/DashboardPage.tsx), [useExtensionBridge.ts](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/hooks/useExtensionBridge.ts), [client.ts](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/api/client.ts)):** Enabled **Submit** for OIDC-verified users, added `PyPy 3` compiler selection, bounded backoff verdict polling (`In Queue`, `Testing`, terminal metrics, `Stop Tracking`), candidate confirmation picker, read-only CodeMirror viewer with horizontal/vertical scrolling and Word Wrap toggle, **Re-import Source** repair action for previously flattened imports, explicit `Confirm Load` guard before replacing editor drafts, and direct `?submission=<id>` inspection links from Dashboard Recent Submissions.
- **Security & Regression Tests:**
  - Backend (`pytest -v`): `28 passed (28)` (including [test_submissions_and_sources.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/tests/test_submissions_and_sources.py) covering auth `401`, CSRF `403`, duplicate intents `409`, account mismatches, Gym vs live contest vs acmsguru mapping, browser linkage validation, non-auto-bind candidates + explicit confirmation, rate-limit `503`, local cancel, cross-account source isolation, and multiline C++/Python/Java re-import fidelity).
  - Frontend (`npm test`): `7` test files, `27 passed (27)` (including [Phase9Submissions.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/Phase9Submissions.test.tsx)).
  - Production Build (`tsc -b && vite build`): Passed cleanly in `1.91s` (`dist/assets/index-6w6-lBL3.js` `853.01 kB`, `codemirror-B8j1dUY5.js` `528.82 kB`, `index-BLsA12kU.css` `72.77 kB`).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `241M` (Target: `< 500 MB`, `259M` headroom remaining)
  - `frontend/`: `185M`
  - `backend/`: `54M` (`forcecode.db`: `6.1M`)
  - `extension/`: `72K`
  - `.git/`: `2.0M`
