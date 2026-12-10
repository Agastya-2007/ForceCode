# ForceCode

An independent competitive programming platform combining Codeforces problems with a clean, information-dense, LeetCode-inspired workspace.

## Architecture Overview

- **Frontend (`frontend/`)**: React + Vite + TypeScript + Tailwind CSS v4 (with CodeMirror 6, KaTeX, and DOMPurify planned for Phase 5).
- **Backend (`backend/`)**: Lightweight Python 3.13 + FastAPI + SQLite (starting Phase 2) for rate-limited Codeforces API caching, OIDC authentication, user analytics, and sandboxed remote execution.
- **Optional Companion (`extension/`)**: Minimal Manifest V3 browser extension (Phases 5 & 9) for user-triggered problem import and official Codeforces submission assistance.
- **Storage Target**: Strictly `< 500 MB` total local project footprint.

## Current Status

- **Phase 0**: Architecture & Implementation Plan approved.
- **Phase 1**: Website foundation & visual design checkpointed (`8f6bddf`).
- **Phase 1.5**: Obsidian Ember UI redesign + CodeMirror 6 IDE (C++/Python/Java syntax highlighting, smart auto-indent, bracket closing, `Cmd+/` comments, configurable 2/4-space indent) + immutable submission snapshot viewer.

## Prerequisites

- **Node.js**: `v24.24.0 LTS` (or `>= 20.19` / `>= 22.12` LTS)
- **npm**: `11.21.3`
- **Python**: `3.13.5` (used starting Phase 2)

## Running Locally (Phase 1)

```bash
cd frontend
npm install
npm run dev
```

Run tests and production build:

```bash
cd frontend
npm test
npm run build
```
