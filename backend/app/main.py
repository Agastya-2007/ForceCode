import asyncio
from contextlib import asynccontextmanager
import logging
from pathlib import Path
import re
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import Settings, get_settings
from app.db import init_db, register_database_url
from app.routers.auth import router as auth_router
from app.routers.execution import router as execution_router
from app.routers.learning import router as learning_router
from app.routers.problems import router as problems_router
from app.routers.statements import router as statements_router
from app.routers.submissions import router as submissions_router
from app.routers.users import router as users_router
from app.services.cf_client import CodeforcesClient
from app.services.execution_providers import ExecutionProvider

MAX_REQUEST_BODY_BYTES = 4 * 1024 * 1024  # 4 MB hard cap
_SECRET_LOG_RE = re.compile(
    r"(client_secret|cf_client_secret|fc_session|fc_oauth_bind|x-csrf-token|authorization|cookie)\s*[:=]\s*[^\s,;\"']+",
    re.IGNORECASE,
)


class _RedactSensitiveLogFilter(logging.Filter):
    """Ensure credentials, session cookies, and private headers never appear in logs."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = _SECRET_LOG_RE.sub(r"\1=[REDACTED]", record.msg)
        if record.args:
            try:
                msg = record.getMessage()
                record.msg = _SECRET_LOG_RE.sub(r"\1=[REDACTED]", msg)
                record.args = ()
            except Exception:
                pass
        return True


def _configure_log_redaction() -> None:
    filt = _RedactSensitiveLogFilter()
    for name in ("", "uvicorn", "uvicorn.error", "uvicorn.access", "httpx"):
        logger = logging.getLogger(name)
        if not any(isinstance(f, _RedactSensitiveLogFilter) for f in logger.filters):
            logger.addFilter(filt)


class SecurityAndLimitMiddleware(BaseHTTPMiddleware):
    """Attach baseline HTTP security headers, cache policies, and payload limits."""

    def __init__(self, app: FastAPI, settings: Settings) -> None:
        super().__init__(app)
        self._settings = settings
        connect_extra = f" {settings.csp_connect_extra}" if settings.csp_connect_extra else ""
        self._csp = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com data:; "
            "img-src 'self' data: https:; "
            f"connect-src 'self'{connect_extra}; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self' https://codeforces.com"
        )

    async def dispatch(self, request: Request, call_next):
        raw_len = request.headers.get("content-length")
        if raw_len:
            try:
                if int(raw_len) > MAX_REQUEST_BODY_BYTES:
                    return JSONResponse(
                        status_code=413,
                        content={"detail": "Request payload exceeds 4 MB limit."},
                    )
            except ValueError:
                return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})

        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault("Content-Security-Policy", self._csp)

        if self._settings.app_env == "production" or self._settings.cookie_secure:
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )

        path = request.url.path
        if any(
            path.startswith(prefix)
            for prefix in (
                "/api/auth",
                "/api/notes",
                "/api/bookmarks",
                "/api/lists",
                "/api/revisions",
                "/api/submissions",
                "/api/execute",
                "/api/gamification",
            )
        ):
            response.headers["Cache-Control"] = "no-store"

        return response


def create_app(
    settings: Settings | None = None,
    cf_client: CodeforcesClient | None = None,
    execution_providers: list[ExecutionProvider] | None = None,
    oidc_transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    cfg = settings or get_settings()
    _configure_log_redaction()
    register_database_url(cfg.db_path, cfg.database_url)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db(cfg.db_path)
        yield

    app = FastAPI(
        title="ForceCode API",
        version="0.4.0",
        description="Lightweight SQLite-backed Codeforces API proxy and cache for ForceCode.",
        lifespan=lifespan,
    )

    @app.exception_handler(Exception)
    async def _unhandled_exception_handler(request: Request, exc: Exception):
        logging.getLogger("uvicorn.error").error("Unhandled server error on %s", request.url.path)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected server error occurred."},
        )

    app.state.settings = cfg
    app.state.sync_lock = asyncio.Lock()
    app.state.user_sync_lock = asyncio.Lock()
    app.state.exec_semaphore = asyncio.Semaphore(cfg.exec_max_concurrent)
    app.state.execution_providers = execution_providers
    app.state.oidc_transport = oidc_transport
    app.state.cf_client = cf_client or CodeforcesClient(
        base_url=cfg.cf_api_base,
        min_interval_seconds=cfg.cf_min_interval_seconds,
        timeout_seconds=cfg.cf_timeout_seconds,
        max_retries=cfg.cf_max_retries,
        backoff_base_seconds=cfg.cf_backoff_base_seconds,
    )

    app.add_middleware(SecurityAndLimitMiddleware, settings=cfg)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(cfg.cors_origins),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-CSRF-Token", "X-ForceCode-Client"],
    )

    app.include_router(auth_router)
    app.include_router(problems_router)
    app.include_router(statements_router)
    app.include_router(users_router)
    app.include_router(learning_router)
    app.include_router(execution_router)
    app.include_router(submissions_router)

    if cfg.serve_spa:
        dist_dir = (Path(__file__).resolve().parents[2] / "frontend" / "dist").resolve()
        index_html = dist_dir / "index.html"
        if index_html.is_file():
            assets_dir = dist_dir / "assets"
            if assets_dir.is_dir():
                app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="spa-assets")

            @app.get("/{full_path:path}", include_in_schema=False)
            def serve_spa_routes(full_path: str):
                if full_path.startswith("api/") or full_path == "api":
                    raise HTTPException(status_code=404, detail="API route not found.")
                candidate = (dist_dir / full_path).resolve() if full_path else index_html
                if full_path and candidate.is_relative_to(dist_dir) and candidate.is_file():
                    return FileResponse(str(candidate))
                return FileResponse(str(index_html))

    return app


app = create_app()
