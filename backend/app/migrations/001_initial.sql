-- 001: normalized read-only story catalogue.
-- Same-story relationships are enforced with composite foreign keys that
-- reference scenes(story_id, id). The stories -> scenes start-scene reference
-- is DEFERRABLE because stories and scenes reference each other.

CREATE TABLE categories (
    id            TEXT PRIMARY KEY CHECK (length(id) > 0),
    name          TEXT NOT NULL CHECK (length(name) > 0),
    description   TEXT NOT NULL DEFAULT '',
    display_order INTEGER NOT NULL
);

CREATE TABLE stories (
    id             TEXT PRIMARY KEY CHECK (length(id) > 0),
    title          TEXT NOT NULL CHECK (length(title) > 0),
    tagline        TEXT NOT NULL DEFAULT '',
    synopsis       TEXT NOT NULL,
    genre          TEXT NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
    poster_url     TEXT NOT NULL,
    backdrop_url   TEXT NOT NULL,
    start_scene_id TEXT NOT NULL,
    featured       INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
    version        INTEGER NOT NULL CHECK (version >= 1),
    display_order  INTEGER NOT NULL,
    FOREIGN KEY (id, start_scene_id) REFERENCES scenes (story_id, id) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE scenes (
    id               TEXT PRIMARY KEY CHECK (length(id) > 0),
    story_id         TEXT NOT NULL REFERENCES stories (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    title            TEXT NOT NULL,
    video_url        TEXT NOT NULL CHECK (length(video_url) > 0),
    duration_seconds REAL NOT NULL CHECK (duration_seconds > 0),
    is_ending        INTEGER NOT NULL CHECK (is_ending IN (0, 1)),
    decision_prompt  TEXT,
    display_order    INTEGER NOT NULL,
    UNIQUE (story_id, id)
);

CREATE TABLE choices (
    id              TEXT PRIMARY KEY CHECK (length(id) > 0),
    story_id        TEXT NOT NULL REFERENCES stories (id) ON DELETE CASCADE,
    source_scene_id TEXT NOT NULL,
    target_scene_id TEXT NOT NULL,
    label           TEXT NOT NULL CHECK (length(label) > 0),
    display_order   INTEGER NOT NULL,
    CHECK (source_scene_id <> target_scene_id),
    UNIQUE (source_scene_id, display_order),
    FOREIGN KEY (story_id, source_scene_id) REFERENCES scenes (story_id, id) ON DELETE CASCADE,
    FOREIGN KEY (story_id, target_scene_id) REFERENCES scenes (story_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_stories_genre ON stories (genre);
CREATE INDEX idx_stories_featured ON stories (featured, display_order);
CREATE INDEX idx_scenes_story ON scenes (story_id, display_order);
CREATE INDEX idx_choices_source ON choices (story_id, source_scene_id, display_order);
CREATE INDEX idx_choices_target ON choices (story_id, target_scene_id);

-- Ending scenes may never offer choices.
CREATE TRIGGER trg_choices_not_from_ending
BEFORE INSERT ON choices
WHEN (SELECT is_ending FROM scenes WHERE id = NEW.source_scene_id) = 1
BEGIN
    SELECT RAISE(ABORT, 'ending scenes cannot have choices');
END;

CREATE TABLE content_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
