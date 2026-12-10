# ForceCode Development Progress

## Phase 0 — Architecture & Planning
- **Status:** Completed & Approved
- **Key Decisions:**
  - Confirmed live Codeforces OIDC endpoints via `https://codeforces.com/.well-known/openid-configuration` (`authorization_endpoint`, `token_endpoint`, `HS256` `id_token`, `client_secret_post`, claims: `sub`, `handle`, `avatar`, `rating`).
  - Planned compliant user-triggered problem statement rendering (`DOMPurify` + `KaTeX`) with external Codeforces links as fallback.
  - Added Pre-Phase 7 execution provider verification gate (noting Piston public API became whitelist-only Feb 15, 2026; Wandbox and Judge0 CE RapidAPI remain viable).
  - Enforced `< 500 MB` total project storage budget with per-phase `du -sh` audits.

## Phase 1 — Website Foundation & Visual Design
- **Status:** Completed (Awaiting Phase 1 Review & Phase 2 Approval)
- **Implemented:**
  - `.gitignore` created prior to dependency installation.
  - `frontend/` scaffolded with React 19 + Vite 6 (`6.4.6`) + TypeScript + Tailwind CSS v4 on Node.js `v24.24.0 LTS`.
  - Original ForceCode geometric SVG logo and charcoal dark theme (`#161618` / `#1e1e22`) with subtle orange accents (`#ffa116`) + persisted light mode toggle.
  - Working navigation (`Problems`, `Dashboard`, `Study Plans`, `Workspace`) opening directly into the compact Problems workbench (no generic landing page).
  - Clearly labelled sample data across all views (`Sample Data · Phase 1`), spoiler-free `Hide Tags` toggle, client-side search/filter/sort/bookmarks, resizable split-screen workspace preview, and disabled Run/Submit placeholders (never simulating execution or verdicts).
- **Tests (`npm test`):** `4 passed (4)` in `src/test/App.test.tsx` (Vitest `3.2.7` + React Testing Library).
- **Production Build (`npm run build`):** Passed (`dist/assets/index-BAgJ7BSp.js` `328.94 kB`, `dist/assets/index-VPpoNS5t.css` `17.59 kB`).
- **Actual Disk Usage (`du -sh`):**
  - Total project (`.`): `159 MB` (Target: `< 500 MB`)
  - `frontend/node_modules`: `158 MB`
  - `frontend/dist`: `348 KB`
  - `.git`: `76 KB`
