import type { VideoPlayer } from 'expo-video';

/**
 * expo-video's VideoPlayer is an imperative native object (like a DOM media
 * element), not React state. Property writes are kept in these helpers so
 * components only ever call them from event handlers and effects.
 */

/** Seek within [0, duration), returning the time actually applied. */
export function seekPlayer(player: VideoPlayer, seconds: number, fallbackDuration: number): number {
  const duration = player.duration > 0 ? player.duration : fallbackDuration;
  const target = Math.min(Math.max(0, seconds), Math.max(0, duration - 0.05));
  player.currentTime = target;
  return target;
}

export function setPlayerMuted(player: VideoPlayer, muted: boolean): void {
  if (player.muted !== muted) player.muted = muted;
}
