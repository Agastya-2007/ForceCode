<p align="center">
  <img src="docs/assets/forcecode-banner.svg" alt="ForceCode — Competitive programming, reimagined." width="100%" />
</p>

<p align="center">
  <img src="docs/assets/badge-frontend.svg" alt="React 19 and TypeScript" />
  <img src="docs/assets/badge-backend.svg" alt="FastAPI and Python 3.13" />
  <img src="docs/assets/badge-editor.svg" alt="CodeMirror 6" />
  <img src="docs/assets/badge-db.svg" alt="SQLite WAL" />
  <img src="docs/assets/badge-pytest.svg" alt="Backend Tests: 35 passed" />
  <img src="docs/assets/badge-vitest.svg" alt="Frontend Tests: 31 passed" />
</p>

---

ForceCode is an independent competitive programming and DSA practice platform powered by Codeforces.

Practicing algorithmic problem solving often means juggling fragmented browser tabs — searching archives in one window, coding in another, checking ratings elsewhere, and losing track of mistakes and revision notes along the way. ForceCode brings problem discovery, a split-screen editor, remote test execution, verified submission tracking, structured study plans, and performance analytics together inside a focused, dark-first workspace while always keeping your Codeforces account in your control.

> *ForceCode is an independent project and is not officially affiliated with or endorsed by Codeforces.*

---

## Features

### Problem Bank & Advanced Filters
Browse and filter more than 11,500 Codeforces problems synced from the official API with server-side pagination (`25`, `50`, or `100` per page). Search by problem ID or title, combine multiple topic tags with `AND` / `OR` logic, filter by minimum/maximum rating or 100-point increments, isolate solved, attempted, or unsolved problems, sort across seven criteria, and toggle **Hide Tags** to avoid spoilers while solving.

### Integrated Coding Workspace
Work in a resizable split-screen environment pairing problem descriptions on the left with a CodeMirror 6 editor on the right. Includes syntax highlighting for C++17, C++20, Python 3, PyPy 3, and Java, configurable `2` or `4` space indentation, `12px–16px` font scaling, auto-closing brackets and quotes, code folding, `Cmd+/` line comments, and automatic per-problem draft saving. Problem statements imported through the companion extension render crisp KaTeX mathematics alongside sanitized HTML and extracted sample test cases.

### Codeforces Account Integration
Sign in securely through official **Codeforces OpenID Connect** without ever sharing passwords or browser session cookies. You can also explore public statistics using **Public Handle Lookup**, clearly separated from verified sessions so personal notes, custom sheets, and private source imports stay strictly isolated per account.

### Code Execution & Official Submissions
Test solutions locally against extracted sample inputs or custom test cases using remote sandboxed execution (**Judge0 CE** primary with **Wandbox** automatic infrastructure fallback), complete with exact or whitespace-normalized output comparison, compilation diagnostics, and local run history. Verified users with the ForceCode Companion extension can launch the official Codeforces submit page pre-filled with their chosen code and compiler, review and confirm submission directly on Codeforces, track live verdicts (`In Queue`, `Testing`, terminal results), and import their own formatted historical submission code into a read-only CodeMirror viewer.

### Personalised Performance Analytics
Track real Codeforces progress in one dashboard: current and peak rating, solved and attempted counts, interactive rating history charts, a 365-day activity heatmap, daily streaks, topic and difficulty breakdowns, recent submissions, and transparent next-problem recommendations tailored to your rating and attempted problems.

### Bookmarks, Notes & Revision Tools
Write Markdown, complexity notes, mistake logs, code snippets, and KaTeX formulas directly alongside each problem with autosave and timestamps. Organize problems with categorized and labeled bookmarks, and schedule targeted follow-ups in a dedicated spaced-repetition revision queue (`solved with hints`, `difficult`, `retry needed`, and completion dates).

### Interactive DSA Skill Tree
Explore 14 connected competitive programming topics — including *Implementation*, *Mathematics*, *Number Theory*, *Prefix Sums*, *Two Pointers*, *Binary Search*, *Greedy*, *Constructive Algorithms*, *Graphs*, *Trees*, *Data Structures*, *Dynamic Programming*, *Game Theory*, and *Invariants* — with pan-and-zoom navigation, prerequisite links, study ladder connections, and recommended practice problems without artificial mastery claims.

### Curated Study Plans
Follow 16 structured study ladders verified against real Codeforces problems — spanning foundational competitive programming, core algorithmic topics, and rating tracks (*Road to 1200*, *Road to 1400*, *Road to 1600*) — alongside custom study sheets you can create, edit, and reorder freely.

