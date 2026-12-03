# Testing

| Suite | Tool | Count | Command |
|---|---|---|---|
| API, schema, seeding, media | pytest | 53 | `cd backend && ../.venv/Scripts/python -m pytest` |
| Engine, services, stores, hooks, components, screens | Jest + RNTL | 95 (9 files) | `cd mobile && npx jest` |
| Browser end-to-end | Playwright | 18 (4 files) | `cd mobile && PW_CHANNEL=chrome npx playwright test` |

Lint and types: `npx expo lint` and `npx tsc --noEmit`, both clean.

## Backend (pytest)

- **API.** Covers health, list, search (including literal `%` and `_`, and
  SQL-injection strings), genre and featured filters, 422 validation,
  pagination, detail and 404, graph validity, categories, read-only methods
  (405), CORS and OpenAPI.
- **Database.**
  - Seeding is idempotent and reproducible, and replaces on change.
  - Foreign key and trigger enforcement: cross-story choices, missing
    targets, choices from endings, self-loops, the deferred start-scene key
    and positive durations.
  - Connections opened read-only can't write.
- **Shared fixtures.** The 14 graph cases in
  `content/fixtures/graph-cases.json` must produce exactly the listed error
  codes. Jest runs the same file.
- **Media.** Every referenced file exists, the manifest durations match,
  `/media` answers Range requests with 206, and the MP4s are faststart
  (`moov` before `mdat`).
- **Concurrency regression.** 60 concurrent requests run across threadpool
  workers (see the `check_same_thread` note in
  [architecture.md](architecture.md)).

## App (Jest)

`jest.setup.ts` uses the libraries' official mocks: Reanimated
`setUpTests()` with its Jest resolver, the Worklets mock, Gesture Handler's
`jestSetup` and AsyncStorage's mock. expo-video, which has no JS
implementation, is replaced by a small event-emitting fake player
(`src/test/expoVideoMock.tsx`).

- **Engine.** Both endings of The Signal and the convergent path. Rejects
  choices while playing, choices from another scene, repeats and the wrong
  story. Also covers missing targets, duplicate "ended" events, position
  clamping, restart, resume cases (fresh, mid-scene, pending decision,
  version reset, invalid reset) and graph analysis (5 paths, 52–70 s).
- **Services.**
  - Endpoint resolution per platform and the production host guard.
  - Catalogue fallback semantics: retry, bundled data tagged as bundled, a
    404 never masked, no fallback on a 4xx, the unconfigured build.
  - Timeouts versus cancellation, and bundled search.
- **Stores.** Persistence keys and versions, rehydration with corrupted
  records (partial recovery), unparseable JSON, watchlist semantics and
  preference sanitizing.
- **`usePlayerSession`.** Stale events from the previous scene, two choices
  in one frame, interval saves (no write per position report) and a flush
  on unmount.
- **Components.** Choice overlay locking and unlocking, the ending panel,
  and player top-bar accessibility.
- **Screens** are rendered through `expo-router/testing-library` with the
  catalogue mocked at the module boundary. Covers Explore (list, debounced
  search, chip filters, no-results, error with retry), Library (empty
  state, watchlist removal) and details (locked or revealed endings,
  watchlist toggle).

## End-to-end (Playwright)

The specs drive the real app against the real API and assert on the real
`<video>` element: `readyState`, decoded width, advancing `currentTime`.
Nothing about playback is mocked. Scenes are fast-forwarded by seeking near
the end, so the browser fires a genuine `ended` event.

- `playback.spec.ts`: both endings of The Signal with exact saved paths,
  rapid repeated clicks, pause, mute and seek, including the keyboard.
- `catalogue.spec.ts`: discover → details → watchlist → library across a
  reload, debounced search with URL sync, a pending decision surviving a
  reload, resuming from the saved position, and not-found.
- `fallback.spec.ts`: the API blocked with `page.route`, so the labelled
  bundled catalogue appears, playback still works, offline search works
  and Retry recovers.
- `responsive.spec.ts`: no console errors, left rail on desktop versus
  bottom tabs on a Pixel 7 viewport, no horizontal overflow, and player
  deep links.

**Why Google Chrome:** Playwright's bundled Chromium is built without
proprietary codecs and can't decode H.264. `PW_CHANNEL=chrome` uses the
installed Google Chrome, which GitHub's `ubuntu-latest` runners also
provide.

Run it locally with the API on 8013 and `npm run web` on 8093.
`E2E_BASE_URL` points the suite elsewhere.

## Not covered by automation

- Native Android/iOS playback and gestures. These are checked manually on a
  device or emulator; see [deployment.md](deployment.md).
- Screen-reader announcements on real devices.
