from dataclasses import dataclass
import os
from pathlib import Path
from typing import Literal
from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_ROOT / ".env", override=False)


@dataclass(frozen=True)
class Settings:
    """Application settings loaded from environment with lightweight defaults."""

    db_path: Path
    cf_api_base: str
    cf_min_interval_seconds: float
    cf_timeout_seconds: float
    cf_max_retries: int
    cf_backoff_base_seconds: float
    sync_ttl_hours: int
    cors_origins: tuple[str, ...]
    database_url: str | None = None
    app_env: Literal["development", "production"] = "development"
    allow_anonymous_private_storage: bool = True
    allow_public_statement_cache: bool = True
    judge0_enabled: bool = True
    judge0_url: str = "https://ce.judge0.com"
    judge0_api_key: str | None = None
    judge0_api_host: str | None = None
    wandbox_enabled: bool = True
    wandbox_url: str = "https://wandbox.org/api"
    exec_timeout_seconds: float = 15.0
    exec_max_concurrent: int = 2
    exec_history_limit: int = 100
    exec_allow_anonymous: bool = True
    exec_daily_user_limit: int = 60
    cf_client_id: str | None = None
    cf_client_secret: str | None = None
    cf_redirect_uri: str = "http://127.0.0.1:5173/api/auth/codeforces/callback"
    cf_oidc_issuer: str = "https://codeforces.com"
    cf_oidc_discovery_url: str = "https://codeforces.com/.well-known/openid-configuration"
    frontend_origin: str = "http://127.0.0.1:5173"
    session_cookie_name: str = "fc_session"
    session_ttl_seconds: int = 7 * 24 * 3600
    cookie_secure: bool = False
    submissions_enabled: bool = True
    allow_live_contest_handoff: bool = True
    serve_spa: bool = False
    csp_connect_extra: str = ""


def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def get_settings() -> Settings:
    raw_env = os.getenv("FORCECODE_APP_ENV", "development").strip().lower()
    app_env: Literal["development", "production"] = (
        "production" if raw_env == "production" else "development"
    )
    is_prod = app_env == "production"

    raw_db = os.getenv("FORCECODE_DB_PATH", str(BACKEND_ROOT / "forcecode.db"))
    db_path = Path(raw_db)
    if not db_path.is_absolute():
        db_path = BACKEND_ROOT / db_path

    raw_origins = os.getenv(
        "FORCECODE_CORS_ORIGINS",
        "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174",
    )
    origins = tuple(
        o.strip().rstrip("/")
        for o in raw_origins.split(",")
        if o.strip() and o.strip() != "*"
    )

    raw_db_url = (
        os.getenv("FORCECODE_DATABASE_URL")
        or os.getenv("DATABASE_URL")
        or ""
    ).strip() or None
    if raw_db_url and raw_db_url.startswith("postgres://"):
        raw_db_url = "postgresql://" + raw_db_url[len("postgres://"):]

    return Settings(
        db_path=db_path,
        database_url=raw_db_url,
        cf_api_base=os.getenv("FORCECODE_CF_API_BASE", "https://codeforces.com/api").rstrip("/"),
        cf_min_interval_seconds=float(os.getenv("FORCECODE_CF_MIN_INTERVAL_SECONDS", "2.05")),
        cf_timeout_seconds=float(os.getenv("FORCECODE_CF_TIMEOUT_SECONDS", "30.0")),
        cf_max_retries=int(os.getenv("FORCECODE_CF_MAX_RETRIES", "3")),
        cf_backoff_base_seconds=float(os.getenv("FORCECODE_CF_BACKOFF_BASE_SECONDS", "2.0")),
        sync_ttl_hours=int(os.getenv("FORCECODE_SYNC_TTL_HOURS", "24")),
        cors_origins=origins,
        app_env=app_env,
        allow_anonymous_private_storage=_env_bool(
            "FORCECODE_ALLOW_ANONYMOUS_PRIVATE_STORAGE", not is_prod
        ),
        allow_public_statement_cache=_env_bool(
            "FORCECODE_ALLOW_PUBLIC_STATEMENT_CACHE", not is_prod
        ),
        judge0_enabled=_env_bool("FORCECODE_JUDGE0_ENABLED", True),
        judge0_url=os.getenv("FORCECODE_JUDGE0_URL", "https://ce.judge0.com").rstrip("/"),
        judge0_api_key=os.getenv("FORCECODE_JUDGE0_API_KEY") or None,
        judge0_api_host=os.getenv("FORCECODE_JUDGE0_API_HOST") or None,
        wandbox_enabled=_env_bool("FORCECODE_WANDBOX_ENABLED", True),
        wandbox_url=os.getenv("FORCECODE_WANDBOX_URL", "https://wandbox.org/api").rstrip("/"),
        exec_timeout_seconds=float(os.getenv("FORCECODE_EXEC_TIMEOUT_SECONDS", "15.0")),
        exec_max_concurrent=max(1, int(os.getenv("FORCECODE_EXEC_MAX_CONCURRENT", "2"))),
        exec_history_limit=max(10, int(os.getenv("FORCECODE_EXEC_HISTORY_LIMIT", "100"))),
        exec_allow_anonymous=_env_bool("FORCECODE_EXEC_ALLOW_ANONYMOUS", not is_prod),
        exec_daily_user_limit=max(1, int(os.getenv("FORCECODE_EXEC_DAILY_USER_LIMIT", "60"))),
        cf_client_id=(os.getenv("FORCECODE_CF_CLIENT_ID") or "").strip() or None,
        cf_client_secret=(os.getenv("FORCECODE_CF_CLIENT_SECRET") or "").strip() or None,
        cf_redirect_uri=(
            os.getenv("FORCECODE_CF_REDIRECT_URI", "http://127.0.0.1:5173/api/auth/codeforces/callback").strip()
        ),
        cf_oidc_issuer=os.getenv("FORCECODE_CF_OIDC_ISSUER", "https://codeforces.com").rstrip("/"),
        cf_oidc_discovery_url=os.getenv(
            "FORCECODE_CF_OIDC_DISCOVERY_URL",
            "https://codeforces.com/.well-known/openid-configuration",
        ).strip(),
        frontend_origin=os.getenv("FORCECODE_FRONTEND_ORIGIN", "http://127.0.0.1:5173").rstrip("/"),
        session_cookie_name=os.getenv("FORCECODE_SESSION_COOKIE_NAME", "fc_session").strip() or "fc_session",
        session_ttl_seconds=max(300, int(os.getenv("FORCECODE_SESSION_TTL_SECONDS", str(7 * 24 * 3600)))),
        cookie_secure=_env_bool("FORCECODE_COOKIE_SECURE", is_prod),
        submissions_enabled=_env_bool("FORCECODE_SUBMISSIONS_ENABLED", True),
        allow_live_contest_handoff=_env_bool("FORCECODE_ALLOW_LIVE_CONTEST_HANDOFF", True),
        serve_spa=_env_bool("FORCECODE_SERVE_SPA", is_prod),
        csp_connect_extra=os.getenv("FORCECODE_CSP_CONNECT_EXTRA", "").strip(),
    )
