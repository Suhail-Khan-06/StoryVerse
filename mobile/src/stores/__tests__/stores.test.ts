import AsyncStorage from '@react-native-async-storage/async-storage';

import { initializeStory } from '@/domain/story-engine';
import { signalGraph } from '@/test/fixtures';

import { sanitizeLibrary, selectInWatchlist, useLibraryStore } from '../libraryStore';
import { sanitizePreferences, usePreferencesStore } from '../preferencesStore';
import { sanitizeProgress, useProgressStore } from '../progressStore';

const T0 = 1_700_000_000_000;

beforeEach(async () => {
  await AsyncStorage.clear();
  useProgressStore.getState().resetAll();
  useLibraryStore.getState().clear();
});

describe('progress store', () => {
  it('saves progress and keeps one history entry per story', () => {
    const p = initializeStory(signalGraph, T0);
    useProgressStore.getState().saveProgress(p);
    useProgressStore.getState().saveProgress({ ...p, currentSceneId: 'signal-02', updatedAt: T0 + 5 });
    const s = useProgressStore.getState();
    expect(s.progressByStory['the-signal']?.currentSceneId).toBe('signal-02');
    expect(s.history['the-signal']).toEqual({ storyId: 'the-signal', lastSceneId: 'signal-02', lastWatchedAt: T0 + 5, timesCompleted: 0 });
  });

  it('records each discovered ending once and counts completions', () => {
    const { recordEnding } = useProgressStore.getState();
    recordEnding('the-signal', 'signal-ending-contact', T0);
    recordEnding('the-signal', 'signal-ending-contact', T0 + 1);
    recordEnding('the-signal', 'signal-ending-lost', T0 + 2);
    const s = useProgressStore.getState();
    expect(s.discoveredEndings['the-signal']).toEqual(['signal-ending-contact', 'signal-ending-lost']);
    expect(s.history['the-signal']?.timesCompleted).toBe(3);
  });

  it('persists to AsyncStorage under a versioned key', async () => {
    useProgressStore.getState().saveProgress(initializeStory(signalGraph, T0));
    const raw = await AsyncStorage.getItem('storyverse/progress');
    expect(JSON.parse(raw!)).toMatchObject({ version: 1, state: { progressByStory: { 'the-signal': { currentSceneId: 'signal-01' } } } });
  });

  it('rehydrates valid records and drops corrupted ones', async () => {
    const good = initializeStory(signalGraph, T0);
    await AsyncStorage.setItem(
      'storyverse/progress',
      JSON.stringify({
        version: 1,
        state: {
          progressByStory: { 'the-signal': good, broken: { storyId: 'broken', phase: 'flying' }, mismatch: { ...good } },
          discoveredEndings: { 'the-signal': ['signal-ending-lost', 'signal-ending-lost', 42] },
          history: 'nope',
        },
      }),
    );
    await useProgressStore.persist.rehydrate();
    const s = useProgressStore.getState();
    expect(Object.keys(s.progressByStory)).toEqual(['the-signal']);
    expect(s.discoveredEndings['the-signal']).toEqual(['signal-ending-lost']);
    expect(s.history).toEqual({});
  });

  it('survives unparseable JSON in storage by keeping defaults', async () => {
    await AsyncStorage.setItem('storyverse/progress', '{not json');
    await useProgressStore.persist.rehydrate().catch(() => undefined);
    expect(useProgressStore.getState().progressByStory).toEqual({});
  });

  it('sanitizeProgress rejects non-objects', () => {
    expect(sanitizeProgress(null)).toEqual({});
    expect(sanitizeProgress([1, 2])).toEqual({});
  });
});

describe('library store', () => {
  it('adds newest first, ignores duplicates, toggles and removes', () => {
    const lib = useLibraryStore.getState();
    lib.add('the-signal', 1);
    lib.add('the-last-ferry', 2);
    lib.add('the-signal', 3);
    expect(useLibraryStore.getState().watchlist.map((e) => e.storyId)).toEqual(['the-last-ferry', 'the-signal']);
    lib.toggle('the-signal');
    expect(selectInWatchlist('the-signal')(useLibraryStore.getState())).toBe(false);
    lib.toggle('the-signal', 4);
    expect(selectInWatchlist('the-signal')(useLibraryStore.getState())).toBe(true);
    lib.remove('the-last-ferry');
    expect(useLibraryStore.getState().watchlist).toEqual([{ storyId: 'the-signal', addedAt: 4 }]);
  });

  it('sanitizeLibrary removes malformed and duplicate entries', () => {
    expect(
      sanitizeLibrary({ watchlist: [{ storyId: 'a', addedAt: 1 }, { storyId: 'a', addedAt: 2 }, { storyId: '', addedAt: 3 }, 'x', { storyId: 'b' }] }),
    ).toEqual({ watchlist: [{ storyId: 'a', addedAt: 1 }] });
    expect(sanitizeLibrary({ watchlist: 'nope' })).toEqual({});
  });
});

describe('preferences store', () => {
  it('persists mute and motion preferences', async () => {
    usePreferencesStore.getState().setMuted(true);
    usePreferencesStore.getState().setMotion('reduce');
    const raw = JSON.parse((await AsyncStorage.getItem('storyverse/preferences'))!);
    expect(raw.state).toEqual({ muted: true, motion: 'reduce' });
  });

  it('sanitizePreferences keeps only valid values', () => {
    expect(sanitizePreferences({ muted: 'yes', motion: 'reduce' })).toEqual({ motion: 'reduce' });
    expect(sanitizePreferences({ muted: false, motion: 'fast' })).toEqual({ muted: false });
  });
});
