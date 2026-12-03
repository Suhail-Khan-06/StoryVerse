import catalogue from '../../../services/fallback/catalogue.generated.json';
import { countPaths, durationRange, getEndings, topologicalOrder } from '../analysis';
import {
  finishScene,
  getAvailableChoices,
  getCurrentScene,
  initializeStory,
  isCompleted,
  reachedEnding,
  restartStory,
  resumeStory,
  selectChoice,
  updatePlayback,
} from '../engine';
import type { StoryGraph, StoryProgress } from '../types';

const signal = (catalogue as unknown as { graphs: Record<string, StoryGraph> }).graphs['the-signal']!;
const T0 = 1_700_000_000_000;

function play(choiceIds: string[]): StoryProgress {
  let p = initializeStory(signal, T0);
  for (const [i, id] of choiceIds.entries()) {
    p = finishScene(signal, p, T0 + i * 10 + 1);
    const r = selectChoice(signal, p, id, T0 + i * 10 + 2);
    if (!r.ok) throw new Error(r.error.code);
    p = r.progress;
  }
  return p;
}

describe('story engine — The Signal', () => {
  it('initializes at the start scene', () => {
    const p = initializeStory(signal, T0);
    expect(p).toMatchObject({
      storyId: 'the-signal',
      graphVersion: signal.version,
      currentSceneId: 'signal-01',
      phase: 'watching',
      playbackPosition: 0,
      visitedSceneIds: ['signal-01'],
      selectedChoiceIds: [],
      startedAt: T0,
    });
    expect(getAvailableChoices(signal, p)).toEqual([]); // not offered until the scene ends
  });

  it('offers choices only after the scene ends', () => {
    const p = finishScene(signal, initializeStory(signal, T0), T0 + 1);
    expect(p.phase).toBe('choosing');
    expect(getAvailableChoices(signal, p).map((c) => c.id)).toEqual(['signal-01-investigate', 'signal-01-escape']);
  });

  it('reaches ending A: First Contact', () => {
    const p = finishScene(signal, play(['signal-01-investigate', 'signal-02-reply']), T0 + 100);
    expect(isCompleted(p)).toBe(true);
    expect(reachedEnding(signal, p)?.title).toBe('First Contact');
    expect(p.visitedSceneIds).toEqual(['signal-01', 'signal-02', 'signal-ending-contact']);
  });

  it('reaches ending B: The Lost Transmission', () => {
    const p = finishScene(signal, play(['signal-01-escape', 'signal-03-drive']), T0 + 100);
    expect(reachedEnding(signal, p)?.title).toBe('The Lost Transmission');
  });

  it('allows the convergent path escape → return → station', () => {
    const p = play(['signal-01-escape', 'signal-03-return']);
    expect(p.currentSceneId).toBe('signal-02');
    expect(p.visitedSceneIds).toEqual(['signal-01', 'signal-03', 'signal-02']);
  });

  it('rejects a choice while the video is still playing', () => {
    const r = selectChoice(signal, initializeStory(signal, T0), 'signal-01-investigate', T0);
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_AWAITING_CHOICE' } });
  });

  it('rejects a choice that belongs to another scene', () => {
    const p = finishScene(signal, initializeStory(signal, T0), T0);
    expect(selectChoice(signal, p, 'signal-02-reply', T0)).toMatchObject({ ok: false, error: { code: 'UNKNOWN_CHOICE' } });
  });

  it('applies a repeated choice only once (rapid taps / stale callbacks)', () => {
    const choosing = finishScene(signal, initializeStory(signal, T0), T0);
    const first = selectChoice(signal, choosing, 'signal-01-investigate', T0 + 1);
    expect(first.ok).toBe(true);
    const second = selectChoice(signal, first.progress, 'signal-01-investigate', T0 + 2);
    expect(second).toMatchObject({ ok: false, error: { code: 'NOT_AWAITING_CHOICE' } });
    expect(second.progress).toBe(first.progress);
  });

  it('ignores duplicate "ended" events', () => {
    const once = finishScene(signal, initializeStory(signal, T0), T0);
    expect(finishScene(signal, once, T0 + 5)).toBe(once);
  });

  it('rejects progress from a different story', () => {
    const other = { ...finishScene(signal, initializeStory(signal, T0), T0), storyId: 'beyond-the-door' };
    expect(selectChoice(signal, other, 'signal-01-investigate', T0)).toMatchObject({ ok: false, error: { code: 'WRONG_STORY' } });
  });

  it('reports a missing target instead of moving to it', () => {
    const broken: StoryGraph = {
      ...signal,
      scenes: { ...signal.scenes, 'signal-01': { ...signal.scenes['signal-01']!, choices: [{ id: 'bad', label: 'Bad', nextSceneId: 'nowhere' }] } },
    };
    const p = finishScene(broken, initializeStory(broken, T0), T0);
    expect(selectChoice(broken, p, 'bad', T0)).toMatchObject({ ok: false, error: { code: 'MISSING_TARGET' } });
  });

  it('clamps playback position and skips negligible updates', () => {
    const p = initializeStory(signal, T0);
    expect(updatePlayback(signal, p, 999, T0).playbackPosition).toBe(18);
    expect(updatePlayback(signal, p, -3, T0)).toBe(p);
    expect(updatePlayback(signal, p, 0.005, T0)).toBe(p);
    expect(updatePlayback(signal, p, Number.NaN, T0)).toBe(p);
    expect(updatePlayback(signal, finishScene(signal, p, T0), 3, T0).playbackPosition).toBe(18);
  });

  it('restart returns to a clean start', () => {
    const p = restartStory(signal, T0 + 999);
    expect(p.currentSceneId).toBe('signal-01');
    expect(p.selectedChoiceIds).toEqual([]);
    expect(p.startedAt).toBe(T0 + 999);
    expect(getCurrentScene(signal, p)?.id).toBe('signal-01');
  });
});

