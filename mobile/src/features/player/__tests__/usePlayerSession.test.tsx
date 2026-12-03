import { act, renderHook } from '@testing-library/react-native';

import { finishScene, initializeStory } from '@/domain/story-engine';
import { useProgressStore } from '@/stores/progressStore';
import { signalGraph } from '@/test/fixtures';

import { SAVE_INTERVAL_MS, usePlayerSession } from '../usePlayerSession';

beforeEach(() => {
  useProgressStore.getState().resetAll();
});

describe('usePlayerSession', () => {
  it('starts fresh and persists the session start', async () => {
    const { result } = await renderHook(() => usePlayerSession(signalGraph));
    expect(result.current.resumeStatus).toBe('fresh');
    expect(useProgressStore.getState().progressByStory['the-signal']?.currentSceneId).toBe('signal-01');
  });

  it('advances through scenes and records the ending', async () => {
    const { result } = await renderHook(() => usePlayerSession(signalGraph));
    await act(() => result.current.finishScene('signal-01'));
    expect(result.current.progress.phase).toBe('choosing');
    let accepted = false;
    await act(() => {
      accepted = result.current.choose('signal-01-escape');
    });
    expect(accepted).toBe(true);
    await act(() => result.current.finishScene('signal-03'));
    await act(() => {
      result.current.choose('signal-03-drive');
    });
    await act(() => result.current.finishScene('signal-ending-lost'));
    expect(result.current.progress.phase).toBe('completed');
    expect(useProgressStore.getState().discoveredEndings['the-signal']).toEqual(['signal-ending-lost']);
  });

  it('accepts only the first of two choices made in the same frame', async () => {
    const { result } = await renderHook(() => usePlayerSession(signalGraph));
    await act(() => result.current.finishScene('signal-01'));
    const outcomes: boolean[] = [];
    await act(() => {
      outcomes.push(result.current.choose('signal-01-investigate'));
      outcomes.push(result.current.choose('signal-01-escape'));
    });
    expect(outcomes).toEqual([true, false]);
    expect(result.current.progress.currentSceneId).toBe('signal-02');
  });

  it('ignores a stale "ended" event from the previous scene', async () => {
    const { result } = await renderHook(() => usePlayerSession(signalGraph));
    await act(() => result.current.finishScene('signal-01'));
    await act(() => {
      result.current.choose('signal-01-investigate');
    });
    await act(() => result.current.finishScene('signal-01')); // late event from scene 1
    expect(result.current.progress).toMatchObject({ currentSceneId: 'signal-02', phase: 'watching' });
  });

  it('keeps position in a ref and writes it on the save interval, not per frame', async () => {
    jest.useFakeTimers();
    const { result, unmount } = await renderHook(() => usePlayerSession(signalGraph));
    // Count persisted-progress writes (a subscription, not a spy, so the store is left untouched).
    let writes = 0;
    const unsubscribe = useProgressStore.subscribe((next, prev) => {
      if (next.progressByStory !== prev.progressByStory) writes += 1;
    });
    await act(() => {
      for (let t = 0.1; t < 4; t += 0.25) result.current.reportPosition('signal-01', t);
    });
    expect(writes).toBe(0);
    await act(() => jest.advanceTimersByTime(SAVE_INTERVAL_MS));
    expect(writes).toBe(1);
    expect(useProgressStore.getState().progressByStory['the-signal']?.playbackPosition).toBeCloseTo(3.85, 1);
    await act(() => result.current.reportPosition('signal-02', 9)); // other scene: ignored
    await act(() => result.current.reportPosition('signal-01', 6));
    await unmount(); // flush on unmount
    expect(useProgressStore.getState().progressByStory['the-signal']?.playbackPosition).toBe(6);
    unsubscribe();
    jest.useRealTimers();
  });

  it('resumes a pending decision saved earlier', async () => {
    useProgressStore.getState().saveProgress(finishScene(signalGraph, initializeStory(signalGraph, 1), 2));
    const { result } = await renderHook(() => usePlayerSession(signalGraph));
    expect(result.current.resumeStatus).toBe('resumed');
    expect(result.current.progress.phase).toBe('choosing');
  });

  it('restart clears choices and starts at scene one', async () => {
    const { result } = await renderHook(() => usePlayerSession(signalGraph));
    await act(() => result.current.finishScene('signal-01'));
    await act(() => {
      result.current.choose('signal-01-investigate');
    });
    await act(() => result.current.restart());
    expect(result.current.progress).toMatchObject({ currentSceneId: 'signal-01', selectedChoiceIds: [], phase: 'watching' });
  });
});
