import { formatClock, formatEndings, formatRelative, formatRuntime } from '../format';

describe('format', () => {
  it('formats a clock', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(9.9)).toBe('0:09');
    expect(formatClock(75)).toBe('1:15');
    expect(formatClock(Number.NaN)).toBe('0:00');
  });

  it('formats runtimes and ending counts', () => {
    expect(formatRuntime({ minSeconds: 52, maxSeconds: 70 })).toBe('about 1 min');
    expect(formatRuntime({ minSeconds: 60, maxSeconds: 300 })).toMatch(/1.5 min/);
    expect(formatEndings(1)).toBe('1 ending');
    expect(formatEndings(2)).toBe('2 endings');
  });

  it('formats relative times', () => {
    const now = 1_700_000_000_000;
    expect(formatRelative(now - 10_000, now)).toMatch(/just now/i);
    expect(formatRelative(now - 3 * 3600_000, now)).toMatch(/3 h|3 hours/);
  });
});
