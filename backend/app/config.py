from dataclasses import dataclass
import os
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]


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


def get_settings() -> Settings:
    raw_db = os.getenv("FORCECODE_DB_PATH", str(BACKEND_ROOT / "forcecode.db"))
    db_path = Path(raw_db)
    if not db_path.is_absolute():
        db_path = BACKEND_ROOT / db_path

    raw_origins = os.getenv(
        "FORCECODE_CORS_ORIGINS",
        "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174",
    )
    origins = tuple(o.strip() for o in raw_origins.split(",") if o.strip())

    return Settings(
        db_path=db_path,
        cf_api_base=os.getenv("FORCECODE_CF_API_BASE", "https://codeforces.com/api").rstrip("/"),
        cf_min_interval_seconds=float(os.getenv("FORCECODE_CF_MIN_INTERVAL_SECONDS", "2.05")),
        cf_timeout_seconds=float(os.getenv("FORCECODE_CF_TIMEOUT_SECONDS", "30.0")),
        cf_max_retries=int(os.getenv("FORCECODE_CF_MAX_RETRIES", "3")),
        cf_backoff_base_seconds=float(os.getenv("FORCECODE_CF_BACKOFF_BASE_SECONDS", "2.0")),
        sync_ttl_hours=int(os.getenv("FORCECODE_SYNC_TTL_HOURS", "24")),
        cors_origins=origins,
    )
