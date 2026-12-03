import { useReducedMotion } from 'react-native-reanimated';

import { usePreferencesStore } from '@/stores/preferencesStore';
import { motion } from '@/theme/tokens';

/**
 * Animation durations that respect both the OS reduced-motion setting and the
 * in-app preference. When motion is reduced, transitions become instant.
 */
export function useMotion() {
  const systemReduced = useReducedMotion();
  const preference = usePreferencesStore((s) => s.motion);
  const reduced = preference === 'reduce' || systemReduced;
  return {
    reduced,
    fast: reduced ? 0 : motion.fast,
    base: reduced ? 0 : motion.base,
    slow: reduced ? 0 : motion.slow,
  };
}
