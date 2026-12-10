# ForceCode Development Progress

## Phase 0 — Architecture & Planning
- **Status:** Completed & Approved
- **Key Decisions:**
  - Confirmed live Codeforces OIDC endpoints via `https://codeforces.com/.well-known/openid-configuration` (`authorization_endpoint`, `token_endpoint`, `HS256` `id_token`, `client_secret_post`, claims: `sub`, `handle`, `avatar`, `rating`).
  - Planned compliant user-triggered problem statement rendering (`DOMPurify` + `KaTeX`) with external Codeforces links as fallback.
  - Added Pre-Phase 7 execution provider verification gate (noting Piston public API became whitelist-only Feb 15, 2026; Wandbox and Judge0 CE RapidAPI remain viable).
  - Enforced `< 500 MB` total project storage budget with per-phase `du -sh` audits.

## Phase 1 — Website Foundation & Visual Design
- **Status:** Completed & Checkpointed (`8f6bddf`)
- **Disk Usage:** `159 MB` total.

## Phase 1.5 — Obsidian Ember UI & Workspace IDE Upgrade
- **Status:** Completed & Checkpointed (`3bc29c1`)
- **Tests:** `2` frontend test files, `9 passed (9)`.
- **Disk Usage:** `176 MB` total.

## Phase 2 — Real Codeforces API Integration
- **Status:** Completed & Checkpointed (`b78f2c1`)
- **Live Sync:** `11,565` problems (`321` unrated), `2,176` contests, `38` distinct tags in `backend/forcecode.db` (`6.1 MB`).
- **Tests:** `6 passed (6)` (`pytest -v`).
- **Disk Usage:** `228 MB` total.

## Phase 3 — Real Problem Bank & Filters
- **Status:** Completed (Awaiting Review & Phase 4 Approval)
- **Implemented:**
  - **Backend Extensions ([main.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/main.py), [problems.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/problems.py)):** Multi-tag `AND`/`OR` filtering, `only_unrated`, 7 sort orders (`solved_desc`, `solved_asc`, `rating_asc`, `rating_desc`, `name_asc`, `newest`, `oldest`), contest search, and `asyncio.Lock` sync concurrency guard (`409` on overlapping syncs) while preserving cached SQLite records on failure.
  - **Vite Proxy & Typed API Client ([vite.config.ts](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/vite.config.ts), [client.ts](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/api/client.ts)):** Proxies `/api` to `http://127.0.0.1:8000` with `AbortController` request cancellation and explicit `ApiError` handling.
  - **Real Problem Bank ([ProblemsPage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/problems/ProblemsPage.tsx), [ContestFilter.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/components/ContestFilter.tsx), [useBookmarks.ts](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/hooks/useBookmarks.ts)):** Replaced sample problem list with paginated (`25`/`50`/`100`) live queries over `11,565` problems, debounced search, multi-tag AND/OR toggles, difficulty tiers, 100-pt exact rating, min/max rating, unrated controls, contest search, Hide Tags toggle, persistent local bookmarks, backend sync status/controls, disabled Phase 4 user-status filter, and URL query persistence across navigation.
  - **Workspace Metadata Integration ([WorkspacePage.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/features/workspace/WorkspacePage.tsx)):** Loads real problem metadata (`GET /api/problems/{id}`), displays honest unavailable-statement state + official Codeforces link without fabricating descriptions or test cases, and preserves CodeMirror 6 editing + autosave + demonstration submissions.
- **Tests:**
  - Frontend (`npm test`): `2` test files, `10 passed (10)` ([App.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/App.test.tsx), [WorkspaceEditor.test.tsx](file:///Users/agastya_agarwal/Developer/ForceCode/frontend/src/test/WorkspaceEditor.test.tsx)).
  - Backend (`pytest -v`): `6 passed (6)`.
  - Production Build (`npm run build`): Passed (`dist/assets/index-BusUfJsf.js` `386.12 kB`, `dist/assets/codemirror-Cz1rXVS6.js` `528.81 kB`, `dist/assets/index-BAXEjS-U.css` `33.00 kB`).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `228 MB` (Target: `< 500 MB`, `272 MB` headroom remaining)
  - `frontend/`: `175 MB` (`node_modules`: `174 MB`, `dist`: `944 KB`)
  - `backend/`: `52 MB` (`.venv`: `46 MB`, `forcecode.db`: `6.1 MB`)
  - `.git`: `696 KB`
