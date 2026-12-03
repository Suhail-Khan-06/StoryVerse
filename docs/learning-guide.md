# Learning guide

This is a suggested reading order for someone new to the codebase, with the
idea each step teaches and a small exercise to check your understanding.

## 1. Content is data

Start with `content/stories.json`. Each story has scenes, each scene has
choices, and a choice points at another scene's `id`. Sketch The Signal on
paper: there are 5 scenes and 2 endings, and you should be able to trace 5
distinct paths.

*Exercise:* find the path that visits `signal-02` second-to-last after
first leaving the plateau.

## 2. A pure engine

Next read `mobile/src/domain/story-engine/`, in this order: `types.ts`,
`engine.ts`, `validate.ts`, `analysis.ts`. Notice that nothing in it
imports React. Every transition is a function from `(graph, progress)` to
new progress, and invalid transitions come back as typed errors instead of
throwing.

*Exercise:* in `engine.test.ts`, write a test proving that a choice made
during `watching` is rejected. Then read the existing one.

## 3. Same rules, two languages

Compare `backend/app/graph.py` with `validate.ts`. Both run
`content/fixtures/graph-cases.json`. Add a case to the fixture file and
watch both test suites pick it up.

## 4. The database enforces invariants too

In `backend/app/migrations/001_initial.sql`, look at how the composite
foreign keys make a cross-story choice impossible at the storage layer.
Then look at the trigger that forbids choices on endings.
`tests/test_database.py` shows each rule rejecting bad data.

## 5. Talking to the network honestly

Follow one request in `mobile/src/services/`. `queries.ts` calls
`catalogue.ts`, which calls `http.ts`, and `config.ts` supplies the URL.
Find the line that stops a 404 from being masked by bundled data, and
think about why that matters.

*Exercise:* block `/api/v1/**` in the browser's DevTools and watch the
banner appear, then unblock it and press Retry.

## 6. Persisted client state

`mobile/src/stores/persistence.ts` sets the policy: versioned keys, a
sanitizer and partial recovery. Read `progressStore.ts`, then
`stores.test.ts`, which feeds it corrupted storage.

## 7. The player

Read these in order:

1. `PlayerScreen.tsx`. Pay attention to the `key` on `ScenePlayer`; it's
   the most important line for correctness.
2. `usePlayerSession.ts`. Note why both state and a ref are kept, and why
   position isn't saved every frame.
3. `ScenePlayer.tsx`. It handles the expo-video events, the web autoplay
   fallback and control visibility.
4. `SeekBar.tsx`. It's a Gesture Handler 3 pan gesture whose callbacks are
   worklets running on the UI thread, with `scheduleOnRN` used to call back
   into React.

*Exercise:* explain why a late `playToEnd` from scene 1 can't affect
scene 2. There are two independent reasons.

## 8. Tests at three levels

Compare a unit test (`engine.test.ts`), a screen test
(`src/__tests__/screens.test.tsx`, rendered with
`expo-router/testing-library`) and an end-to-end test
(`e2e/playback.spec.ts`). Each catches bugs the others can't.
