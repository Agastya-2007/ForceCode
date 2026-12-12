import asyncio
from contextlib import asynccontextmanager
import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.db import init_db
from app.routers.auth import router as auth_router
from app.routers.execution import router as execution_router
from app.routers.learning import router as learning_router
from app.routers.problems import router as problems_router
from app.routers.statements import router as statements_router
from app.routers.submissions import router as submissions_router
from app.routers.users import router as users_router
from app.services.cf_client import CodeforcesClient
from app.services.execution_providers import ExecutionProvider


def create_app(
    settings: Settings | None = None,
    cf_client: CodeforcesClient | None = None,
    execution_providers: list[ExecutionProvider] | None = None,
    oidc_transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db(cfg.db_path)
        yield

    app = FastAPI(
        title="ForceCode API",
        version="0.3.0",
        description="Lightweight SQLite-backed Codeforces API proxy and cache for ForceCode.",
        lifespan=lifespan,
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

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(cfg.cors_origins),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["*"],
    )

    app.include_router(auth_router)
    app.include_router(problems_router)
    app.include_router(statements_router)
    app.include_router(users_router)
    app.include_router(learning_router)
    app.include_router(execution_router)
    app.include_router(submissions_router)
    return app


app = create_app()
