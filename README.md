# ForceCode

An independent competitive programming platform combining Codeforces problems with a clean, information-dense, LeetCode-inspired workspace.

## Architecture Overview

- **Frontend (`frontend/`)**: React + Vite + TypeScript + Tailwind CSS v4 + modular CodeMirror 6 IDE (Obsidian Ember dark & light themes).
- **Backend (`backend/`)**: Lightweight Python `3.13` + FastAPI + built-in `sqlite3` database (`forcecode.db`) for rate-limited Codeforces API synchronization (`<= 1 req / 2.05s`) and fast local problem/contest queries.
- **Optional Companion (`extension/`)**: Minimal Manifest V3 browser extension (planned in Phases 5 & 9) for user-triggered problem import and official Codeforces submission assistance.
- **Storage Target**: Strictly `< 500 MB` total local project footprint (currently `228 MB` with `11,565` cached problems).

## Current Status

- **Phase 0**: Architecture & Implementation Plan approved.
- **Phase 1**: Website foundation & visual design checkpointed (`8f6bddf`).
- **Phase 1.5**: Obsidian Ember UI redesign + CodeMirror 6 IDE + immutable submission snapshot viewer checkpointed (`3bc29c1`).
- **Phase 2**: Lightweight FastAPI + SQLite backend, rate-limited Codeforces API client, live sync of `problemset.problems` (`11,565` problems) & `contest.list` (`2,176` contests), and cached problem/contest/tag REST endpoints.

## Prerequisites

- **Node.js**: `v24.24.0 LTS` (or `>= 20.19` / `>= 22.12` LTS) & **npm** (`11.21.3`)
- **Python**: `3.13.5`

## Running Both Servers Locally

### 1. Backend API Server (Terminal 1)

First-time setup (already created if following Phase 2):

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
```

Start FastAPI with Uvicorn:

```bash
cd backend
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Backend endpoints available at `http://127.0.0.1:8000`:
- `GET /api/health` — Database & sync status
- `POST /api/sync/problems` — Sync real `contest.list` + `problemset.problems` from Codeforces into SQLite
- `GET /api/problems` — Search, filter (`min_rating`, `max_rating`, `include_unrated`, `tag`, `contest_id`), sort, and paginate cached problems
- `GET /api/problems/{problem_id}` — Single problem + contest details
- `GET /api/contests` — Cached contests
- `GET /api/tags` — Distinct tags with problem counts

### 2. Frontend Dev Server (Terminal 2)

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

## Running Tests & Production Build

```bash
# Backend tests
cd backend && .venv/bin/pytest -v

# Frontend tests & production build
cd frontend && npm test && npm run build
```
