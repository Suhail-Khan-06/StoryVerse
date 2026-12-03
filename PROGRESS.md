# Progress

Last updated: 2026-12-03.

## Done and verified locally

- [x] Content: 3 original stories, including The Signal (5 scenes, 2
  endings), 14 shared graph-validation fixtures, and 11 rendered H.264
  scenes plus posters, with a manifest (20.5 MiB total, max 4.9 MB per
  file).
- [x] API: FastAPI + SQLite with an enforced-invariant schema, idempotent
  seeding and read-only endpoints. **pytest: 53 passed.**
- [x] App: Discover, Explore, Details, Library, Settings and the
  interactive player, with responsive navigation (left rail on desktop,
  bottom tabs on mobile).
- [x] Jest: **95 passed (9 suites)**. `expo-doctor`: 20/20 checks. `expo lint`: 0 problems. `tsc`:
  clean.
- [x] Playwright: **18/18 passed** in Google Chrome against the dev server
  and API, with real H.264 playback through both Signal endings. Re-run
  after the React Compiler lint refactor and after the layout fixes below.
- [x] Screenshots: 22 real captures (desktop and phone) in
  `docs/screenshots/`, including the choice overlay, the ending screen and a
  populated Library. The key screens were reviewed by eye.
- [x] Fixed while reviewing those screenshots:
  - Web `Link asChild` rows lost all their styles (Radix `Slot` spreads a
    function-form `style` into `{}`). Fixed with `components/LinkPressable`,
    and a Playwright check now asserts the row layout (it fails without
    the fix).
  - Library and Details columns used `flex: 1` in the phone stack, so a
    section could shrink below its content and overlap the next one.
  - The ending panel's scrim let the video's burned-in ending title ghost
    through behind the panel's own title.
- [x] Web export + local preview (`:4175`): builds; the labelled offline
  catalogue, same-origin video playback and zero console errors checked in
  Chrome.
- [x] **GitHub Actions CI passed on GitHub**: [run 47169642683](https://github.com/Suhail-Khan-06/StoryVerse/actions/runs/47169642683).
  All 4 jobs succeeded: backend pytest, mobile lint/types/Jest, web export,
  and Playwright in Chrome. Repository: https://github.com/Suhail-Khan-06/StoryVerse
- [x] Physical Android phone (Expo Go, development server over the PC's
  hotspot connection, API at the Metro host's LAN address): the app loads and
  runs. The owner went through the checklist (playback with sound, choices,
  both endings, controls, back button, persistence after restart, offline
  fallback) and reported everything working.
- [x] **API live on Render (free)**: https://storyverse-api-58yr.onrender.com.
  Health reports production with 3 stories; CORS allows only the configured
  web origin.
- [x] **Web app live on Cloudflare (Workers static assets, free)**:
  https://storyverse.suhail-khan-300406.workers.dev
  - **Playwright against the live site: 18/18 passed** in Chrome. Live API
    data, real H.264 playback from Cloudflare, both endings, offline
    fallback and responsive layouts.
  - Found on the live site: Cloudflare's asset server ignored `Range`, so
    videos were not seekable. Fixed with a media-only Worker
    (`cloudflare/worker.mjs`, 5 unit tests). Live check: `seekable` 0–18 s,
    and seeking to the end finishes the scene.
  - CI on the fix commit passed:
    [run 47180273967](https://github.com/Suhail-Khan-06/StoryVerse/actions/runs/47180273967).
- [x] EAS profiles written.
- [x] Docs: README, architecture, testing, deployment, media attribution,
  learning guide, demo script.

## Open items

| Item | Status |
|---|---|
| Android dev build / emulator smoke test (`expo run:android`) | Not started. Expo Go on a physical phone covers the JS app; a native build needs several GB of RAM. |
| Release APK via Gradle | Not started (same constraint). |

## Known limitations

- Production builds deliberately refuse HTTP or localhost endpoints, so a
  release APK shows live data and video only once the API and media are on
  public HTTPS.
- Free Render instances sleep, so the first request is slow. Until it
  answers, the app shows the labelled bundled catalogue.
- The `httpx`-based Starlette TestClient emits a deprecation warning
  (Starlette recommends `httpx2`). Harmless for now.
