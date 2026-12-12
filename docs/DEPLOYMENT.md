# ForceCode Deployment & Architecture Evaluation ($0 Budget)

ForceCode supports **two deployment profiles** without changing application code:

1. **Local Full-Stack Mode (Default):** FastAPI + **SQLite (`backend/forcecode.db`)** + React/Vite. Zero cloud accounts needed; full companion extension + local statement caching + Judge0/Wandbox execution work with zero datacenter IP restrictions.
2. **Zero-Cost Cloud Mode (Vercel Hobby + Neon Free PostgreSQL):** Static Vite bundle served by **Vercel Edge CDN** (`$0/mo`), FastAPI ASGI mounted at `/api/*` via `api/index.py` (`$0/mo`), and **Neon Free PostgreSQL** (`1 GB` storage, `100 CU-hr/mo`, `$0/mo`, no credit card) via `FORCECODE_DATABASE_URL` / `DATABASE_URL`.

---

## 1. Technical Evaluation: FastAPI on Vercel Hobby + Neon Free

| Component | Local SQLite Mode | Vercel Hobby + Neon Free Evaluation |
| --- | --- | --- |
| **Database (`db.py`)** | Local WAL SQLite (`~6.1 MB` after catalog sync) | **Supported cleanly.** `backend/app/db.py` auto-routes to PostgreSQL via `psycopg` when `FORCECODE_DATABASE_URL` is set (`?` -> `%s`, `ON CONFLICT DO NOTHING`, `BIGINT` DDL). ForceCode's catalog + telemetry uses ~35 MB (`< 4%` of Neon's `1 GB` free limit). |
| **Vercel Bundle & Timeouts** | Local Uvicorn (no cold start) | **Supported cleanly.** `backend/requirements.txt` (`fastapi`, `uvicorn`, `httpx`, `PyJWT`, `psycopg-binary`) is far under Vercel's `500 MB` uncompressed Python bundle limit. `vercel.json` configures `maxDuration: 60` (`<= 300s` Fluid Compute / `120s` edge proxy limit). |
| **Official Codeforces OIDC** | Tested & verified live on `127.0.0.1:5173` | **Requires production callback registration.** Add `https://<your-subdomain>.vercel.app/api/auth/codeforces/callback` in Codeforces OAuth settings and **rotate `FORCECODE_CF_CLIENT_SECRET`** before going public. Includes browser-bound `fc_oauth_bind` cookie & CSRF tokens. |
| **Private User Data Isolation** | Single-user `local_default` convenience allowed | **Enforced per OIDC account.** With `FORCECODE_APP_ENV=production`, `FORCECODE_ALLOW_ANONYMOUS_PRIVATE_STORAGE=false` blocks shared anonymous persistence (`HTTP 401`), isolating notes, bookmarks, lists, revisions, XP, and source imports strictly by `owner_id`. |
| **Automatic Catalogue Sync** | Manual `POST /api/sync/problems` (~11,565 problems) | **Caveat on Serverless IPs.** Batch `executemany` pipelines all `~11,565` problems fast into Neon, **but** no background cron runs on Hobby continuously, AND Codeforces's Cloudflare protection may challenge/403 shared cloud NAT IPs on `/api/sync/problems` or `/oauth/token`. If Neon DB is seeded once from local `sync_problems` or succeeds from Vercel, all DB reads run directly from Neon (`0` CF dependency). |
| **Official Verdict Polling** | 2s CF API throttle + single-process `asyncio.Lock` | **Works per user click, caveats at scale.** Serverless cold/parallel instances do not share in-memory `CodeforcesClient._last_request_at` state; client polling already uses bounded exponential backoff + retries on `429`. |
| **Remote Code Execution** | Judge0 CE + Wandbox fallback (`exec_daily_user_limit`) | **Strict IP rate limits apply.** Shared Vercel egress IPs share public Judge0 CE / Wandbox rate quotas across unrelated Vercel apps, risking more frequent HTTP `429` fallbacks. With `FORCECODE_EXEC_ALLOW_ANONYMOUS=false`, only OIDC-authenticated users can run code (`60` runs/UTC day default). |
| **Problem Statements** | User-clicked Extension cache locally | **Disabled in shared multi-user production (`FORCECODE_ALLOW_PUBLIC_STATEMENT_CACHE=false`).** ForceCode does not redistribute scraped Codeforces statements publicly; users open the problem directly via the official Codeforces link (or use ForceCode locally with the Companion extension). |
| **Companion Extension** | Loaded unpacked for `127.0.0.1:5173` | **Explicit origin required.** Add `"https://<your-subdomain>.vercel.app/*"` to `extension/manifest.json` (`host_permissions` and `content_scripts`) and `ALLOWED_ORIGINS` in `extension/forcecode_bridge.js` — never use wildcard `*://*/*`. |

