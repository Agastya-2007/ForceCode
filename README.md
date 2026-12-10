# ForceCode

An independent competitive programming platform combining Codeforces problems with a clean, information-dense, LeetCode-inspired workspace.

## Architecture Overview

- **Frontend (`frontend/`)**: React + Vite + TypeScript + Tailwind CSS v4 + modular CodeMirror 6 IDE (Obsidian Ember dark & light themes).
- **Backend (`backend/`)**: Lightweight Python `3.13` + FastAPI + built-in `sqlite3` database (`forcecode.db`) for rate-limited Codeforces API synchronization (`<= 1 req / 2.05s`), SQLite problem/user caching, and real analytics computation.
- **Optional Companion (`extension/`)**: Minimal Manifest V3 browser extension (planned in Phases 5 & 9) for user-triggered problem import and official Codeforces submission assistance.
- **Storage Target**: Strictly `< 500 MB` total local project footprint (currently `228 MB` with `11,565` cached problems + synced user telemetry).

## Current Status

- **Phase 0**: Architecture & Implementation Plan approved.
- **Phase 1**: Website foundation & visual design checkpointed (`8f6bddf`).
- **Phase 1.5**: Obsidian Ember UI redesign + CodeMirror 6 IDE + immutable submission snapshot viewer checkpointed (`3bc29c1`).
- **Phase 2**: Lightweight FastAPI + SQLite backend, rate-limited Codeforces API client, live sync of `11,565` problems & `2,176` contests checkpointed (`b78f2c1`).
- **Phase 3**: Real Problem Bank & Filters checkpointed (`88b68d9`).
- **Phase 4**: User Dashboard & Analytics — real Codeforces handle lookup (`Agastya_Agarwal` verified live), incremental & full submission sync, real rating history graph, 365-day activity heatmap & streaks, topic/difficulty analytics, personal problem bank status filters & attempt counts, and real submission history in Workspace.

## Prerequisites

- **Node.js**: `v24.24.0 LTS` (or `>= 20.19` / `>= 22.12` LTS) & **npm** (`11.21.3`)
- **Python**: `3.13.5`

## Running Both Servers Locally

### 1. Backend API Server (Terminal 1)

```bash
cd backend
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Backend endpoints available at `http://127.0.0.1:8000`:
- `GET /api/health` — Database, cached counts, and sync status
- `POST /api/sync/problems` — Sync real `contest.list` + `problemset.problems` into SQLite
- `GET /api/problems` — Search, multi-tag (`and`/`or`), rating filters, personal `handle` + `user_status`, 7 sort modes, and pagination
- `GET /api/problems/{problem_id}` — Single problem + contest details + optional personal status/attempts
- `GET /api/contests` & `GET /api/tags` — Cached contests and tag frequency counts
- `POST /api/users/{handle}/sync` — Incremental or full sync of `user.info`, `user.rating`, and `user.status`
- `GET /api/users/{handle}/dashboard` — Real profile, KPIs, rating history, 365-day heatmap, streaks, topic/difficulty stats, and recent submissions
- `GET /api/users/{handle}/submissions` — Filtered user submissions (metadata only; historical source code is never fabricated)

### 2. Frontend Dev Server (Terminal 2)

```bash
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

*(Vite proxies `/api/*` automatically to `http://127.0.0.1:8000`.)*

## Running Tests & Production Build

```bash
# Backend tests
cd backend && .venv/bin/pytest -v

# Frontend tests & production build
cd frontend && npm test && npm run build
```
