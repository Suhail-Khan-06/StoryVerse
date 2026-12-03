import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { isFiniteNumber, isRecord, isString, persistOptions } from './persistence';

export interface WatchlistEntry {
  storyId: string;
  addedAt: number;
}

interface PersistedLibrary {
  watchlist: WatchlistEntry[];
}

interface LibraryState extends PersistedLibrary {
  add: (storyId: string, at?: number) => void;
  remove: (storyId: string) => void;
  toggle: (storyId: string, at?: number) => void;
  clear: () => void;
}

export function sanitizeLibrary(raw: unknown): Partial<PersistedLibrary> {
  if (!isRecord(raw) || !Array.isArray(raw.watchlist)) return {};
  const seen = new Set<string>();
  const watchlist = raw.watchlist.filter((e): e is WatchlistEntry => {
    if (!isRecord(e) || !isString(e.storyId) || !isFiniteNumber(e.addedAt) || seen.has(e.storyId)) return false;
    seen.add(e.storyId);
    return true;
  });
  return { watchlist };
}

export const useLibraryStore = create<LibraryState>()(
  persist(
    (set, get) => ({
      watchlist: [],
      add: (storyId, at = Date.now()) => {
        if (get().watchlist.some((e) => e.storyId === storyId)) return;
        set((s) => ({ watchlist: [{ storyId, addedAt: at }, ...s.watchlist] }));
      },
      remove: (storyId) => set((s) => ({ watchlist: s.watchlist.filter((e) => e.storyId !== storyId) })),
      toggle: (storyId, at) => (get().watchlist.some((e) => e.storyId === storyId) ? get().remove(storyId) : get().add(storyId, at)),
      clear: () => set({ watchlist: [] }),
    }),
    persistOptions<LibraryState, PersistedLibrary>({
      name: 'library',
      version: 1,
      partialize: ({ watchlist }) => ({ watchlist }),
      sanitize: sanitizeLibrary,
      migrate: () => ({}),
    }),
  ),
);

/** Boolean selector: a card re-renders only when *its* watchlist state flips. */
export const selectInWatchlist = (storyId: string) => (s: LibraryState) => s.watchlist.some((e) => e.storyId === storyId);
