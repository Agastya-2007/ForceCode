from contextlib import contextmanager
from pathlib import Path
import sqlite3
from typing import Iterator

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS contests (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT,
    phase TEXT,
    frozen INTEGER NOT NULL DEFAULT 0,
    duration_seconds INTEGER,
    start_time_seconds INTEGER,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS problems (
    problem_id TEXT PRIMARY KEY,
    contest_id INTEGER,
    problem_index TEXT NOT NULL,
    name TEXT NOT NULL,
    problem_type TEXT,
    points REAL,
    rating INTEGER,
    solved_count INTEGER NOT NULL DEFAULT 0,
    tags_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS problem_tags (
    problem_id TEXT NOT NULL,
    tag TEXT NOT NULL,
    PRIMARY KEY (problem_id, tag),
    FOREIGN KEY (problem_id) REFERENCES problems(problem_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sync_metadata (
    sync_key TEXT PRIMARY KEY,
    last_synced_at TEXT,
    status TEXT NOT NULL,
    item_count INTEGER NOT NULL DEFAULT 0,
    detail TEXT
);

CREATE TABLE IF NOT EXISTS users (
    handle TEXT PRIMARY KEY,
    handle_lower TEXT NOT NULL UNIQUE,
    rating INTEGER,
    max_rating INTEGER,
    rank TEXT,
    max_rank TEXT,
    avatar TEXT,
    title_photo TEXT,
    first_name TEXT,
    last_name TEXT,
    country TEXT,
    organization TEXT,
    contribution INTEGER,
    registration_time_seconds INTEGER,
    is_verified INTEGER NOT NULL DEFAULT 0,
    last_synced_at TEXT,
    last_submission_id INTEGER,
    sync_status TEXT NOT NULL DEFAULT 'never',
    sync_error TEXT
);

CREATE TABLE IF NOT EXISTS user_rating_changes (
    handle TEXT NOT NULL,
    contest_id INTEGER NOT NULL,
    contest_name TEXT NOT NULL,
    rank INTEGER,
    old_rating INTEGER NOT NULL,
    new_rating INTEGER NOT NULL,
    rating_update_time_seconds INTEGER NOT NULL,
    PRIMARY KEY (handle, contest_id),
    FOREIGN KEY (handle) REFERENCES users(handle) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_submissions (
    handle TEXT NOT NULL,
    submission_id INTEGER NOT NULL,
    problem_id TEXT NOT NULL,
    contest_id INTEGER,
    problem_index TEXT NOT NULL,
    problem_name TEXT NOT NULL,
    problem_rating INTEGER,
    tags_json TEXT NOT NULL DEFAULT '[]',
    programming_language TEXT NOT NULL,
    verdict TEXT,
    testset TEXT,
    passed_test_count INTEGER,
    time_consumed_millis INTEGER,
    memory_consumed_bytes INTEGER,
    creation_time_seconds INTEGER NOT NULL,
    PRIMARY KEY (handle, submission_id),
    FOREIGN KEY (handle) REFERENCES users(handle) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_problems_rating ON problems(rating);
CREATE INDEX IF NOT EXISTS idx_problems_solved ON problems(solved_count DESC);
CREATE INDEX IF NOT EXISTS idx_problems_contest ON problems(contest_id DESC, problem_index ASC);
CREATE INDEX IF NOT EXISTS idx_problems_name ON problems(name);
CREATE INDEX IF NOT EXISTS idx_problem_tags_tag ON problem_tags(tag);
CREATE INDEX IF NOT EXISTS idx_user_subs_problem ON user_submissions(handle, problem_id);
CREATE INDEX IF NOT EXISTS idx_user_subs_time ON user_submissions(handle, creation_time_seconds DESC);
CREATE INDEX IF NOT EXISTS idx_user_subs_verdict ON user_submissions(handle, verdict);

CREATE TABLE IF NOT EXISTS problem_statements (
    problem_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    time_limit TEXT,
    memory_limit TEXT,
    input_format_label TEXT,
    output_format_label TEXT,
    statement_html TEXT NOT NULL,
    input_spec_html TEXT,
    output_spec_html TEXT,
    notes_html TEXT,
    samples_json TEXT NOT NULL DEFAULT '[]',
    source_url TEXT NOT NULL,
    import_source TEXT NOT NULL,
    is_restricted INTEGER NOT NULL DEFAULT 0,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    imported_at TEXT NOT NULL
);

-- Private local-only learning tables (isolated from public Codeforces handle lookup)
CREATE TABLE IF NOT EXISTS problem_notes (
    owner_id TEXT NOT NULL DEFAULT 'local_default',
    problem_id TEXT NOT NULL,
    content_markdown TEXT NOT NULL DEFAULT '',
    approach TEXT NOT NULL DEFAULT '',
    mistakes TEXT NOT NULL DEFAULT '',
    time_complexity TEXT NOT NULL DEFAULT '',
    space_complexity TEXT NOT NULL DEFAULT '',
    code_snippet TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (owner_id, problem_id)
);

CREATE TABLE IF NOT EXISTS bookmarks (
    owner_id TEXT NOT NULL DEFAULT 'local_default',
    problem_id TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    labels_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (owner_id, problem_id)
);

CREATE TABLE IF NOT EXISTS study_lists (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT 'local_default',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    is_curated INTEGER NOT NULL DEFAULT 0,
    category TEXT NOT NULL DEFAULT 'Custom',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS study_list_items (
    list_id TEXT NOT NULL,
    problem_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    added_at TEXT NOT NULL,
    PRIMARY KEY (list_id, problem_id),
    FOREIGN KEY (list_id) REFERENCES study_lists(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS revision_items (
    owner_id TEXT NOT NULL DEFAULT 'local_default',
    problem_id TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT 'important',
    next_revision_date TEXT,
    last_revised_at TEXT,
    revision_count INTEGER NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (owner_id, problem_id)
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_owner ON bookmarks(owner_id, category);
CREATE INDEX IF NOT EXISTS idx_study_lists_owner ON study_lists(owner_id);
CREATE INDEX IF NOT EXISTS idx_study_list_items_order ON study_list_items(list_id, position ASC);
CREATE INDEX IF NOT EXISTS idx_revision_owner_date ON revision_items(owner_id, completed, next_revision_date);

-- Local sandbox execution history (never counted as official Codeforces solves)
CREATE TABLE IF NOT EXISTS run_history (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT 'local_default',
    problem_id TEXT NOT NULL,
    language TEXT NOT NULL,
    language_version TEXT NOT NULL,
    provider TEXT NOT NULL,
    source_code TEXT NOT NULL,
    comparison_mode TEXT NOT NULL DEFAULT 'normalized',
    overall_status TEXT NOT NULL,
    passed_count INTEGER NOT NULL DEFAULT 0,
    total_count INTEGER NOT NULL DEFAULT 0,
    results_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_run_history_problem ON run_history(owner_id, problem_id, created_at DESC);

-- Verified Codeforces OIDC accounts and HttpOnly session store (Phase 8)
CREATE TABLE IF NOT EXISTS accounts (
    owner_id TEXT PRIMARY KEY,
    cf_sub TEXT NOT NULL UNIQUE,
    cf_handle TEXT NOT NULL,
    cf_handle_lower TEXT NOT NULL,
    avatar TEXT,
    rating INTEGER,
    rank TEXT,
    is_oidc_verified INTEGER NOT NULL DEFAULT 1,
    migration_dismissed INTEGER NOT NULL DEFAULT 0,
    last_login_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_states (
    state TEXT PRIMARY KEY,
    nonce TEXT NOT NULL,
    code_verifier TEXT NOT NULL,
    next_path TEXT NOT NULL DEFAULT '/dashboard',
    browser_bind_hash TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    consumed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    session_id_hash TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    csrf_token TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (owner_id) REFERENCES accounts(owner_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_owner ON auth_sessions(owner_id, revoked, expires_at);

-- Official Codeforces submission intents & private imported official sources (Phase 9)
CREATE TABLE IF NOT EXISTS submission_intents (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    cf_handle TEXT NOT NULL,
    problem_id TEXT NOT NULL,
    contest_id INTEGER,
    problem_index TEXT NOT NULL,
    language_id TEXT NOT NULL,
    handoff_source_code TEXT NOT NULL,
    source_sha256 TEXT NOT NULL,
    submit_url TEXT NOT NULL,
    target_mode TEXT NOT NULL,
    contest_phase TEXT,
    baseline_submission_id INTEGER,
    official_submission_id INTEGER,
    linkage_mode TEXT NOT NULL DEFAULT 'unlinked',
    status TEXT NOT NULL DEFAULT 'awaiting_submission',
    verdict TEXT,
    programming_language TEXT,
    passed_test_count INTEGER,
    time_consumed_millis INTEGER,
    memory_consumed_bytes INTEGER,
    submission_time_seconds INTEGER,
    candidates_json TEXT NOT NULL DEFAULT '[]',
    status_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES accounts(owner_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_submission_intents_owner ON submission_intents(owner_id, problem_id, created_at DESC);

CREATE TABLE IF NOT EXISTS submission_sources (
    owner_id TEXT NOT NULL,
    submission_id INTEGER NOT NULL,
    problem_id TEXT NOT NULL,
    contest_id INTEGER,
    author_handle TEXT NOT NULL,
    programming_language TEXT NOT NULL DEFAULT '',
    source_code TEXT NOT NULL,
    source_url TEXT NOT NULL,
    imported_at TEXT NOT NULL,
    PRIMARY KEY (owner_id, submission_id),
    FOREIGN KEY (owner_id) REFERENCES accounts(owner_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_submission_sources_owner ON submission_sources(owner_id, problem_id);

-- ForceCode Gamification & Verified Practice Milestones (Phase 10A/10B)
CREATE TABLE IF NOT EXISTS gamification_goals (
    owner_id TEXT PRIMARY KEY,
    daily_goal INTEGER NOT NULL DEFAULT 2,
    weekly_goal INTEGER NOT NULL DEFAULT 10,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS xp_events (
    owner_id TEXT NOT NULL,
    event_key TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    xp_amount INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (owner_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_xp_events_owner_time ON xp_events(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_subs_handle_verdict ON user_submissions(handle, verdict, creation_time_seconds DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_owner_created ON bookmarks(owner_id, created_at DESC);
"""


def connect_db(db_path: Path) -> sqlite3.Connection:
    """Open a configured SQLite connection with foreign keys, WAL, and busy timeout enabled."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    return conn


def init_db(db_path: Path) -> None:
    """Create tables and indexes if they do not exist, and run safe idempotent migrations."""
    conn = connect_db(db_path)
    try:
        conn.executescript(SCHEMA_SQL)
        cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(oauth_states)").fetchall()
        }
        if "browser_bind_hash" not in cols:
            conn.execute(
                "ALTER TABLE oauth_states ADD COLUMN browser_bind_hash TEXT NOT NULL DEFAULT ''"
            )
        conn.commit()
    finally:
        conn.close()


@contextmanager
def db_session(db_path: Path) -> Iterator[sqlite3.Connection]:
    """Context manager yielding an initialized SQLite connection that closes cleanly."""
    conn = connect_db(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
