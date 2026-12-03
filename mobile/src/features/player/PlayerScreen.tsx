import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import type { StoryGraph } from '@/domain/story-engine';
import { useAppActive } from '@/hooks/useAppActive';
import { useMotion } from '@/hooks/useMotion';
import { resolveMediaUrl } from '@/services/config';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { selectDiscovered, useProgressStore } from '@/stores/progressStore';
import { colors, radii, space } from '@/theme/tokens';
import type { StoryDetail } from '@/types/api';

import { ChoiceOverlay } from './ChoiceOverlay';
import { EndingPanel } from './EndingPanel';
import { ScenePlayer } from './ScenePlayer';
import { usePlayerSession } from './usePlayerSession';

export function PlayerScreen({ graph, story }: { graph: StoryGraph; story: StoryDetail }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const session = usePlayerSession(graph);
  const { progress } = session;
  const scene = graph.scenes[progress.currentSceneId]!;
  const muted = usePreferencesStore((s) => s.muted);
  const setMuted = usePreferencesStore((s) => s.setMuted);
  const discovered = useProgressStore(selectDiscovered(graph.storyId)) ?? [];
  const { reduced } = useMotion();
  const [attempt, setAttempt] = useState(0);

  const focused = useIsFocused();
  const { flush } = session;
  const appActive = useAppActive(
    useCallback(
      (isActive: boolean) => {
        if (!isActive) flush(); // save position when the app goes to the background
      },
      [flush],
    ),
  );
  const active = focused && appActive;
  useEffect(() => {
    if (!focused) flush(); // route blurred (navigated away without unmounting)
  }, [focused, flush]);

  // Remount the scene player for every new scene, retry or restart.
  const sceneKey = `${scene.id}:${attempt}:${progress.startedAt}`;
  // Resume position, captured once per mounted scene player. Pending decisions
  // and endings show the scene's final frame behind the overlay.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const startAt = useMemo(() => (progress.phase === 'watching' ? session.positionRef.current : scene.durationSeconds), [sceneKey]);

  const [notice, setNotice] = useState<string | null>(
    session.resumeStatus === 'reset-version'
      ? 'This story was updated since you last watched, so it starts from the beginning.'
      : session.resumeStatus === 'reset-invalid'
        ? "Your saved place couldn't be restored, so the story starts from the beginning."
        : null,
  );
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  const back = useCallback(() => {
    flush();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/story/[id]', params: { id: graph.storyId } });
  }, [flush, graph.storyId, router]);

  // Escape leaves the player on web.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && back();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [back]);

  return (
    <View style={styles.root} testID="player-screen">
      <StatusBar hidden />
      <ScenePlayer
        key={sceneKey}
        scene={scene}
        storyTitle={story.title}
        url={resolveMediaUrl(scene.videoUrl)}
        startAt={startAt}
        interactive={progress.phase === 'watching'}
        active={active}
        muted={muted}
        reducedMotion={reduced}
        onToggleMute={() => setMuted(!muted)}
        onEnded={session.finishScene}
        onPosition={session.reportPosition}
        onBack={back}
        onRetry={() => setAttempt((a) => a + 1)}
      />

      {progress.phase === 'choosing' ? (
        <ChoiceOverlay key={scene.id} prompt={scene.decisionPrompt} choices={scene.choices} onChoose={session.choose} reducedMotion={reduced} />
      ) : null}

      {progress.phase === 'completed' ? (
        <EndingPanel
          endingTitle={scene.title}
          endings={story.endings}
          discovered={discovered}
          onRestart={session.restart}
          // dismissTo pops back to an existing details screen instead of stacking a duplicate.
          onDetails={() => router.dismissTo({ pathname: '/story/[id]', params: { id: graph.storyId } })}
          onDiscover={() => router.dismissTo('/')}
          reducedMotion={reduced}
        />
      ) : null}

      {notice ? (
        <View style={[styles.notice, { top: insets.top + 76 }]} accessibilityRole="alert" testID="player-notice">
          <AppText variant="small">{notice}</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
  notice: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: 520,
    marginHorizontal: space.lg,
    padding: space.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
});
