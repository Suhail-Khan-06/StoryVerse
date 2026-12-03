"""SQLite access: connections, migrations and deterministic seeding."""
from __future__ import annotations

import hashlib
import json
import sqlite3
from pathlib import Path

from .graph import validate_catalogue

MIGRATIONS_DIR = Path(__file__).parent / "migrations"


def connect(path: Path, read_only: bool = False) -> sqlite3.Connection:
    """Open a connection with foreign keys enforced.

    API requests use read-only connections (mode=ro), so the HTTP layer cannot
    modify the catalogue even if a bug slipped into a query.

    check_same_thread=False: FastAPI may open a request's connection (in the
    dependency) on one threadpool worker and run the endpoint on another. Each
    connection is still used by exactly one request, sequentially, then closed.
    """
    if read_only:
        conn = sqlite3.connect(
            f"file:{path.as_posix()}?mode=ro", uri=True, isolation_level=None, check_same_thread=False
        )
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(path, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def migrate(conn: sqlite3.Connection) -> list[str]:
    """Apply pending migrations in filename order. Returns applied names."""
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    )
    done = {r["name"] for r in conn.execute("SELECT name FROM schema_migrations")}
    applied: list[str] = []
    for file in sorted(MIGRATIONS_DIR.glob("*.sql")):
        if file.name in done:
            continue
        sql = file.read_text(encoding="utf-8")
        conn.execute("BEGIN")
        try:
            for statement in _split_sql(sql):
                conn.execute(statement)
            conn.execute("INSERT INTO schema_migrations (name) VALUES (?)", (file.name,))
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
        applied.append(file.name)
    return applied


def _split_sql(sql: str) -> list[str]:
    """Split a migration into statements, keeping trigger bodies intact."""
    lines = [line for line in sql.splitlines() if not line.strip().startswith("--")]
    statements, buf = [], []
    for line in lines:
        buf.append(line)
        candidate = "\n".join(buf).strip()
        if candidate and sqlite3.complete_statement(candidate):
            statements.append(candidate)
            buf = []
    tail = "\n".join(buf).strip()
    if tail:
        statements.append(tail)
    return statements


def content_hash(data: dict) -> str:
    canonical = json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def load_content(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    problems = validate_catalogue(data)
    if problems:
        raise ValueError("Invalid content/stories.json:\n  " + "\n  ".join(problems))
    return data


def seed(conn: sqlite3.Connection, data: dict) -> bool:
    """Replace the catalogue with `data` if it changed. Returns True if written.

    Idempotent: a content hash is stored in content_meta, so re-running with
    the same content is a no-op. The replacement happens in one transaction.
    """
    digest = content_hash(data)
    row = conn.execute("SELECT value FROM content_meta WHERE key = 'content_hash'").fetchone()
    if row and row["value"] == digest:
        return False
    conn.execute("BEGIN IMMEDIATE")
    try:
        conn.execute("DELETE FROM choices")
        conn.execute("DELETE FROM scenes")
        conn.execute("DELETE FROM stories")
        conn.execute("DELETE FROM categories")
        for order, cat in enumerate(data["categories"]):
            conn.execute(
                "INSERT INTO categories (id, name, description, display_order) VALUES (?, ?, ?, ?)",
                (cat["id"], cat["name"], cat.get("description", ""), order),
            )
        for s_order, story in enumerate(data["stories"]):
            conn.execute(
                """INSERT INTO stories (id, title, tagline, synopsis, genre, poster_url, backdrop_url,
                       start_scene_id, featured, version, display_order)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    story["id"], story["title"], story.get("tagline", ""), story["synopsis"], story["genre"],
                    story["posterUrl"], story["backdropUrl"], story["startSceneId"], int(bool(story.get("featured"))),
                    story["version"], s_order,
                ),
            )
            for sc_order, scene in enumerate(story["scenes"]):
                conn.execute(
                    """INSERT INTO scenes (id, story_id, title, video_url, duration_seconds, is_ending,
                           decision_prompt, display_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        scene["id"], story["id"], scene["title"], scene["videoUrl"], float(scene["durationSeconds"]),
                        int(bool(scene["isEnding"])), scene.get("decisionPrompt"), sc_order,
                    ),
                )
            for scene in story["scenes"]:
                for c_order, choice in enumerate(scene.get("choices", [])):
                    conn.execute(
                        """INSERT INTO choices (id, story_id, source_scene_id, target_scene_id, label, display_order)
                           VALUES (?, ?, ?, ?, ?, ?)""",
                        (choice["id"], story["id"], scene["id"], choice["nextSceneId"], choice["label"], c_order),
                    )
        conn.execute(
            "INSERT INTO content_meta (key, value) VALUES ('content_hash', ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (digest,),
        )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return True


def initialize(database_path: Path, content_path: Path) -> dict:
    """Migrate + seed. Safe to run on every startup (Render's disk is ephemeral)."""
    data = load_content(content_path)
    conn = connect(database_path)
    try:
        applied = migrate(conn)
        written = seed(conn, data)
        violations = conn.execute("PRAGMA foreign_key_check").fetchall()
        if violations:
            raise RuntimeError(f"Foreign key violations after seeding: {[tuple(v) for v in violations]}")
        return {"migrations": applied, "seeded": written, "contentHash": content_hash(data)}
    finally:
        conn.close()
