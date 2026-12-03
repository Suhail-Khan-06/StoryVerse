import type { Choice, EngineResult, ResumeResult, Scene, StoryGraph, StoryPhase, StoryProgress } from './types';

/**
 * Pure state transitions for a branching story. Every function returns a new
 * progress object and never mutates its input, which keeps React state updates
 * and persistence predictable and makes the rules unit-testable in isolation.
 */

export function initializeStory(graph: StoryGraph, now: number): StoryProgress {
  return {
    storyId: graph.storyId,
    graphVersion: graph.version,
    currentSceneId: graph.startSceneId,
    playbackPosition: 0,
    phase: 'watching',
    visitedSceneIds: [graph.startSceneId],
    selectedChoiceIds: [],
    startedAt: now,
    updatedAt: now,
  };
}

export const restartStory = initializeStory;

export function getScene(graph: StoryGraph, sceneId: string): Scene | undefined {
  return graph.scenes[sceneId];
}

export function getCurrentScene(graph: StoryGraph, progress: StoryProgress): Scene | undefined {
  return graph.scenes[progress.currentSceneId];
}

/** Choices the viewer may pick right now (empty unless the phase is `choosing`). */
export function getAvailableChoices(graph: StoryGraph, progress: StoryProgress): Choice[] {
  if (progress.phase !== 'choosing') return [];
  return getCurrentScene(graph, progress)?.choices ?? [];
}

/**
 * The current scene's video reached its end. Moves `watching` to `choosing`
 * (or `completed` for an ending). Calling it again in any other phase is a
 * no-op, which makes duplicate media "ended" events harmless.
 */
export function finishScene(graph: StoryGraph, progress: StoryProgress, now: number): StoryProgress {
  if (progress.phase !== 'watching') return progress;
  const scene = getCurrentScene(graph, progress);
  if (!scene) return progress;
  const phase: StoryPhase = scene.isEnding ? 'completed' : 'choosing';
  return { ...progress, phase, playbackPosition: scene.durationSeconds, updatedAt: now };
}

/**
 * Apply a decision. Rejected unless the story is waiting for a choice and the
 * choice belongs to the current scene, so repeated taps or a stale callback
 * that fires after the transition cannot advance the story twice.
 */
export function selectChoice(graph: StoryGraph, progress: StoryProgress, choiceId: string, now: number): EngineResult {
  if (progress.storyId !== graph.storyId) {
    return { ok: false, progress, error: { code: 'WRONG_STORY', message: 'Progress belongs to a different story' } };
  }
  if (progress.phase !== 'choosing') {
    return { ok: false, progress, error: { code: 'NOT_AWAITING_CHOICE', message: `Cannot choose while ${progress.phase}` } };
  }
  const scene = getCurrentScene(graph, progress);
  const choice = scene?.choices.find((c) => c.id === choiceId);
  if (!scene || !choice) {
    return { ok: false, progress, error: { code: 'UNKNOWN_CHOICE', message: `Choice '${choiceId}' is not available here` } };
  }
  if (!graph.scenes[choice.nextSceneId]) {
    return { ok: false, progress, error: { code: 'MISSING_TARGET', message: `Scene '${choice.nextSceneId}' does not exist` } };
  }
  return {
    ok: true,
    progress: {
      ...progress,
      currentSceneId: choice.nextSceneId,
      phase: 'watching',
      playbackPosition: 0,
      visitedSceneIds: [...progress.visitedSceneIds, choice.nextSceneId],
      selectedChoiceIds: [...progress.selectedChoiceIds, choice.id],
      updatedAt: now,
    },
  };
}

/** Record the playback position (clamped to the scene) while watching. */
export function updatePlayback(graph: StoryGraph, progress: StoryProgress, position: number, now: number): StoryProgress {
  if (progress.phase !== 'watching' || !Number.isFinite(position)) return progress;
  const scene = getCurrentScene(graph, progress);
  const max = scene?.durationSeconds ?? position;
  const clamped = Math.min(Math.max(0, position), max);
  if (Math.abs(clamped - progress.playbackPosition) < 0.01) return progress;
  return { ...progress, playbackPosition: clamped, updatedAt: now };
}

export function isCompleted(progress: StoryProgress): boolean {
  return progress.phase === 'completed';
}

/** The ending scene reached, if the story is complete. */
export function reachedEnding(graph: StoryGraph, progress: StoryProgress): Scene | undefined {
  if (progress.phase !== 'completed') return undefined;
  const scene = getCurrentScene(graph, progress);
  return scene?.isEnding ? scene : undefined;
}

/**
 * Restore saved progress against the current graph.
 *  - nothing saved                         -> fresh start
 *  - different story or graph version      -> fresh start ('reset-version')
 *  - scene missing / phase inconsistent    -> fresh start ('reset-invalid')
 *  - otherwise resume, including a pending decision (phase 'choosing')
 */
export function resumeStory(graph: StoryGraph, saved: StoryProgress | undefined | null, now: number): ResumeResult {
  if (!saved) return { progress: initializeStory(graph, now), status: 'fresh' };
  if (saved.storyId !== graph.storyId || saved.graphVersion !== graph.version) {
    return { progress: initializeStory(graph, now), status: 'reset-version' };
  }
  const scene = graph.scenes[saved.currentSceneId];
  const phaseOk =
    !!scene &&
    ((saved.phase === 'watching') ||
      (saved.phase === 'choosing' && !scene.isEnding && scene.choices.length > 0) ||
      (saved.phase === 'completed' && scene.isEnding));
  if (!scene || !phaseOk) {
    return { progress: initializeStory(graph, now), status: 'reset-invalid' };
  }
  const visited = saved.visitedSceneIds.filter((id) => id in graph.scenes);
  const position = Number.isFinite(saved.playbackPosition)
    ? Math.min(Math.max(0, saved.playbackPosition), scene.durationSeconds)
    : 0;
  return {
    status: 'resumed',
    progress: {
      ...saved,
      playbackPosition: position,
      visitedSceneIds: visited.length > 0 ? visited : [saved.currentSceneId],
    },
  };
}
