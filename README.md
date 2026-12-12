# ForceCode

An independent competitive programming platform combining Codeforces problems with a clean, information-dense, LeetCode-inspired workspace.

## Architecture Overview

- **Frontend (`frontend/`)**: React + Vite + TypeScript + Tailwind CSS v4 + modular CodeMirror 6 IDE (Obsidian Ember dark & light themes).
- **Backend (`backend/`)**: Lightweight Python `3.13` + FastAPI + built-in `sqlite3` database (`forcecode.db`) for rate-limited Codeforces API synchronization (`<= 1 req / 2.05s`), SQLite problem/user caching, and real analytics computation.
- **Optional Companion (`extension/`)**: Minimal Manifest V3 browser extension (`ForceCode Companion`, `52 KB`, plain JavaScript + Obsidian Ember popup) for one-click user-triggered statement importing from Codeforces, with reserved hooks for future Phase 9 submission assistance.
- **Storage Target**: Strictly `< 500 MB` total local project footprint (currently `240 MB` including `11,565` cached problems, synced user telemetry, Phase 6 learning data, Phase 7 remote execution history, KaTeX, DOMPurify, and extension assets).

## Current Status

- **Phase 0**: Architecture & Implementation Plan approved.
- **Phase 1**: Website foundation & visual design checkpointed (`8f6bddf`).
- **Phase 1.5**: Obsidian Ember UI redesign + CodeMirror 6 IDE + immutable submission snapshot viewer checkpointed (`3bc29c1`).
- **Phase 2**: Lightweight FastAPI + SQLite backend, rate-limited Codeforces API client, live sync of `11,565` problems & `2,176` contests checkpointed (`b78f2c1`).
- **Phase 3**: Real Problem Bank & Filters checkpointed (`88b68d9`).
- **Phase 4**: User Dashboard & Analytics checkpointed (`a98009c`).
- **Phase 5**: Integrated Problem Statements checkpointed (`76bfb18`).
- **Phase 6**: Personalised Learning & Practice checkpointed (`dcc7f44`).
- **Phase 7**: Real Code Execution checkpointed (`a7f7d35`).
- **Phase 8**: Official Codeforces Authentication checkpointed (`63ad359`).
- **Phase 9**: Official Codeforces Submissions & Historical Source Import — User-confirmed browser-assisted submission workflow via `ForceCode Companion` (v0.2.0, zero cookie/password capture, browser account verification, dynamic live compiler inspection for `GNU C++17`, `GNU C++20`, `Python 3`, `PyPy 3`, `Java`, automatic post-submit ID detection with "Return to ForceCode"), rate-limited `user.status` live verdict tracking (`Awaiting confirmation`, `In Queue`, `Testing`, terminal verdicts), strict provenance distinction (`ForceCode Handoff Snapshot` vs `User-Confirmed Association` vs `Imported Official Source Code`) with explicit confirmation before overwriting editor drafts, automatic analytics/progress refresh, and private owner-isolated historical source import.

## Prerequisites

- **Node.js**: `v24.24.0 LTS` (or `>= 20.19` / `>= 22.12` LTS) & **npm** (`11.21.3`)
- **Python**: `3.13.5`

## Running Both Servers Locally

### 1. Backend API Server (Terminal 1)

```bash
cd backend
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

> **Required Network Access:** The FastAPI process must run in an environment with outbound DNS and HTTPS access to `https://codeforces.com/api` (never inside a network-restricted sandbox). If `uvicorn` runs without outbound network/DNS resolution, browser requests to `POST /api/users/{handle}/sync` or `POST /api/sync/problems` will fail with a DNS/connection error (`Could not resolve or reach codeforces.com`), while `127.0.0.1:8000` still serves previously cached SQLite data.