### XP, Achievements & Daily Goals
Build steady practice momentum with an independent local XP, level, milestone, and daily/weekly goal tracker. Experience points award strictly once per verified solve, note, or review so repetitive submissions never inflate progress.

### Focus Mode & Keyboard Shortcuts
Eliminate distractions on demand:
- `Cmd+K` / `Ctrl+K` — Global Command Palette searching problems, pages, study plans, bookmarks, notes, and recent submissions
- `Cmd+Shift+F` / `Ctrl+Shift+F` — Full-screen **Focus Mode** hiding navigation chrome without touching editor drafts
- **Zen Editor** — Expands the editor full width while keeping built-in stopwatch or `25m` / `45m` practice timers accessible
- `Cmd+Enter` / `Ctrl+Enter` — Run sample or custom test cases
- `?` — Open the interactive workspace keyboard shortcut reference

---

## Product Screenshots

Screenshots for this repository belong in [`docs/screenshots/`](docs/screenshots/) at a consistent **`1440 × 900`** resolution. Add the five captures listed below (see [`docs/screenshots/README.md`](docs/screenshots/README.md) for capture routes), then enable their image tags here:

| View | Capture Path | Recommended Size | Description |
| --- | --- | --- | --- |
| Homepage | `docs/screenshots/homepage.png` | `1440 × 900` | Obsidian Ember hero, animated ambient canvas, and feature showcase |
| Problem Bank | `docs/screenshots/problem-bank.png` | `1440 × 900` | Multi-tag / rating filters, spoiler-free tag toggle, and problem table |
| Coding Workspace | `docs/screenshots/coding-workspace.png` | `1440 × 900` | Split-screen statement viewer, CodeMirror 6 editor, and sample test console |
| Personal Dashboard | `docs/screenshots/personal-dashboard.png` | `1440 × 900` | Rating history graph, activity heatmap, analytics, and XP goals |
| Interactive Skill Tree | `docs/screenshots/skill-tree.png` | `1440 × 900` | Connected 14-topic graph with prerequisite links and problem recommendations |

---

## Technology Stack

| Layer | Technologies | Purpose |
| --- | --- | --- |
| **Frontend UI** | React 19, TypeScript, Vite, Tailwind CSS v4 | Component architecture, routing, theme system, and responsive Obsidian Ember interface |
| **Code Editor & Math** | CodeMirror 6, KaTeX, DOMPurify | Syntax highlighting, indentation, code folding, mathematical typesetting, and safe HTML rendering |
| **Backend API** | Python 3.13, FastAPI, Uvicorn, HTTPX, PyJWT | Rate-limited Codeforces API integration, OIDC token verification, sandbox orchestration, and REST endpoints |
| **Database** | SQLite (WAL mode) | Local persistence for synced catalog, analytics cache, notes, bookmarks, study lists, and run history |
| **Browser Extension** | Chrome Manifest V3, JavaScript | User-triggered statement import, submission form pre-fill with handle check, and historical source import |
| **Testing** | Pytest, Vitest, Testing Library | Backend security/API suite and frontend UI/workspace regression testing |

---

## System Architecture

```text
+-----------------------------------------------------------------------------+
|  Frontend SPA (React 19 + Vite + TypeScript + CodeMirror 6 + KaTeX)         |
|  - Route-split pages: Problem Bank, Dashboard, Skill Tree, Study Plans,     |
|    Bookmarks, Revision Queue, and Split-Screen Coding Workspace             |
|  - Global Cmd+K Command Palette & Optional MV3 Extension Bridge             |
+-------------------------------------+---------------------------------------+
                                      | Local API Proxy (/api/*)
+-------------------------------------v---------------------------------------+
|  FastAPI Backend (Python 3.13)                                              |
|  - Auth & Isolation: Official Codeforces OIDC + HttpOnly + CSRF protection  |
|  - Data Layer: Built-in SQLite (WAL mode) keeping private data per account  |
|  - Guardrails: Security headers, payload caps, execution quotas, redaction  |
+----------+--------------------------+--------------------------+------------+
           |                          |                          |
           v                          v                          v
  Codeforces Official APIs    Codeforces OIDC Provider    Remote Code Sandboxes
  - problemset.problems       - Discovery metadata        - Judge0 CE (Primary)
  - contest.list              - Authorization Code + JWT  - Wandbox (Fallback)
  - user.info / .rating       - Verified handle & sub
  - user.status
```

