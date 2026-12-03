"""Read-only catalogue queries. Every query is parameterised (no string-built SQL
from user input); LIKE wildcards in search text are escaped."""
from __future__ import annotations

import sqlite3

from . import schemas
from .graph import duration_range


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def load_graph(conn: sqlite3.Connection, story_id: str) -> schemas.StoryGraph | None:
    story = conn.execute("SELECT id, version, start_scene_id FROM stories WHERE id = ?", (story_id,)).fetchone()
    if story is None:
        return None
    scenes = conn.execute(
        "SELECT id, story_id, title, video_url, duration_seconds, is_ending, decision_prompt "
        "FROM scenes WHERE story_id = ? ORDER BY display_order",
        (story_id,),
    ).fetchall()
    choices = conn.execute(
        "SELECT id, source_scene_id, target_scene_id, label FROM choices WHERE story_id = ? "
        "ORDER BY source_scene_id, display_order",
        (story_id,),
    ).fetchall()
    by_source: dict[str, list[schemas.Choice]] = {}
    for c in choices:
        by_source.setdefault(c["source_scene_id"], []).append(
            schemas.Choice(id=c["id"], label=c["label"], next_scene_id=c["target_scene_id"])
        )
    return schemas.StoryGraph(
        story_id=story["id"],
        version=story["version"],
        start_scene_id=story["start_scene_id"],
        scenes={
            s["id"]: schemas.Scene(
                id=s["id"],
                story_id=s["story_id"],
                title=s["title"],
                video_url=s["video_url"],
                duration_seconds=s["duration_seconds"],
                is_ending=bool(s["is_ending"]),
                decision_prompt=s["decision_prompt"],
                choices=by_source.get(s["id"], []),
            )
            for s in scenes
        },
    )


def _summaries(conn: sqlite3.Connection, rows: list[sqlite3.Row]) -> list[schemas.StoryDetail]:
    out: list[schemas.StoryDetail] = []
    for row in rows:
        graph = load_graph(conn, row["id"])
        assert graph is not None
        g = graph.model_dump(by_alias=True)
        lo, hi = duration_range(g)
        endings = [schemas.EndingRef(id=s.id, title=s.title) for s in graph.scenes.values() if s.is_ending]
        out.append(
            schemas.StoryDetail(
                id=row["id"],
                title=row["title"],
                tagline=row["tagline"],
                synopsis=row["synopsis"],
                genre=row["genre"],
                genre_name=row["genre_name"],
                poster_url=row["poster_url"],
                backdrop_url=row["backdrop_url"],
                featured=bool(row["featured"]),
                version=row["version"],
                scene_count=len(graph.scenes),
                ending_count=len(endings),
                endings=endings,
                duration=schemas.DurationRange(min_seconds=lo, max_seconds=hi),
                start_scene_id=row["start_scene_id"],
            )
        )
    return out


_STORY_SELECT = (
    "SELECT s.id, s.title, s.tagline, s.synopsis, s.genre, c.name AS genre_name, s.poster_url, s.backdrop_url, "
    "s.featured, s.version, s.start_scene_id FROM stories s JOIN categories c ON c.id = s.genre"
)


def list_stories(
    conn: sqlite3.Connection,
    q: str | None = None,
    genre: str | None = None,
    featured: bool | None = None,
    limit: int = 20,
    offset: int = 0,
) -> tuple[list[schemas.StorySummary], int]:
    where: list[str] = []
    params: list[object] = []
    if q:
        like = f"%{_escape_like(q.strip())}%"
        where.append("(s.title LIKE ? ESCAPE '\\' OR s.synopsis LIKE ? ESCAPE '\\' OR s.tagline LIKE ? ESCAPE '\\')")
        params += [like, like, like]
    if genre:
        where.append("s.genre = ?")
        params.append(genre)
    if featured is not None:
        where.append("s.featured = ?")
        params.append(int(featured))
    clause = f" WHERE {' AND '.join(where)}" if where else ""
    total = conn.execute(f"SELECT COUNT(*) FROM stories s{clause}", params).fetchone()[0]
    rows = conn.execute(
        f"{_STORY_SELECT}{clause} ORDER BY s.display_order LIMIT ? OFFSET ?", [*params, limit, offset]
    ).fetchall()
    details = _summaries(conn, rows)
    return [schemas.StorySummary(**d.model_dump(exclude={"start_scene_id"})) for d in details], total


def get_story(conn: sqlite3.Connection, story_id: str) -> schemas.StoryDetail | None:
    rows = conn.execute(f"{_STORY_SELECT} WHERE s.id = ?", (story_id,)).fetchall()
    found = _summaries(conn, rows)
    return found[0] if found else None


def get_featured(conn: sqlite3.Connection) -> schemas.StoryDetail | None:
    rows = conn.execute(f"{_STORY_SELECT} WHERE s.featured = 1 ORDER BY s.display_order LIMIT 1").fetchall()
    found = _summaries(conn, rows)
    return found[0] if found else None


def list_categories(conn: sqlite3.Connection) -> list[schemas.Category]:
    rows = conn.execute(
        "SELECT c.id, c.name, c.description, COUNT(s.id) AS story_count FROM categories c "
        "LEFT JOIN stories s ON s.genre = c.id GROUP BY c.id ORDER BY c.display_order"
    ).fetchall()
    return [schemas.Category(id=r["id"], name=r["name"], description=r["description"], story_count=r["story_count"]) for r in rows]


def category_exists(conn: sqlite3.Connection, category_id: str) -> bool:
    return conn.execute("SELECT 1 FROM categories WHERE id = ?", (category_id,)).fetchone() is not None


def story_count(conn: sqlite3.Connection) -> int:
    return conn.execute("SELECT COUNT(*) FROM stories").fetchone()[0]


def stored_content_hash(conn: sqlite3.Connection) -> str:
    row = conn.execute("SELECT value FROM content_meta WHERE key = 'content_hash'").fetchone()
    return row["value"] if row else ""