Backend endpoints available at `http://127.0.0.1:8000`:
- `GET /api/health` — Database, cached counts, and sync status
- `POST /api/sync/problems` — Sync real `contest.list` + `problemset.problems` into SQLite
- `GET /api/problems` — Search, multi-tag (`and`/`or`), rating filters, personal `handle` + `user_status`, 7 sort modes, and pagination
- `GET /api/problems/{problem_id}` — Single problem + contest details + optional personal status/attempts
- `GET /api/contests` & `GET /api/tags` — Cached contests and tag frequency counts
- `POST /api/users/{handle}/sync` — Incremental or full sync of `user.info`, `user.rating`, and `user.status`
- `GET /api/users/{handle}/dashboard` — Real profile, KPIs, rating history, 365-day heatmap, streaks, topic/difficulty stats, and recent submissions
- `GET /api/users/{handle}/submissions` — Filtered user submissions (metadata only; historical source code is never fabricated)
- `GET /api/statements/stats` — Cached statement count and SQLite statement storage size (`cached_count`, `total_bytes`)
- `GET / POST / DELETE /api/problems/{problem_id}/statement` — Retrieve, store (origin-checked), or delete locally cached problem statements
- `POST /api/import/companion` — Competitive Companion JSON payload import into the local statement cache
- `GET / PUT / DELETE /api/notes/{problem_id}` — Private local Markdown/KaTeX/code notes (isolated from public handle lookups)
- `GET / PUT / DELETE /api/bookmarks` & `POST /api/bookmarks/migrate` — Private bookmarks with categories, personal labels, and `localStorage` migration
- `GET /api/study-plans` — 16 curated pedagogical Codeforces study plans enriched from SQLite
- `GET / POST / PATCH / DELETE /api/lists` & `POST / DELETE / PUT reorder` — Custom practice sheets with problem ordering & progress
- `GET / PUT / DELETE /api/revisions` & `POST /api/revisions/{problem_id}/complete` — Spaced revision queue & calendar counts
- `GET /api/recommendations` — Transparent practice recommendations based on rating, unfinished attempts, topic gaps, and due revisions
- `GET /api/execute/runtimes` — Live verified compiler versions, sandbox resource caps, and privacy/judge scope notices
- `POST /api/execute` — Origin-verified remote sandbox execution (`C++17`, `C++20`, `Python 3`, `Java`) with automated infrastructure fallback & output comparison
- `GET / DELETE /api/execute/history/{problem_id}` — Local sandbox run history (distinct from official Codeforces submissions)
- `GET /api/auth/session` — Current ForceCode OIDC session status, verified Codeforces account metadata, CSRF token, pending migration summary, and Phase 9 capability flags (`can_submit_official: false`)
- `GET /api/auth/codeforces/login` — Initiates Official Codeforces OIDC Authorization Code flow with single-use `state`/`nonce` (and PKCE `S256` if advertised)
- `GET /api/auth/codeforces/callback` — Registered OAuth callback (`http://127.0.0.1:5173/api/auth/codeforces/callback`), verifies `HS256` `id_token`, creates `HttpOnly` session cookie
- `POST /api/auth/logout` & `POST /api/auth/migrate` — CSRF-protected session revocation and explicit conflict-safe migration of `local_default` notes, bookmarks, custom lists, revisions, and run history into the verified `cf:<sub>` account
- `GET / POST /api/submissions/intents` & `POST /api/submissions/intents/{id}/(browser-link|track|confirm|cancel)` — Authenticated, CSRF-protected submission intents, browser-exact vs user-confirmed ID linkage (never heuristic auto-binding), bounded official `user.status` verdict tracking, and automatic profile sync
- `GET / POST / DELETE /api/submissions/sources` — Private per-account storage for user-authorized official Codeforces source code imports (`owner_id`-scoped)

### Configuring Official Codeforces OIDC Credentials

Store your registered application credentials in `backend/.env` (untracked and ignored by Git; copy [backend/.env.example](file:///Users/agastya_agarwal/Developer/ForceCode/backend/.env.example)):

- `FORCECODE_CF_CLIENT_ID`
- `FORCECODE_CF_CLIENT_SECRET`
- `FORCECODE_CF_REDIRECT_URI=http://127.0.0.1:5173/api/auth/codeforces/callback`

Restart FastAPI after updating `backend/.env`. Never expose client secrets or session tokens in frontend code or logs.

### 2. Frontend Dev Server (Terminal 2)

```bash
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

*(Vite proxies `/api/*` automatically to `http://127.0.0.1:8000`.)*

### 3. ForceCode Companion Browser Extension (Chrome / Edge / Brave / Arc)

1. Ensure both local servers above are running (`http://127.0.0.1:8000` and `http://127.0.0.1:5173`).
2. Open `chrome://extensions` in your Chromium-based browser.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the `extension/` folder inside this repository (`ForceCode/extension`).
5. Reload your ForceCode tab at `http://127.0.0.1:5173`. Workspace will detect the extension automatically and display **Load Statement via Extension**.

> Note: Codeforces protects problem pages behind Cloudflare/anti-bot checks. If a check appears during import, the extension focuses that Codeforces tab so you can complete the verification yourself in the browser, then click **Send to ForceCode** in the popup. ForceCode never bypasses Cloudflare, never stores cookies/passwords, and excludes `/group/` and `/mashup/` pages from shared caching.

## Running Tests & Production Build

```bash
# Backend tests
cd backend && .venv/bin/pytest -v

# Frontend tests & production build
cd frontend && npm test && npm run build
```
