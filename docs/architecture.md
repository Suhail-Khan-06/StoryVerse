# Architecture

## Overview

```
content/stories.json ──► backend (validate ─► migrate ─► seed SQLite) ──► /api/v1/* (read-only JSON)
        │                                                                     │
        └─► scripts/build_fallback.py ─► mobile/src/services/fallback/        │
                                         catalogue.generated.json             ▼
                                                │                mobile/src/services/catalogue.ts
                                                └──────────────► (live first, bundled on failure)
                                                                              │
                                                       TanStack Query cache ◄─┘
                                                                              │
                     screens (src/app) ◄── features ◄── story engine (pure TS) ◄── Zustand stores (AsyncStorage)
```

There is one source of truth for content: `content/stories.json`. Both the
API database and the app's bundled fallback are generated from it, and CI
fails if the committed fallback is stale (`build_fallback.py --check`).

## Story engine (`mobile/src/domain/story-engine`)

The engine is framework-free TypeScript with no imports from React, expo-video
or the stores, so it can be tested in isolation.

- **Model.** A `StoryGraph` is a DAG of `Scene`s. Non-ending scenes have
  choices that point to other scenes in the same story. Endings have no
  choices.
- **Validation** (`validate.ts`, O(V+E)). It checks for:
  - an empty graph or a missing start scene
  - key/id mismatches and duplicate choice ids
  - broken targets and cross-story transitions
  - cycles (iterative three-colour DFS) and unreachable scenes
  - dead ends, endings that have choices, and invalid media
  - no reachable ending

  The same rules are implemented in Python (`backend/app/graph.py`). Both
  run the shared cases in `content/fixtures/graph-cases.json` and must
  produce the exact same set of error codes.
- **Progress.** `StoryProgress` has a phase of `watching`, `choosing` or
  `completed`.
  - `finishScene` only acts while watching, so duplicate "ended" events are
    harmless.
  - `selectChoice` only acts while choosing, and only for a choice on the
    current scene, so repeated taps or a stale callback can't advance the
    story twice.
- **Resume.** `resumeStory` restores saved progress, including a pending
  decision. It starts fresh when the story's version changed or the saved
  state no longer fits the graph, and reports why so the player can tell the
  user.
- **Analysis.** A topological order (Kahn), then dynamic programming over it
  for the min/max runtime and the number of distinct paths.

## API (`backend/`)

- **Schema** (`migrations/001_initial.sql`).
  - `categories`, `stories`, `scenes` and `choices` are normalized.
  - Composite foreign keys (`story_id`, `scene_id`) make it impossible to
    store a choice that jumps to another story.
  - The stories→scenes start-scene foreign key is `DEFERRABLE` so a story
    and its scenes can be inserted in one transaction.
  - A trigger rejects choices on ending scenes.
- **Seeding** is idempotent. It validates the content, hashes it
  canonically, and skips if the hash is unchanged. Otherwise it replaces
  the catalogue in a single `BEGIN IMMEDIATE` transaction.
- **Requests** use read-only connections (`mode=ro`). These use
  `check_same_thread=False` because FastAPI may run a sync dependency and
  the sync endpoint on different threadpool workers. Each connection still
  serves exactly one request.
- **Endpoints**:
  - `GET /api/v1/health`
  - `/stories` (`q`, `genre`, `featured`, `limit`, `offset`)
  - `/stories/featured`
  - `/stories/{id}`
  - `/stories/{id}/graph`
  - `/categories`

  Responses use camelCase JSON, unknown genres return 422 and unknown
  stories 404.
- **CORS** is restricted to the dev origins (8093, 4175) by default. In
  production it is empty unless `CORS_ORIGINS` is set, and a wildcard is
  refused.

## Data access in the app (`mobile/src/services`)

- `config.ts` resolves the API and media base URLs per platform. Production
  builds refuse `localhost`, `10.0.2.2` and plain-HTTP hosts, so a
  misconfigured release can't silently talk to a developer machine.
  `EXPO_PUBLIC_MEDIA_BASE_URL=same-origin` serves media from the web site
  itself. `EXPO_PUBLIC_*` values are compiled into the bundle and visible to
  users, so they never contain secrets.
- `http.ts` sends requests with a 6 s timeout and turns failures into
  typed errors (`timeout`, `network`, `http`, `parse`, `aborted`).
- `catalogue.ts` tries the live API with one retry for transient failures,
  then the bundled catalogue. Results are wrapped as
  `{ data, source: 'live' | 'bundled' }`, and the connectivity store drives
  the banner. A live **404 is authoritative** and is never replaced by
  bundled data.
- `queries.ts` holds the TanStack Query keys and hooks. Bundled results go
  stale faster (20 s) than live ones (5 min), so the app reconnects soon
  after the API comes back.

## State and persistence (`mobile/src/stores`)

Three Zustand stores are persisted to AsyncStorage (localStorage on web),
each under a versioned key:

- `storyverse/progress` holds progress per story, discovered endings and
  history.
- `storyverse/library` holds the watchlist.
- `storyverse/preferences` holds mute and motion.

On load, each store's `sanitize` keeps valid records and drops invalid ones,
so one corrupt entry doesn't wipe the rest. Components subscribe to narrow
selectors, such as a single story's progress, to avoid re-rendering lists.

## Player lifecycle (`mobile/src/features/player`)

- **`PlayerScreen`** owns a `usePlayerSession` and renders one `ScenePlayer`
  per scene with
  `key = sceneId:attempt:startedAt`. The remount gives every scene a fresh
  `useVideoPlayer`, so events from a previous source can't reach the new
  scene. `useVideoPlayer` releases the old player on unmount.
- **`usePlayerSession`** keeps progress in state, for rendering, and in a
  ref that handlers read synchronously. That way two taps in the same frame
  both see the updated phase, and the engine rejects the second. Playback
  position lives in a ref and is persisted every 5 s, on blur, on
  backgrounding and on unmount, never per frame.
- **Re-renders.** Only `PlayerBottomBar` subscribes to `timeUpdate`, so the
  screen doesn't re-render as playback advances.
- **Web autoplay.** If `play()` doesn't take effect, the player retries
  muted and shows "tap to unmute". If that is blocked too, it shows a large
  play button so the next tap counts as a user gesture.
- **Controls** fade with Reanimated (or instantly when reduced motion is
  on), and the seek bar uses a Gesture Handler 3 pan gesture with worklets.
  Keyboard (Space, k, arrows, m, Escape, number keys for choices) and
  screen-reader adjust actions are alternatives to dragging.
