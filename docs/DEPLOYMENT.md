# ForceCode Deployment Guide (Phase 10D)

ForceCode runs as a lightweight **single-origin FastAPI + SQLite + static Vite SPA** service (`FORCECODE_SERVE_SPA=true`), avoiding separate Redis/Postgres/Docker judging infrastructure.

---

## 1. Hosting Comparison for Persistent SQLite

| Provider | Free / Low-Cost Plan | Persistent SQLite Storage | HTTPS Domain | Suitability |
| --- | --- | --- | --- | --- |
| **Fly.io** *(Recommended low-cost)* | Personal Free Plan gives `$5/mo` usage credit with card on file (`$1` 7-day no-card trial) | Fly Volumes NVMe (`$0.15/GB/mo`, up to 5 GB on free plan; 10 GB free monthly snapshots) — 1x 512MB machine + 1 GB disk typically stays under `$5/mo` | `https://<app>.fly.dev` (auto TLS) | Best fit for persistent SQLite (`fly.toml` included) |
| **Railway** | Free trial (`$5` 30-day credit) + permanent Free Plan (`$1/mo` credit, sleeps after 5–10 min idle); Hobby is `$5/mo` always-on | `0.5 GB` volume on Free (`~35 MB` ForceCode DB fits!), `5 GB` on Hobby (`~$0.15/GB/mo`) | `https://<app>.up.railway.app` | Viable using provided `Dockerfile` |
| **Render** | Free web service has **ephemeral** disk only; Starter (`$7/mo`) + Disk (`$0.25/GB/mo`) = `$7.25+/mo` | Requires paid Starter + paid disk to keep `forcecode.db` across restarts | `https://<app>.onrender.com` | Supported via `render.yaml`, paid tier needed for SQLite |

---

## 2. Clean Production Database & Backup Commands

Never deploy your local `backend/forcecode.db` (it contains personal synced profiles, notes, or private drafts). Initialize a clean empty schema on the persistent volume (FastAPI `lifespan` also runs `init_db` automatically on boot):

```bash
cd backend
.venv/bin/python scripts/backup_db.py init-clean --dest /data/forcecode.db
```

Populate the public problem catalog once live by clicking **Sync Problems** or calling `POST /api/sync/problems`.

**Online WAL-safe Backup & Restore:**

```bash
.venv/bin/python scripts/backup_db.py backup --src /data/forcecode.db --dest /data/backups/forcecode-bak.db
.venv/bin/python scripts/backup_db.py restore --src /data/backups/forcecode-bak.db --dest /data/forcecode.db
```

---

## 3. Required Environment Variables in Production

Use your hosting dashboard secrets (never commit `.env` or secrets to Git):

```env
FORCECODE_APP_ENV=production
FORCECODE_SERVE_SPA=true
FORCECODE_DB_PATH=/data/forcecode.db
FORCECODE_COOKIE_SECURE=true
FORCECODE_ALLOW_ANONYMOUS_PRIVATE_STORAGE=false
FORCECODE_ALLOW_PUBLIC_STATEMENT_CACHE=false
FORCECODE_EXEC_ALLOW_ANONYMOUS=false
FORCECODE_EXEC_DAILY_USER_LIMIT=60
FORCECODE_CF_CLIENT_ID=<new-or-rotated-client-id>
FORCECODE_CF_CLIENT_SECRET=<rotated-secret>
FORCECODE_FRONTEND_ORIGIN=https://<your-domain>
FORCECODE_CORS_ORIGINS=https://<your-domain>
FORCECODE_CF_REDIRECT_URI=https://<your-domain>/api/auth/codeforces/callback
```

### Mandatory Pre-Release Steps for You

1. **Rotate Codeforces OAuth Secret:** Before making the site public, regenerate/rotate your `FORCECODE_CF_CLIENT_SECRET` in Codeforces OAuth application settings if you ever tested or pasted it into `.env` on a shared machine.
2. **Register Production Callback URL:** In Codeforces OAuth settings, register `https://<your-domain>/api/auth/codeforces/callback` (keep localhost `http://127.0.0.1:5173/api/auth/codeforces/callback` if you still test locally).
3. **Companion Extension Production Origin:** If using ForceCode Companion against your deployed domain, add the exact origin `https://<your-domain>/*` to `extension/manifest.json` (`host_permissions` and `content_scripts` for `forcecode_bridge.js`) and `ALLOWED_ORIGINS` in `extension/forcecode_bridge.js` — never add `*://*/*` wildcards.
4. **Remote Execution & Content Compliance:** In `production`, `FORCECODE_ALLOW_PUBLIC_STATEMENT_CACHE=false` prevents multi-user redistribution of scraped problem HTML and links cleanly to Codeforces; `FORCECODE_EXEC_ALLOW_ANONYMOUS=false` protects public Judge0 CE / Wandbox rate limits from unauthenticated bot traffic.
