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
- **Status:** Completed (Awaiting Review & Phase 3 Approval)
- **Implemented:**
  - Created `backend/` with isolated Python `3.13.5` virtual environment (`backend/.venv`) and lean dependencies (`fastapi`, `uvicorn`, `httpx`, `pytest`).
  - Implemented SQLite schema (`contests`, `problems`, `problem_tags`, `sync_metadata`) using Python's built-in `sqlite3` ([db.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/db.py)).
  - Built async `CodeforcesClient` ([cf_client.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/cf_client.py)) enforcing `>= 2.05s` spacing between requests, `10s`/`30s` timeouts, exponential backoff retries on `429`/`5xx`/`Call limit exceeded`, and explicit error propagation (never substituting mock data on failure).
  - Built `sync_codeforces_catalog` ([sync_service.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/services/sync_service.py)) handling missing ratings (`NULL`), missing fields, and duplicate `(contestId, index)` entries cleanly.
  - Exposed REST endpoints ([problems.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/app/routers/problems.py)): `GET /api/health`, `POST /api/sync/problems`, `GET /api/problems`, `GET /api/problems/{problem_id}`, `GET /api/contests`, `GET /api/tags`.
- **Live API Sync Verification (`2026-12-10T08:21:48+00:00`):**
  - Imported **`11,565` problems** (`321` unrated, `0` duplicates skipped, `0` malformed skipped), **`2,176` contests**, and **`38` distinct tags** into `backend/forcecode.db`.
- **Tests:**
  - Backend (`pytest -v`): `6 passed (6)` ([test_cf_client.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/tests/test_cf_client.py), [test_sync_and_api.py](file:///Users/agastya_agarwal/Developer/ForceCode/backend/tests/test_sync_and_api.py)).
  - Frontend (`npm test`): `2` test files, `9 passed (9)`.
  - Frontend Production Build (`npm run build`): Passed (`dist/assets/index-C4kOwbl-.js` `362.29 kB`, `dist/assets/codemirror-Cz1rXVS6.js` `528.81 kB`, `dist/assets/index-CwSUF_5U.css` `33.74 kB`).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `228 MB` (Target: `< 500 MB`, `272 MB` headroom remaining)
  - `frontend/`: `175 MB` (`node_modules`: `174 MB`, `dist`: `920 KB`)
  - `backend/`: `52 MB` (`.venv`: `46 MB`, `forcecode.db`: `6.1 MB`)
  - `.git`: `596 KB`
