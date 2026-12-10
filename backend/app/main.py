import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.db import init_db
from app.routers.learning import router as learning_router
from app.routers.problems import router as problems_router
from app.routers.statements import router as statements_router
from app.routers.users import router as users_router
from app.services.cf_client import CodeforcesClient


def create_app(
    settings: Settings | None = None,
    cf_client: CodeforcesClient | None = None,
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

    app.include_router(problems_router)
    app.include_router(statements_router)
    app.include_router(users_router)
    app.include_router(learning_router)
    return app


app = create_app()