---

## 2. Step-by-Step Zero-Cost Setup Guide (Manual Steps Needed From You)

Because ForceCode never creates cloud accounts or deploys publicly without your explicit action, follow these free steps when you are ready to publish:

### Step A — Create Clean GitHub Repository & Push
1. Verify `.env`, `backend/forcecode.db`, `node_modules`, and `.venv` remain ignored (`git status -s`).
2. Create an empty repository on GitHub (e.g. `forcecode`) and push `main`:
   ```bash
   git remote add origin https://github.com/<your-username>/forcecode.git
   git push -u origin main
   ```

### Step B — Provision Free Neon PostgreSQL ($0, No Credit Card)
1. Sign in to [Neon](https://neon.tech) with GitHub -> **Create Project** (`forcecode`, region closest to you/Vercel e.g. `aws-ap-southeast-1` or `aws-us-east-1`).
2. Copy the **Connection String** (looks like `postgresql://neondb_owner:...@ep-...aws.neon.tech/neondb?sslmode=require`).
3. Initialize schema + seed the public 11,565-problem Codeforces catalog cleanly from your machine ONCE (avoids Codeforces cloud-IP blocks!):
   ```bash
   cd backend
   FORCECODE_DATABASE_URL="<your-neon-url>" .venv/bin/python -c "from app.db import init_db, register_database_url; from pathlib import Path; register_database_url(Path('neon'), '<your-neon-url>'); init_db(Path('neon'))"
   ```
   *(Or deploy first and run **Sync Problems** against `/api/sync/problems` if Vercel egress is not Cloudflare-challenged.)*

### Step C — Deploy to Vercel Hobby ($0, No Credit Card)
1. Sign in to [Vercel](https://vercel.com) with GitHub -> **Add New Project** -> Import your `forcecode` repo.
2. Check Project Name (e.g., `forcecode` to claim `https://forcecode.vercel.app` if unclaimed; otherwise e.g. `forcecode-cp`).
3. Leave Build Settings detected from `vercel.json`.
4. Under **Environment Variables**, set:
   ```env
   FORCECODE_APP_ENV=production
   FORCECODE_DATABASE_URL=<your-neon-connection-string>
   FORCECODE_COOKIE_SECURE=true
   FORCECODE_ALLOW_ANONYMOUS_PRIVATE_STORAGE=false
   FORCECODE_ALLOW_PUBLIC_STATEMENT_CACHE=false
   FORCECODE_EXEC_ALLOW_ANONYMOUS=false
   FORCECODE_EXEC_DAILY_USER_LIMIT=60
   FORCECODE_SUBMISSIONS_ENABLED=true
   FORCECODE_ALLOW_LIVE_CONTEST_HANDOFF=false
   FORCECODE_CF_CLIENT_ID=<your-cf-client-id>
   FORCECODE_CF_CLIENT_SECRET=<your-ROTATED-cf-client-secret>
   FORCECODE_FRONTEND_ORIGIN=https://<your-vercel-domain>
   FORCECODE_CORS_ORIGINS=https://<your-vercel-domain>
   FORCECODE_CF_REDIRECT_URI=https://<your-vercel-domain>/api/auth/codeforces/callback
   ```
5. Deploy, then verify `https://<your-vercel-domain>/api/ready` returns `{"status":"ready","database":"ok"}`.

### Step D — Update Codeforces OAuth App Settings
1. Rotate `FORCECODE_CF_CLIENT_SECRET` in Codeforces OAuth settings if you have ever stored the prior secret on disk or shared logs, and paste the rotated secret into Vercel.
2. Register `https://<your-vercel-domain>/api/auth/codeforces/callback` in your Codeforces OAuth redirect URIs.
3. Click **Sign in with Codeforces** on your live Vercel URL and confirm login succeeds.

### Fallback (If Codeforces Cloudflare Blocks Vercel Egress IPs)
If Codeforces blocks shared Vercel serverless NAT IPs when exchanging OIDC tokens or calling `codeforces.com/api`, note this transparently in the project README and keep Vercel deployed as an **honest interactive frontend + problem catalog/UX showcase** powered by the seeded Neon catalog while pointing full personal live-sync / OIDC / companion workflows to the local SQLite setup (zero fabricated verdicts).

---

## 3. SQLite Local Backup & Clean Init CLI (Preserved Unchanged)

```bash
cd backend
.venv/bin/python scripts/backup_db.py backup --dest backups/forcecode-bak.db
.venv/bin/python scripts/backup_db.py restore --src backups/forcecode-bak.db
```
