import { useSyncExternalStore } from 'react';

import { useLibraryStore } from '@/stores/libraryStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useProgressStore } from '@/stores/progressStore';

const stores = [useProgressStore, useLibraryStore, usePreferencesStore];

const allHydrated = () => stores.every((s) => s.persist.hasHydrated());

function subscribe(onChange: () => void) {
  const unsubs = stores.map((s) => s.persist.onFinishHydration(onChange));
  return () => unsubs.forEach((u) => u());
}

/**
 * True once every persisted store has finished reading AsyncStorage.
 * Screens that depend on saved progress wait for this instead of briefly
 * rendering "no progress" and then jumping.
 */
export function useHydration(): boolean {
  return useSyncExternalStore(subscribe, allHydrated, allHydrated);
}
