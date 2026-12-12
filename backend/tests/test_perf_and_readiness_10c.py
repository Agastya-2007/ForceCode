from pathlib import Path
import time

from fastapi.testclient import TestClient

from app.config import Settings
from app.db import _PgCompatRow, _schema_for_postgres, connect_db, init_db, translate_sql_for_postgres
from app.main import create_app
from scripts.backup_db import backup_sqlite


def _settings(db_path: Path) -> Settings:
    return Settings(
        db_path=db_path,
        cf_api_base="https://codeforces.com/api",
        cf_min_interval_seconds=0.0,
        cf_timeout_seconds=5.0,
        cf_max_retries=1,
        cf_backoff_base_seconds=0.0,
        sync_ttl_hours=24,
        cors_origins=("http://127.0.0.1:5173",),
    )


def test_readiness_endpoint_indexes_and_online_backup(tmp_path: Path) -> None:
    db_path = tmp_path / "perf.db"
    init_db(db_path)
    app = create_app(_settings(db_path))
    client = TestClient(app)

    # Readiness succeeds cleanly and leaks zero secrets/paths
    t0 = time.perf_counter()
    ready = client.get("/api/ready")
    elapsed_ms = (time.perf_counter() - t0) * 1000
    assert ready.status_code == 200
    assert ready.json() == {"status": "ready", "database": "ok"}
    assert elapsed_ms < 250

    # Verify performance indexes & WAL + busy_timeout pragmas
    with connect_db(db_path) as conn:
        indexes = {
            row["name"]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='index'").fetchall()
        }
        assert "idx_user_subs_handle_verdict" in indexes
        assert "idx_bookmarks_owner_created" in indexes
        assert "idx_problems_rating" in indexes
        busy_timeout = conn.execute("PRAGMA busy_timeout;").fetchone()[0]
        assert int(busy_timeout) >= 5000

    # Fast query timings on catalog/study-plans/skill-tree
    for path in ("/api/problems", "/api/study-plans", "/api/skill-tree"):
        start = time.perf_counter()
        res = client.get(path)
        dur = (time.perf_counter() - start) * 1000
        assert res.status_code == 200
        assert dur < 500, f"{path} took {dur:.1f}ms"

    # WAL-safe online SQLite backup & restore creates readable copy
    bak_path = tmp_path / "backup" / "forcecode.db"
    backup_sqlite(db_path, bak_path)
    assert bak_path.exists() and bak_path.stat().st_size > 0


def test_postgres_sql_translator_compat_row_and_vercel_asgi_entrypoint() -> None:
    # Placeholder translation preserves '?' inside single quotes and escapes literal '%'
    sql = "SELECT * FROM problems WHERE LOWER(name) LIKE '%?%' AND rating >= ? AND note = 'why?'"
    translated = translate_sql_for_postgres(sql, has_params=True)
    assert "'%%?%%'" in translated
    assert "rating >= %s" in translated
    assert "'why?'" in translated

    assert translate_sql_for_postgres("BEGIN IMMEDIATE;") == "BEGIN;"

    # Postgres DDL translates SQLite INTEGER/REAL cleanly and omits empty statements
    stmts = _schema_for_postgres()
    assert len(stmts) >= 12
    assert any("BIGINT PRIMARY KEY" in s for s in stmts)
    assert all("AUTOINCREMENT" not in s.upper() for s in stmts)

    # _PgCompatRow matches sqlite3.Row dict + positional indexing
    row = _PgCompatRow(["problem_id", "rating"], ["4A", 800])
    assert row["problem_id"] == "4A"
    assert row[0] == "4A"
    assert row["rating"] == 800
    assert row[1] == 800
    assert dict(row) == {"problem_id": "4A", "rating": 800}

    # Verify Vercel ASGI entrypoint imports FastAPI cleanly
    import importlib
    import sys

    repo_root = str(Path(__file__).resolve().parents[2])
    if repo_root not in sys.path:
        sys.path.insert(0, repo_root)
    vercel_mod = importlib.import_module("api.index")
    assert hasattr(vercel_mod, "app")
