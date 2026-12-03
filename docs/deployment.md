# Deployment

Nothing in this document has been deployed yet. Every step below needs the
repository owner's accounts and approval. The free tiers are enough; no
paid resources are needed.

## Environment variables

| Where | Variable | Purpose |
|---|---|---|
| App build | `EXPO_PUBLIC_API_BASE_URL` | Public HTTPS URL of the API (e.g. the Render URL). |
| App build | `EXPO_PUBLIC_MEDIA_BASE_URL` | Media origin. `same-origin` for the web export; the Pages URL for native builds. |
| API | `APP_ENV` | `production` turns on the strict defaults. |
| API | `CORS_ORIGINS` | Comma-separated allowed web origins, e.g. `https://storyverse.pages.dev`. |
| API | `SERVE_MEDIA` | `false` in production (Pages serves the media). |
| API | `DATABASE_PATH` | SQLite file; rebuilt from `content/stories.json` at startup. |

`EXPO_PUBLIC_*` values are compiled into the JavaScript bundle and readable
by anyone, so they must never contain secrets. The app needs none: the API
is public and read-only.

Production builds ignore an API or media URL that is plain HTTP or points
at `localhost` or `10.0.2.2`, and fall back to the clearly labelled bundled
catalogue. This is deliberate. It keeps Android's default network security
(no cleartext traffic) intact instead of weakening it to reach a dev
server.

## Web: Cloudflare Pages

```bash
cd mobile
EXPO_PUBLIC_MEDIA_BASE_URL=same-origin EXPO_PUBLIC_API_BASE_URL=https://<api-host> npm run export:web
npm run preview:web      # local check at http://127.0.0.1:4175
```

`export:web` runs `expo export --platform web` and then copies
`content/media` into `dist/media`. `public/_redirects` gives the SPA
fallback, and `public/_headers` sets the caching and security headers.

In the Pages project, use these settings:

- Build command: `cd mobile && npm ci && npm run export:web`
- Output directory: `mobile/dist`
- Environment variables: the two `EXPO_PUBLIC_*` values above, plus
  `NODE_VERSION=22`.

Alternatively, `wrangler pages deploy mobile/dist` uploads the export
built by CI.

Locally verified: the export builds (34 MB including media). Served by
`preview:web`, it shows the labelled bundled catalogue (no API configured),
plays same-origin H.264 video and logs no console errors.

## API: Render (free web service)

`render.yaml` is a Blueprint. After connecting the repository in Render,
set `CORS_ORIGINS` to the Pages URL. Health is checked at
`/api/v1/health`.

Free instances sleep when idle. The first request after a sleep can take
a while, and the app shows the bundled catalogue until the API answers,
then switches back to live data on Retry or the next refetch.

## Android

### Development build on the emulator or a device

```bash
cd mobile
npx expo run:android --port 8093      # prebuild + Gradle debug build, then Metro on 8093
```

In development the app reaches the API through `10.0.2.2:8013` on the
emulator, or the Metro host's LAN address on a device.

### Preview APK

There are three ways to build one:

- **GitHub Actions** (`.github/workflows/android.yml`, manual): runs
  `expo prebuild` and then `gradlew assembleRelease`, and uploads the APK
  as an artifact.
- **Locally**, on the same steps:
  `npx expo prebuild -p android --no-install && cd android && ./gradlew assembleRelease`.
- **EAS** (`eas.json`, `preview` profile): `npx eas-cli@latest build -p android --profile preview`.
  This needs an Expo account login and uses the free build queue. Don't
  pick a paid priority build. `eas build --local` isn't officially
  supported on Windows, so use the Gradle path or a Linux or macOS machine.

The template's release build type is signed with the **debug keystore**
that prebuild generates, so it's suitable only for sideloading and testing.
For a store upload, create an upload keystore **outside the repository**,
keep its passwords in a password manager or in CI secrets, and reference
it through Gradle properties. Keystores, `.jks`, `.p12` and
`keystore.properties` are all git-ignored.

A release APK needs a public HTTPS API and media URL to show live data and
play video. Without them it shows the bundled catalogue, and the player
explains that no media server is configured.

## CI (GitHub Actions)

`.github/workflows/ci.yml` runs backend validation and pytest, checks the
bundled fallback is fresh, runs lint, types and Jest, builds the web
export as an artifact, and runs Playwright against real servers in Google
Chrome. The first run on GitHub
([47169642683](https://github.com/Suhail-Khan-06/StoryVerse/actions/runs/47169642683))
passed all four jobs.
