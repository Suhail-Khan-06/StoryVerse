import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { isRecord, persistOptions } from './persistence';

/** Only settings that actually change behaviour. */
export type MotionPreference = 'system' | 'reduce';

interface PersistedPreferences {
  /** Player starts muted (also avoids browser autoplay blocking on web). */
  muted: boolean;
  /** 'system' follows the OS reduced-motion setting; 'reduce' always minimises animation. */
  motion: MotionPreference;
}

interface PreferencesState extends PersistedPreferences {
  setMuted: (muted: boolean) => void;
  setMotion: (motion: MotionPreference) => void;
}

export function sanitizePreferences(raw: unknown): Partial<PersistedPreferences> {
  if (!isRecord(raw)) return {};
  const out: Partial<PersistedPreferences> = {};
  if (typeof raw.muted === 'boolean') out.muted = raw.muted;
  if (raw.motion === 'system' || raw.motion === 'reduce') out.motion = raw.motion;
  return out;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      muted: false,
      motion: 'system',
      setMuted: (muted) => set({ muted }),
      setMotion: (motion) => set({ motion }),
    }),
    persistOptions<PreferencesState, PersistedPreferences>({
      name: 'preferences',
      version: 1,
      partialize: ({ muted, motion }) => ({ muted, motion }),
      sanitize: sanitizePreferences,
      migrate: () => ({}),
    }),
  ),
);
