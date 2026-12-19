"""Operator-only, attended local screening. No HTTP interface or public files."""
import argparse
import os
import re
import sqlite3
import subprocess
from pathlib import Path

VAULT = Path("/data/Dom_Groznovyh/Закрытый_архив")


def change(db, action, ticket, guest, evidence=None):
    # Use opaque references to the House's records, never email, tokens or documents.
    if not all(re.fullmatch(r"[A-Za-z0-9_-]{4,80}", s or "") for s in
               ([ticket, guest, evidence] if action == "verify" else [ticket, guest])):
        raise ValueError("Use opaque record IDs")
    with db:
        if action == "request":
            db.execute("INSERT INTO requests(ticket,guest) VALUES (?,?)", (ticket, guest))
            return
        if action == "verify":
            if evidence in (ticket, guest):
                raise ValueError("Separate verification record required")
            result = db.execute("""UPDATE requests SET verified=unixepoch(), evidence=?
                WHERE ticket=? AND guest=? AND verified IS NULL AND closed IS NULL""",
                (evidence, ticket, guest))
        elif action == "show":
            result = db.execute("""UPDATE requests SET closed='used'
                WHERE ticket=? AND guest=? AND verified BETWEEN unixepoch()-900 AND unixepoch()
                AND closed IS NULL""", (ticket, guest))
        elif action == "deny":
            result = db.execute("""UPDATE requests SET closed='denied'
                WHERE ticket=? AND guest=? AND closed IS NULL""", (ticket, guest))
        else:
            raise ValueError("Unsupported action")
        if result.rowcount != 1:
            raise PermissionError("No eligible request")


def init(db):
    db.execute("""CREATE TABLE IF NOT EXISTS requests (
        ticket TEXT PRIMARY KEY, guest TEXT NOT NULL, requested INTEGER DEFAULT (unixepoch()),
        verified INTEGER, evidence TEXT UNIQUE, closed TEXT)""")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["request", "verify", "deny", "show"])
    parser.add_argument("ticket")
    parser.add_argument("guest")
    parser.add_argument("--evidence", help="House verification record reference")
    args = parser.parse_args()
    os.umask(0o077)
    film = VAULT / "family.mp4"
    for path in (VAULT, film):
        if path.is_symlink() or path.stat().st_uid != os.getuid() or path.stat().st_mode & 0o077:
            raise PermissionError("Vault is not private")
    db = sqlite3.connect(VAULT / "requests.sqlite")
    init(db)
    change(db, **vars(args))
    db.close()
    if args.action == "show":
        subprocess.run(["/usr/bin/vlc", "--ignore-config", "--no-one-instance",
                        "--no-media-library", "--no-qt-recentplay", "--play-and-exit",
                        "--fullscreen", str(film)], check=True)