describe('resumeStory', () => {
  it('starts fresh with nothing saved', () => {
    expect(resumeStory(signal, null, T0).status).toBe('fresh');
  });

  it('resumes mid-scene with the saved position', () => {
    const saved = updatePlayback(signal, play(['signal-01-investigate']), 7.5, T0 + 50);
    const r = resumeStory(signal, saved, T0 + 60);
    expect(r.status).toBe('resumed');
    expect(r.progress.currentSceneId).toBe('signal-02');
    expect(r.progress.playbackPosition).toBe(7.5);
  });

  it('resumes a pending decision', () => {
    const saved = finishScene(signal, initializeStory(signal, T0), T0 + 1);
    expect(resumeStory(signal, saved, T0 + 2)).toMatchObject({ status: 'resumed', progress: { phase: 'choosing' } });
  });

  it('resets when the story version changed', () => {
    const saved = { ...play(['signal-01-investigate']), graphVersion: signal.version + 1 };
    const r = resumeStory(signal, saved, T0 + 5);
    expect(r.status).toBe('reset-version');
    expect(r.progress.currentSceneId).toBe('signal-01');
  });

  it('resets when the saved scene no longer exists or the phase is inconsistent', () => {
    const p = initializeStory(signal, T0);
    expect(resumeStory(signal, { ...p, currentSceneId: 'deleted' }, T0).status).toBe('reset-invalid');
    expect(resumeStory(signal, { ...p, phase: 'completed' }, T0).status).toBe('reset-invalid');
  });
});

describe('graph analysis', () => {
  it('lists endings, a topological order, durations and path count', () => {
    expect(getEndings(signal).map((s) => s.id).sort()).toEqual(['signal-ending-contact', 'signal-ending-lost']);
    const order = topologicalOrder(signal);
    expect(order[0]).toBe('signal-01');
    expect(order.indexOf('signal-03')).toBeLessThan(order.indexOf('signal-02'));
    expect(durationRange(signal)).toEqual({ minSeconds: 52, maxSeconds: 70 });
    // 01→02→A, 01→02→B, 01→03→02→A, 01→03→02→B, 01→03→B
    expect(countPaths(signal)).toBe(5);
  });
});
