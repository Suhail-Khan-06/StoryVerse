import { useCallback, useEffect, useRef, useState } from 'react';

import {
  finishScene as engineFinishScene,
  initializeStory,
  resumeStory,
  selectChoice,
  updatePlayback,
  type StoryGraph,
  type StoryProgress,
} from '@/domain/story-engine';
import { useProgressStore } from '@/stores/progressStore';

export const SAVE_INTERVAL_MS = 5000;

/**
 * Owns the story progression for one viewing session.
 *
 * - Progress lives in local state (drives rendering) and in a ref (read
 *   synchronously by event handlers, so two taps in the same frame both see
 *   the already-updated phase and the second is rejected by the engine).
 * - The fast-changing playback position stays in a ref; it is written to the
 *   persisted store only every few seconds and on lifecycle events, never on
 *   every video frame.
 * - Callbacks take the scene id they were created for; events from a scene
 *   that is no longer current are ignored (stale-callback guard).
 */
export function usePlayerSession(graph: StoryGraph) {
  const saveProgress = useProgressStore((s) => s.saveProgress);
  const recordEnding = useProgressStore((s) => s.recordEnding);

  const [resume] = useState(() =>
    resumeStory(graph, useProgressStore.getState().progressByStory[graph.storyId], Date.now()),
  );
  const [progress, setProgress] = useState<StoryProgress>(resume.progress);
  const progressRef = useRef<StoryProgress>(resume.progress);
  const positionRef = useRef<number>(resume.progress.playbackPosition);

  const commit = useCallback(
    (next: StoryProgress) => {
      progressRef.current = next;
      positionRef.current = next.playbackPosition;
      setProgress(next);
      saveProgress(next);
    },
    [saveProgress],
  );

  // Record the session start (also overwrites progress that failed to resume).
  useEffect(() => {
    saveProgress(progressRef.current);
  }, [saveProgress]);

  /** Persist the latest playback position if it changed. */
  const flush = useCallback(() => {
    const current = progressRef.current;
    const next = updatePlayback(graph, current, positionRef.current, Date.now());
    if (next !== current) {
      progressRef.current = next;
      saveProgress(next);
    }
  }, [graph, saveProgress]);

  const reportPosition = useCallback((sceneId: string, seconds: number) => {
    const current = progressRef.current;
    if (sceneId === current.currentSceneId && current.phase === 'watching') positionRef.current = seconds;
  }, []);

  const finishScene = useCallback(
    (sceneId: string) => {
      const current = progressRef.current;
      if (sceneId !== current.currentSceneId) return; // stale event from a previous scene
      const next = engineFinishScene(graph, current, Date.now());
      if (next === current) return; // duplicate "ended" event
      commit(next);
      if (next.phase === 'completed') recordEnding(graph.storyId, next.currentSceneId, next.updatedAt);
    },
    [commit, graph, recordEnding],
  );

  /** Returns false when the engine rejects the choice (wrong phase, unknown id, repeat tap). */
  const choose = useCallback(
    (choiceId: string) => {
      const result = selectChoice(graph, progressRef.current, choiceId, Date.now());
      if (!result.ok) return false;
      commit(result.progress);
      return true;
    },
    [commit, graph],
  );

  const restart = useCallback(() => commit(initializeStory(graph, Date.now())), [commit, graph]);

  useEffect(() => {
    const id = setInterval(flush, SAVE_INTERVAL_MS);
    return () => {
      clearInterval(id);
      flush(); // unmount: save the final position
    };
  }, [flush]);

  return { progress, progressRef, positionRef, resumeStatus: resume.status, finishScene, choose, restart, flush, reportPosition };
}

export type PlayerSession = ReturnType<typeof usePlayerSession>;
