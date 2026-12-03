import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, type PersistOptions } from 'zustand/middleware';

/**
 * Shared persistence policy for client-owned state.
 *
 *  - AsyncStorage (localStorage on web) via zustand's JSON storage adapter
 *  - every store has a schema `version`; unknown/older versions are migrated
 *    or dropped instead of crashing the app
 *  - `sanitize` validates whatever was on disk; invalid fields fall back to
 *    defaults, valid ones are kept (partial recovery)
 *  - corrupted JSON makes hydration fail; the store keeps its defaults and the
 *    next write replaces the bad value
 */
export const STORAGE_PREFIX = 'storyverse';

export function persistOptions<S, P>(config: {
  name: string;
  version: number;
  partialize: (state: S) => P;
  /** Return a valid partial state from untrusted persisted data. */
  sanitize: (persisted: unknown) => Partial<P>;
  migrate?: (persisted: unknown, fromVersion: number) => unknown;
}): PersistOptions<S, P> {
  return {
    name: `${STORAGE_PREFIX}/${config.name}`,
    version: config.version,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: config.partialize,
    migrate: (persisted, fromVersion) => (config.migrate ? config.migrate(persisted, fromVersion) : {}) as P,
    merge: (persisted, current) => ({ ...current, ...config.sanitize(persisted) }),
  };
}

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const isString = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
export const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
