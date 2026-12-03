# StoryVerse: notes for coding agents

Read `README.md` and `docs/architecture.md` first. `mobile/AGENTS.md` has
Expo-specific rules: use versioned Expo docs, `npx expo install`, and keep
routes in `src/app/`.

## Ports (fixed; other projects use the usual defaults)
- Expo dev server: **8093**. FastAPI: **8013**. Production web preview: **4175**.

## Commands
```bash
# backend (repo-root venv)
cd backend && ../.venv/Scripts/python -m pytest
cd backend && ../.venv/Scripts/python -m uvicorn app.main:app --port 8013
# mobile
cd mobile && npx expo lint && npx tsc --noEmit && npx jest
cd mobile && npm run web
cd mobile && PW_CHANNEL=chrome npx playwright test    # needs API + web running
# content
python scripts/build_fallback.py            # after editing content/stories.json
python scripts/build_fallback.py --check    # CI freshness check
```

## Rules of this codebase
- `content/stories.json` is the only source of story data. After editing
  it, regenerate the bundled fallback, and re-render media if scenes or
  narration changed.
- The story engine (`mobile/src/domain/story-engine`) stays free of React,
  expo-video and store imports. Graph validation rules must stay identical
  to `backend/app/graph.py`, and shared cases go in
  `content/fixtures/graph-cases.json`.
- Never put per-frame playback data in React or global state. Position lives
  in a ref and is persisted on an interval and on lifecycle events.
- Reanimated shared values use `.get()`/`.set()`, which the React Compiler
  lint rules require. expo-video player property writes go through
  `features/player/playerControl.ts`.
- Bundled data must be labelled (`source: 'bundled'`), and a live 404 must
  never fall back.
- `EXPO_PUBLIC_*` values are public. Never put secrets in them, and don't
  relax the production HTTPS host checks in `services/config.ts`.
- Inside `<Link asChild>`, use `components/LinkPressable` with
  `interactionStyle`, not a `Pressable` with a function `style`. On web the
  router's Slot drops function styles.
- Jest test files don't belong under `src/app/`, because Expo Router would
  treat them as routes.
- No Docker, PostgreSQL, Redux, Firebase, microservices or authentication
  in this MVP.
