import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { StoryPhase, StoryProgress } from '@/domain/story-engine';

import { isFiniteNumber, isRecord, isString, persistOptions } from './persistence';

export interface HistoryEntry {
  storyId: string;
  lastSceneId: string;
  lastWatchedAt: number;
  timesCompleted: number;
}

interface PersistedProgress {
  progressByStory: Record<string, StoryProgress>;
  /** storyId -> ending scene ids, in the order they were discovered */
  discoveredEndings: Record<string, string[]>;
  history: Record<string, HistoryEntry>;
}

interface ProgressState extends PersistedProgress {
  saveProgress: (progress: StoryProgress) => void;
  recordEnding: (storyId: string, endingSceneId: string, at: number) => void;
  clearProgress: (storyId: string) => void;
  clearHistory: () => void;
  resetAll: () => void;
}

const PHASES: StoryPhase[] = ['watching', 'choosing', 'completed'];

export function isStoryProgress(v: unknown): v is StoryProgress {
  return (
    isRecord(v) &&
    isString(v.storyId) &&
    Number.isInteger(v.graphVersion) &&
    isString(v.currentSceneId) &&
    isFiniteNumber(v.playbackPosition) &&
    v.playbackPosition >= 0 &&
    PHASES.includes(v.phase as StoryPhase) &&
    Array.isArray(v.visitedSceneIds) &&
    v.visitedSceneIds.every(isString) &&
    Array.isArray(v.selectedChoiceIds) &&
    v.selectedChoiceIds.every(isString) &&
    isFiniteNumber(v.startedAt) &&
    isFiniteNumber(v.updatedAt)
  );
}

function isHistoryEntry(v: unknown): v is HistoryEntry {
  return isRecord(v) && isString(v.storyId) && isString(v.lastSceneId) && isFiniteNumber(v.lastWatchedAt) && isFiniteNumber(v.timesCompleted);
}

/** Keep every valid record, drop the rest (partial recovery from bad storage). */
export function sanitizeProgress(raw: unknown): Partial<PersistedProgress> {
  if (!isRecord(raw)) return {};
  const out: Partial<PersistedProgress> = {};
  if (isRecord(raw.progressByStory)) {
    out.progressByStory = Object.fromEntries(
      Object.entries(raw.progressByStory).filter(([key, p]) => isStoryProgress(p) && p.storyId === key),
    ) as Record<string, StoryProgress>;
  }
  if (isRecord(raw.discoveredEndings)) {
    out.discoveredEndings = Object.fromEntries(
      Object.entries(raw.discoveredEndings)
        .filter(([, ids]) => Array.isArray(ids))
        .map(([key, ids]) => [key, [...new Set((ids as unknown[]).filter(isString))]]),
    );
  }
  if (isRecord(raw.history)) {
    out.history = Object.fromEntries(
      Object.entries(raw.history).filter(([key, h]) => isHistoryEntry(h) && h.storyId === key),
    ) as Record<string, HistoryEntry>;
  }
  return out;
}

const empty: PersistedProgress = { progressByStory: {}, discoveredEndings: {}, history: {} };

export const useProgressStore = create<ProgressState>()(
  persist(
    (set) => ({
      ...empty,
      saveProgress: (progress) =>
        set((state) => {
          const prev = state.history[progress.storyId];
          return {
            progressByStory: { ...state.progressByStory, [progress.storyId]: progress },
            history: {
              ...state.history,
              [progress.storyId]: {
                storyId: progress.storyId,
                lastSceneId: progress.currentSceneId,
                lastWatchedAt: progress.updatedAt,
                timesCompleted: prev?.timesCompleted ?? 0,
              },
            },
          };
        }),
      recordEnding: (storyId, endingSceneId, at) =>
        set((state) => {
          const known = state.discoveredEndings[storyId] ?? [];
          const prev = state.history[storyId];
          return {
            discoveredEndings: known.includes(endingSceneId)
              ? state.discoveredEndings
              : { ...state.discoveredEndings, [storyId]: [...known, endingSceneId] },
            history: {
              ...state.history,
              [storyId]: { storyId, lastSceneId: endingSceneId, lastWatchedAt: at, timesCompleted: (prev?.timesCompleted ?? 0) + 1 },
            },
          };
        }),
      clearProgress: (storyId) =>
        set((state) => {
          const { [storyId]: _removed, ...rest } = state.progressByStory;
          return { progressByStory: rest };
        }),
      clearHistory: () => set({ history: {} }),
      resetAll: () => set({ ...empty }),
    }),
    persistOptions<ProgressState, PersistedProgress>({
      name: 'progress',
      version: 1,
      partialize: ({ progressByStory, discoveredEndings, history }) => ({ progressByStory, discoveredEndings, history }),
      sanitize: sanitizeProgress,
      // v1 is the first schema; anything else is from an unknown build and is discarded.
      migrate: () => ({}),
    }),
  ),
);

// ---- scoped selectors (components subscribe to the smallest slice they need) ----
export const selectProgress = (storyId: string) => (s: ProgressState) => s.progressByStory[storyId];
export const selectDiscovered = (storyId: string) => (s: ProgressState) => s.discoveredEndings[storyId];
