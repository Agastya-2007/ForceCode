"""WAL-safe SQLite backup, restore, and clean production schema initialization helper.

Usage:
  .venv/bin/python scripts/backup_db.py backup --dest backups/forcecode.db
  .venv/bin/python scripts/backup_db.py restore --src backups/forcecode.db --dest forcecode.db
  .venv/bin/python scripts/backup_db.py init-clean --dest /var/data/forcecode.db
"""

import argparse
from datetime import datetime, timezone
from pathlib import Path
import sqlite3
import sys

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import get_settings
from app.db import init_db


def backup_sqlite(src: Path, dest: Path) -> Path:
    if not src.exists():
        raise FileNotFoundError(f"Source database does not exist: {src}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(src) as src_conn, sqlite3.connect(dest) as dst_conn:
        src_conn.backup(dst_conn)
    return dest


def main() -> int:
    parser = argparse.ArgumentParser(description="ForceCode SQLite backup/restore utility")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_bak = sub.add_parser("backup", help="Online WAL-safe backup of ForceCode SQLite DB")
    p_bak.add_argument("--src", type=Path, default=None)
    p_bak.add_argument("--dest", type=Path, default=None)

    p_res = sub.add_parser("restore", help="Restore ForceCode SQLite DB from backup")
    p_res.add_argument("--src", type=Path, required=True)
    p_res.add_argument("--dest", type=Path, default=None)

    p_init = sub.add_parser("init-clean", help="Initialize an empty clean ForceCode SQLite DB")
    p_init.add_argument("--dest", type=Path, required=True)

    args = parser.parse_args()
    settings = get_settings()

    if args.cmd == "backup":
        src = args.src or settings.db_path
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        dest = args.dest or (BACKEND_ROOT / "backups" / f"forcecode-{stamp}.db")
        out = backup_sqlite(src, dest)
        print(f"Backed up {src} -> {out} ({out.stat().st_size} bytes)")
        return 0

    if args.cmd == "restore":
        dest = args.dest or settings.db_path
        out = backup_sqlite(args.src, dest)
        print(f"Restored {args.src} -> {out} ({out.stat().st_size} bytes)")
        return 0

    if args.cmd == "init-clean":
        if args.dest.exists():
            print(f"Refusing to overwrite existing database at {args.dest}", file=sys.stderr)
            return 1
        init_db(args.dest)
        print(f"Initialized clean empty schema at {args.dest}")
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
