"""Migration, seeding and integrity tests for the SQLite layer."""
from __future__ import annotations

import copy
import json
import sqlite3

import pytest

from app.config import REPO_ROOT
from app.db import connect, content_hash, initialize, load_content, migrate, seed
from app.graph import duration_range, story_to_graph, validate_catalogue, validate_graph

FIXTURES = json.loads((REPO_ROOT / "content" / "fixtures" / "graph-cases.json").read_text(encoding="utf-8"))


def table_dump(path):
    conn = connect(path)
    try:
        out = {}
        for table in ("categories", "stories", "scenes", "choices", "content_meta"):
            out[table] = [tuple(r) for r in conn.execute(f"SELECT * FROM {table} ORDER BY 1")]
        return out
    finally:
        conn.close()


def test_seed_is_idempotent_and_reproducible(tmp_path, settings):
    a, b = tmp_path / "a.db", tmp_path / "b.db"
    first = initialize(a, settings.content_path)
    again = initialize(a, settings.content_path)
    assert first["seeded"] is True and first["migrations"] == ["001_initial.sql"]
    assert again["seeded"] is False and again["migrations"] == []
    initialize(b, settings.content_path)
    assert table_dump(a) == table_dump(b)


def test_seed_replaces_content_when_it_changes(tmp_path, content):
    db = tmp_path / "c.db"
    conn = connect(db)
    migrate(conn)
    assert seed(conn, content) is True
    changed = copy.deepcopy(content)
    changed["stories"][0]["title"] = "The Signal (Director's Cut)"
    assert seed(conn, changed) is True
    assert conn.execute("SELECT title FROM stories WHERE id='the-signal'").fetchone()[0] == "The Signal (Director's Cut)"
    assert conn.execute("SELECT COUNT(*) FROM stories").fetchone()[0] == 3
    conn.close()


def test_foreign_keys_and_integrity(tmp_path, settings):
    db = tmp_path / "i.db"
    initialize(db, settings.content_path)
    conn = connect(db)
    assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    assert conn.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    conn.close()


@pytest.fixture()
def seeded(tmp_path, settings):
    db = tmp_path / "x.db"
    initialize(db, settings.content_path)
    conn = connect(db)
    yield conn
    conn.close()


def test_choice_cannot_cross_stories(seeded):
    with pytest.raises(sqlite3.IntegrityError):
        seeded.execute(
            "INSERT INTO choices (id, story_id, source_scene_id, target_scene_id, label, display_order) "
            "VALUES ('bad', 'the-signal', 'signal-01', 'door-01', 'Jump', 9)"
        )


def test_choice_target_must_exist(seeded):
    with pytest.raises(sqlite3.IntegrityError):
        seeded.execute(
            "INSERT INTO choices (id, story_id, source_scene_id, target_scene_id, label, display_order) "
            "VALUES ('bad', 'the-signal', 'signal-01', 'missing', 'Jump', 9)"
        )


def test_ending_cannot_have_choices(seeded):
    with pytest.raises(sqlite3.IntegrityError, match="ending scenes cannot have choices"):
        seeded.execute(
            "INSERT INTO choices (id, story_id, source_scene_id, target_scene_id, label, display_order) "
            "VALUES ('bad', 'the-signal', 'signal-ending-lost', 'signal-01', 'Again', 0)"
        )


def test_self_loop_rejected(seeded):
    with pytest.raises(sqlite3.IntegrityError):
        seeded.execute(
            "INSERT INTO choices (id, story_id, source_scene_id, target_scene_id, label, display_order) "
            "VALUES ('loop', 'the-signal', 'signal-02', 'signal-02', 'Again', 9)"
        )


def test_start_scene_must_belong_to_story(seeded):
    seeded.execute("BEGIN")
    seeded.execute("UPDATE stories SET start_scene_id = 'door-01' WHERE id = 'the-signal'")
    with pytest.raises(sqlite3.IntegrityError):
        seeded.execute("COMMIT")  # deferred FK checked at commit
    seeded.execute("ROLLBACK")


