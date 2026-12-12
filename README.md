# ForceCode

**ForceCode** is an independent competitive programming platform that combines the full **Codeforces problem archive (11,565+ problems)** and official **Codeforces OpenID Connect** authentication with a LeetCode-inspired **Obsidian Ember** split-screen IDE, remote sandbox execution, personalized study analytics, and a Manifest V3 browser companion extension.

---

## Key Features

### Problem Bank & Interactive Discovery
- **Official Codeforces Catalog (`11,565` problems, `2,176+` contests):** Rate-limited synchronization via `problemset.problems` and `contest.list` stored locally in WAL SQLite (or Neon PostgreSQL in cloud mode).
- **Server-Side Filtering & Pagination:** Debounced search by ID or title, multi-tag **AND / OR** filtering, min/max & 100-point rating steps, contest filter, solved/attempted/unsolved status filter, **Hide Tags** spoiler protection, and 7 sort orders (`25` / `50` / `100` per page).
- **Interactive DSA Skill Tree (`/skills`):** Explorable 14-topic prerequisite graph (*Implementation*, *Mathematics*, *Number Theory*, *Prefix Sums*, *Two Pointers*, *Binary Search*, *Greedy*, *Constructive*, *Graphs*, *Trees*, *Data Structures*, *Dynamic Programming*, *Game Theory*, *Invariants*) linking directly to curated study ladders and unattempted recommendations without false "mastery" claims.
- **Global Command Palette (`⌘K` / `Ctrl+K`):** Instant search across problems, pages, study plans, bookmarks, personal notes, recent submissions, and workspace actions.

### Coding Workspace (`/workspace/:problemId`)
- **CodeMirror 6 IDE:** Syntax highlighting and intelligent indentation for **C++20 / C++17**, **Python 3 / PyPy 3**, and **Java**, auto-closing brackets/quotes, `Tab` / `Shift+Tab`, `Cmd+/` line comments, code folding, configurable indent (`2`/`4` spaces) and font size (`12px–16px`), plus per-account & per-problem `localStorage` autosave.
- **Focus & Zen Modes + Practice Timer:** Full-screen distraction-free **Focus Mode** (`⌘⇧F`), full-width **Zen Editor**, stopwatch / countdown goals (`25m` / `45m`), keyboard shortcut cheatsheet (`?`), and Obsidian Dark / Light themes.
- **Integrated Problem Viewer (`Phase 5`):** KaTeX mathematical rendering, DOMPurify HTML sanitization, multi-sample test case extraction, and exact/normalized whitespace comparison.
- **Remote Sandboxed Code Execution (`Phase 7`):** Modular execution provider interface using **Judge0 CE** (primary) and **Wandbox** (automatic fallback on infrastructure failures) with compilation diagnostics, runtime metrics, custom test cases, run history, and strict host-machine isolation.
- **User-Confirmed Official Submissions & Source Import (`Phase 9`):** With OIDC login and **ForceCode Companion (v0.2.1)**, opens the Codeforces submit page, verifies browser handle matches your OIDC identity, pre-fills code & compiler, detects post-submit submission IDs, tracks live verdicts via `user.status`, and imports your own formatted historical source code into a read-only CodeMirror viewer.

### Analytics, Learning & Gamification
- **Performance Dashboard (`/dashboard`):** Rating history SVG graph, 365-day activity heatmap, streaks, topic & difficulty breakdowns, personalized next-problem recommendations, and local deduplicated **ForceCode XP / Practice Goals / Milestones** (tracked separately from official Codeforces ratings).
- **Personal Learning Suite:** Markdown + KaTeX problem notes, categorized bookmarks (`/bookmarks`), 16 curated topic/rating study ladders + reorderable custom sheets (`/study-plans`), and a spaced-repetition revision queue (`/revision`).

---

