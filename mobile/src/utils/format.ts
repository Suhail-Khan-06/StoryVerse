/** 75 -> "1:15", 3725 -> "1:02:05". Invalid input -> "0:00". */
export function formatClock(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const s = Math.floor(totalSeconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Duration range for a whole story, e.g. "about 1 min" or "1–2 min". */
export function formatRuntime(range: { minSeconds: number; maxSeconds: number }): string {
  const lo = Math.max(1, Math.round(range.minSeconds / 60));
  const hi = Math.max(1, Math.round(range.maxSeconds / 60));
  return lo === hi ? `about ${lo} min` : `${lo}–${hi} min`;
}

export function formatEndings(count: number): string {
  return `${count} ${count === 1 ? 'ending' : 'endings'}`;
}

/** "Just now", "5 min ago", "3 h ago", "2 days ago", else a short date. */
export function formatRelative(at: number, now = Date.now()): string {
  const diff = Math.max(0, now - at);
  const min = Math.round(diff / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} ${d === 1 ? 'day' : 'days'} ago`;
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