---

## Local Installation

### Prerequisites
- **Node.js** `24.24.0 LTS` (or any Node.js `>= 20.19` LTS) and **npm**
- **Python** `3.13` or newer

### 1. Clone and Configure the Backend

```bash
git clone https://github.com/Agastya-2007/ForceCode.git
cd ForceCode/backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
```

Start the FastAPI server from an environment with normal outbound HTTPS/DNS access to `codeforces.com`, `ce.judge0.com`, and `wandbox.org`:

```bash
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Start the Frontend Development Server

In a second terminal:

```bash
cd ForceCode/frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

Open **`http://127.0.0.1:5173`** in your browser. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`. Once loaded, click **Sync Problems** on the homepage to populate the local problem bank from the Codeforces API.

---

## OAuth & Chrome Extension Setup

### Official Codeforces OAuth (OpenID Connect)

1. Register an OAuth application on Codeforces with callback URL:
   ```text
   http://127.0.0.1:5173/api/auth/codeforces/callback
   ```
2. Add your application credentials to [`backend/.env`](backend/.env.example) (this file is ignored by Git and never committed):
   ```env
   FORCECODE_CF_CLIENT_ID=your_client_id
   FORCECODE_CF_CLIENT_SECRET=your_client_secret
   FORCECODE_CF_REDIRECT_URI=http://127.0.0.1:5173/api/auth/codeforces/callback
   ```
3. Restart the backend server and click **Sign in with Codeforces** on the Dashboard or navbar.

### ForceCode Companion Chrome Extension

1. Ensure both local servers are running (`127.0.0.1:8000` and `127.0.0.1:5173`).
2. Open `chrome://extensions` in Chrome, Edge, Brave, or Arc and toggle **Developer mode** on.
3. Click **Load unpacked** and select the `extension/` folder inside this repository.
4. Refresh ForceCode in the browser — the workspace automatically detects the extension for one-click statement importing, user-confirmed submission pre-filling, and personal submission source viewing.

---

## Automated Tests

All backend and frontend test suites pass locally against the current codebase:

```bash
# Backend suite (Pytest): 35 passed
cd backend && .venv/bin/pytest -v

# Frontend suite (Vitest across 8 test files): 31 passed + TypeScript production build
cd frontend && npm test && npm run build
```

- **Backend (`35 passed`):** Covers rate-limited Codeforces syncing, user analytics, catalog filtering, statement sanitization, remote code execution fallback and daily quotas, OIDC token/state/CSRF/login-binding security, multi-user isolation, official submission tracking, XP deduplication, and Skill Tree routes.
- **Frontend (`31 passed`):** Covers problem bank filtering and bookmarks, CodeMirror editor behavior and draft autosave, statement KaTeX/DOMPurify rendering, remote test console workflows, OAuth session migration UI, submission provenance views, global Command Palette (`Cmd+K`), Skill Tree navigation, and Focus/Zen modes.

---

## Security & Privacy

- **Zero Passwords or Cookies Collected:** Codeforces sign-in uses official OpenID Connect (`openid` scope). ForceCode never asks for or stores Codeforces passwords or session cookies.
- **Browser-Bound Login & CSRF Protection:** OAuth logins bind single-use `state` tokens to an `HttpOnly`, `SameSite=Lax` browser cookie alongside `X-CSRF-Token` validation and `Cache-Control: no-store` headers on private endpoints.
- **Account Data Isolation:** Notes, bookmarks, custom study lists, revision schedules, run history, and imported personal sources are scoped by verified server-side account identity and kept strictly separate from public handle lookups.
- **Safe Sandboxed Execution & Sanitization:** User code executes solely in external isolated sandboxes (Judge0 CE / Wandbox) rather than on the application host, and imported problem HTML is sanitized with DOMPurify before rendering.
- **Respecting Platform Safeguards:** Extension features trigger only on explicit user actions, verify matching accounts before pre-filling code, require manual confirmation on Codeforces to submit, and never bypass security or anti-bot checks.

---

## Feedback & Contributions

Suggestions, bug reports, UI polish ideas, and pull requests are warmly welcome!

1. Fork the repository and create a descriptive feature branch.
2. Keep changes modular and run both test suites (`pytest -v` and `npm test && npm run build`) before opening a pull request.
3. Share feedback or report issues through [GitHub Issues](https://github.com/Agastya-2007/ForceCode/issues).