## Architecture Overview

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Frontend SPA (React 19 + TypeScript + Vite + Tailwind CSS v4)           │
│ • Route-level lazy chunks (CodeMirror 6, KaTeX, Dashboard, Skill Tree)  │
│ • Cmd+K Palette · Focus/Zen IDE · Optional Manifest V3 Extension Bridge │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ HTTPS / Vite Proxy (/api/*)
┌───────────────────────────────▼─────────────────────────────────────────┐
│ Backend API (Python 3.13 + FastAPI ASGI)                                │
│ • OIDC Auth (PyJWT HS256, PKCE, fc_oauth_bind + HttpOnly + CSRF)        │
│ • Cross-engine DB Layer (backend/app/db.py)                             │
│   ├─ Local Development: SQLite WAL (backend/forcecode.db)               │
│   └─ Zero-Cost Cloud:   Neon Free PostgreSQL (psycopg3 TLS)             │
│ • Security & Quota Middleware (CSP, HSTS, log redaction, exec quotas)   │
└──────────┬──────────────────────────────┬───────────────────────────────┘
           │                              │
           ▼                              ▼
  Codeforces Official APIs       Remote Execution Sandboxes
  • api/problemset.problems      • Judge0 CE (Primary)
  • api/user.info / .status      • Wandbox API (Fallback)
  • OIDC Authorization Code
```

### Technology Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, CodeMirror 6, KaTeX, DOMPurify, Lucide React |
| **Backend** | Python 3.13, FastAPI, Uvicorn, HTTPX, PyJWT, `python-dotenv`, `psycopg[binary]` |
| **Database** | Built-in `sqlite3` (WAL mode locally) + optional PostgreSQL (`Neon` free tier in cloud) |
| **Extension** | Chrome Manifest V3 (`activeTab`, `scripting` minimal permissions, zero cookies/passwords stored) |
| **Testing & CI** | Vitest + Testing Library (`31` tests), Pytest (`35` tests), GitHub Actions CI |

---

## Local Installation & Quick Start

### Prerequisites
- **Node.js** `24.24.0 LTS` (or `>= 20.19` LTS) & **npm**
- **Python** `3.13+`

### 1. Backend Setup (Terminal 1)

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
# Optional for OAuth login: set FORCECODE_CF_CLIENT_ID and FORCECODE_CF_CLIENT_SECRET in backend/.env
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

> **Outbound Network Note:** Ensure the FastAPI process has normal outbound DNS/HTTPS access to `https://codeforces.com/api`, `https://ce.judge0.com`, and `https://wandbox.org/api`. Offline/sandboxed execution cannot sync live Codeforces updates, though previously cached SQLite data still loads locally.

### 2. Frontend Setup (Terminal 2)

```bash
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

Open **`http://127.0.0.1:5173`** (Vite automatically proxies `/api/*` to `http://127.0.0.1:8000`).

### 3. Optional Companion Browser Extension (Chrome / Edge / Brave / Arc)

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `extension/`.
3. Reload `http://127.0.0.1:5173` — the Coding Workspace automatically connects to `ForceCode Companion v0.2.1`.

### 4. Environment Configuration Template

See [`backend/.env.example`](backend/.env.example) for all configuration flags (`FORCECODE_APP_ENV`, `FORCECODE_DATABASE_URL`, Codeforces OIDC credentials, execution quotas, and production multi-user hardening defaults). **Never commit `backend/.env` or `backend/forcecode.db`.**

---

## Zero-Cost Cloud Deployment (GitHub + Vercel Hobby + Neon Free PostgreSQL)

Full feasibility evaluation, production hardening checklist, and step-by-step zero-cost deployment instructions for **Vercel Hobby (`$0`) + Neon Free PostgreSQL (`$0`, `1 GB` limit)** live in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) and [`vercel.json`](vercel.json) + [`api/index.py`](api/index.py).

Key production notes:
- Rotate `FORCECODE_CF_CLIENT_SECRET` before publishing and register `https://<your-vercel-domain>/api/auth/codeforces/callback` in Codeforces OAuth settings.
- In production (`FORCECODE_APP_ENV=production`), ForceCode automatically disables shared anonymous server persistence (`HTTP 401` without OIDC login), disables anonymous remote code runs, disables shared statement redistribution (`FORCECODE_ALLOW_PUBLIC_STATEMENT_CACHE=false`), enforces `Secure` `HttpOnly` cookies, and attaches strict CSP + HSTS headers.
- Add live UI screenshots to `docs/screenshots/` once verified on your live Vercel deployment URL.

---

## Testing, Production Build & Storage Budget

```bash
# Backend test suite (35 tests: API, OIDC security, multi-user isolation, execution, Postgres SQL translator)
cd backend && .venv/bin/pytest -v

# Frontend test suite (31 tests across 8 files) + production bundle build
cd frontend && npm test && npm run build

# Backup / restore / clean schema CLI
cd backend && .venv/bin/python scripts/backup_db.py --help
```

- **Local Project Footprint:** `254 MB` total (including `node_modules`, `.venv`, `frontend/dist`, `11,565`-problem SQLite DB, and `.git`) — strictly within the `500 MB` budget.
- **Phase History:** Detailed technical logs across Phases 0–10 live in [`docs/PROGRESS.md`](docs/PROGRESS.md).
