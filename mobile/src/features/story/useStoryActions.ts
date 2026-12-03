import { useRouter } from 'expo-router';
import { useCallback } from 'react';

import { selectInWatchlist, useLibraryStore } from '@/stores/libraryStore';
import { selectDiscovered, selectProgress, useProgressStore } from '@/stores/progressStore';

/** Per-story state + actions shared by the hero, details screen and library. */
export function useStoryActions(storyId: string) {
  const router = useRouter();
  const progress = useProgressStore(selectProgress(storyId));
  const discovered = useProgressStore(selectDiscovered(storyId));
  const inWatchlist = useLibraryStore(selectInWatchlist(storyId));
  const toggle = useLibraryStore((s) => s.toggle);
  const clearProgress = useProgressStore((s) => s.clearProgress);

  const canResume = !!progress && progress.phase !== 'completed';

  const play = useCallback(() => {
    router.push({ pathname: '/watch/[id]', params: { id: storyId } });
  }, [router, storyId]);

  /** Discard saved progress and start from the first scene. */
  const restart = useCallback(() => {
    clearProgress(storyId);
    router.push({ pathname: '/watch/[id]', params: { id: storyId } });
  }, [clearProgress, router, storyId]);

  const toggleWatchlist = useCallback(() => toggle(storyId), [toggle, storyId]);

  return {
    progress,
    discovered: discovered ?? [],
    inWatchlist,
    canResume,
    playLabel: canResume ? (progress?.phase === 'choosing' ? 'Make your choice' : 'Resume') : progress?.phase === 'completed' ? 'Watch again' : 'Play',
    play: progress?.phase === 'completed' ? restart : play,
    restart,
    toggleWatchlist,
  };
}