def test_non_positive_duration_rejected(seeded):
    with pytest.raises(sqlite3.IntegrityError):
        seeded.execute("UPDATE scenes SET duration_seconds = 0 WHERE id = 'signal-01'")


def test_read_only_connection_cannot_write(tmp_path, settings):
    db = tmp_path / "ro.db"
    initialize(db, settings.content_path)
    conn = connect(db, read_only=True)
    with pytest.raises(sqlite3.OperationalError):
        conn.execute("DELETE FROM stories")
    conn.close()


def test_content_hash_ignores_key_order(content):
    reordered = json.loads(json.dumps(content, sort_keys=True))
    assert content_hash(reordered) == content_hash(content)


# --- graph integrity -------------------------------------------------------

def test_canonical_content_is_valid(settings, content):
    assert validate_catalogue(content) == []
    load_content(settings.content_path)  # does not raise


@pytest.mark.parametrize("case", FIXTURES["cases"], ids=lambda c: c["name"])
def test_shared_graph_fixtures(case):
    got = sorted({e.code for e in validate_graph(case["graph"])})
    assert got == sorted(set(case["errors"]))


def test_signal_endings_are_distinct_and_reachable(content):
    graph = story_to_graph(next(s for s in content["stories"] if s["id"] == "the-signal"))
    first = graph["scenes"]["signal-01"]["choices"]
    assert len(first) == 2 and first[0]["nextSceneId"] != first[1]["nextSceneId"]
    # each first-scene branch reaches its own distinct ending directly
    assert {c["nextSceneId"] for c in graph["scenes"]["signal-02"]["choices"]} >= {"signal-ending-contact"}
    assert {c["nextSceneId"] for c in graph["scenes"]["signal-03"]["choices"]} >= {"signal-ending-lost"}
    assert duration_range(graph) == (52.0, 70.0)


def test_catalogue_detects_duplicate_scene_ids_across_stories(content):
    broken = copy.deepcopy(content)
    broken["stories"][1]["scenes"][0]["id"] = "signal-01"
    broken["stories"][1]["startSceneId"] = "signal-01"
    assert any("Duplicate scene id 'signal-01'" in p for p in validate_catalogue(broken))


def test_catalogue_detects_cross_story_choice(content):
    broken = copy.deepcopy(content)
    broken["stories"][0]["scenes"][1]["choices"][0]["nextSceneId"] = "door-01"
    problems = validate_catalogue(broken)
    assert any("CROSS_STORY_TRANSITION" in p for p in problems)


def test_invalid_content_refuses_to_seed(tmp_path, content):
    broken = copy.deepcopy(content)
    broken["stories"][0]["scenes"][3]["choices"] = [{"id": "x", "label": "x", "nextSceneId": "signal-01"}]
    path = tmp_path / "bad.json"
    path.write_text(json.dumps(broken), encoding="utf-8")
    with pytest.raises(ValueError, match="ENDING_HAS_CHOICES"):
        load_content(path)


def test_media_files_exist_for_every_scene(content):
    """Every referenced video and image is present in content/ (media is committed)."""
    missing = []
    for story in content["stories"]:
        for key in ("posterUrl", "backdropUrl"):
            if not (REPO_ROOT / "content" / story[key]).exists():
                missing.append(story[key])
        for scene in story["scenes"]:
            if not (REPO_ROOT / "content" / scene["videoUrl"]).exists():
                missing.append(scene["videoUrl"])
    assert missing == []


def test_manifest_durations_match_content(content):
    manifest = json.loads((REPO_ROOT / "content" / "media" / "manifest.json").read_text(encoding="utf-8"))
    by_path = {f["path"]: f for f in manifest["files"]}
    for story in content["stories"]:
        for scene in story["scenes"]:
            entry = by_path[scene["videoUrl"]]
            assert abs(entry["durationSeconds"] - scene["durationSeconds"]) < 0.25, scene["id"]
            assert entry["bytes"] < 25 * 1024 * 1024
