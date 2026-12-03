import { Feather } from '@expo/vector-icons';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import type { Scene } from '@/domain/story-engine';
import { colors, radii, space } from '@/theme/tokens';

import { PlayerBottomBar, PlayerTopBar } from './PlayerControls';
import { seekPlayer, setPlayerMuted } from './playerControl';

const HIDE_CONTROLS_AFTER_MS = 3000;
const AUTOPLAY_CHECK_MS = 700;

export interface ScenePlayerProps {
  scene: Scene;
  storyTitle: string;
  url: string | null;
  /** Seconds to seek to once the video is ready (resume position). */
  startAt: number;
  /** True while the scene should play (phase 'watching'); false behind choice/ending overlays. */
  interactive: boolean;
  /** False when the screen is blurred or the app is backgrounded. */
  active: boolean;
  muted: boolean;
  reducedMotion: boolean;
  onToggleMute: () => void;
  onEnded: (sceneId: string) => void;
  onPosition: (sceneId: string, seconds: number) => void;
  onBack: () => void;
  onRetry: () => void;
}

/**
 * Plays exactly one scene. The parent remounts it (via `key`) whenever the
 * scene or retry attempt changes, so every scene gets a fresh player: events
 * from a previous source can never reach the new scene's handlers, and
 * useVideoPlayer releases the old native player on unmount.
 */
export function ScenePlayer(props: ScenePlayerProps) {
  const { scene, storyTitle, url, startAt, interactive, active, muted, reducedMotion } = props;

  const source = useMemo<VideoSource>(
    () => (url ? { uri: url, contentType: 'progressive', metadata: { title: scene.title, artist: storyTitle } } : null),
    [url, scene.title, storyTitle],
  );
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.muted = muted;
    p.timeUpdateEventInterval = 0.25;
    p.keepScreenOnWhilePlaying = true;
  });

  const { status, error } = useEvent(player, 'statusChange', { status: player.status, error: undefined });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });

  const mountedRef = useRef(true);
  const readyRef = useRef(false);
  const endedRef = useRef(!interactive);
  const userPausedRef = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Latest props for native event callbacks, updated after each commit.
  const latest = useRef({ interactive, active, onEnded: props.onEnded, onPosition: props.onPosition });
  useLayoutEffect(() => {
    latest.current = { interactive, active, onEnded: props.onEnded, onPosition: props.onPosition };
  });
  /** Becomes true at the first readyToPlay; later loading states are "buffering". */
  const [hasLoaded, setHasLoaded] = useState(false);

  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [forcedMute, setForcedMute] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    const pending = timers.current; // same array for the component's lifetime
    return () => {
      mountedRef.current = false;
      pending.forEach(clearTimeout);
    };
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(() => mountedRef.current && fn(), ms));
  }, []);

  /**
   * Browsers may block autoplay with sound. If play() does not take effect,
   * retry muted (and offer "tap to unmute"); if that is blocked too, show a
   * large play button so the next tap is a user gesture.
   */
  const tryPlay = useCallback(() => {
    userPausedRef.current = false;
    player.play();
    if (Platform.OS !== 'web') return;
    later(() => {
      if (player.playing || userPausedRef.current || endedRef.current || !latest.current.active) return;
      if (!player.muted) {
        setPlayerMuted(player, true);
        setForcedMute(true);
        player.play();
        later(() => {
          if (!player.playing && !userPausedRef.current && !endedRef.current) setAutoplayBlocked(true);
        }, AUTOPLAY_CHECK_MS);
      } else {
        setAutoplayBlocked(true);
      }
    }, AUTOPLAY_CHECK_MS);
  }, [later, player]);

  useEventListener(player, 'statusChange', ({ status: next }) => {
    if (next !== 'readyToPlay' || readyRef.current) return;
    readyRef.current = true;
    setHasLoaded(true);
    if (startAt > 0.5) seekPlayer(player, startAt, scene.durationSeconds);
    if (latest.current.interactive && latest.current.active) tryPlay();
  });

  useEventListener(player, 'playToEnd', () => {
    if (endedRef.current || !latest.current.interactive) return;
    endedRef.current = true;
    player.pause();
    latest.current.onEnded(scene.id);
  });

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    latest.current.onPosition(scene.id, currentTime);
  });

  // Preference changes (mute button) apply to the live player.
  useEffect(() => {
    setPlayerMuted(player, muted || forcedMute);
  }, [muted, forcedMute, player]);

  // Leaving the screen or backgrounding the app pauses playback.
  useEffect(() => {
    if (!active && player.playing) player.pause();
  }, [active, player]);

  // ---- controls visibility -------------------------------------------------
  const [controlsVisible, setControlsVisible] = useState(true);
  const opacity = useSharedValue(1);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastShown = useRef(0);
  const showControls = useCallback(() => {
    lastShown.current = Date.now();
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => mountedRef.current && setControlsVisible(false), HIDE_CONTROLS_AFTER_MS);
  }, []);
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);
  const pinned = !isPlaying || status !== 'readyToPlay';
  const shown = interactive && (controlsVisible || pinned);
  useEffect(() => {
    opacity.set(withTiming(shown ? 1 : 0, { duration: reducedMotion ? 0 : 220 }));
  }, [shown, reducedMotion, opacity]);
  // Starting or resuming playback briefly reveals the controls.
  useEventListener(player, 'playingChange', ({ isPlaying: playing }) => {
    if (playing) showControls();
  });
  const controlsStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  // Desktop: moving the mouse reveals the controls (throttled to avoid re-rendering on every pixel).
  const onPointerMove = useCallback(() => {
    if (Date.now() - lastShown.current > 400) showControls();
  }, [showControls]);

  const togglePlay = useCallback(() => {
    showControls();
    if (player.playing) {
      userPausedRef.current = true;
      player.pause();
    } else {
      setAutoplayBlocked(false);
      tryPlay();
    }
  }, [player, showControls, tryPlay]);

  const seek = useCallback(
    (seconds: number) => {
      const applied = seekPlayer(player, seconds, scene.durationSeconds);
      latest.current.onPosition(scene.id, applied);
      showControls();
    },
    [player, scene.durationSeconds, scene.id, showControls],
  );

  const toggleMute = useCallback(() => {
    showControls();
    if (forcedMute) {
      setForcedMute(false);
      if (muted) props.onToggleMute();
      return;
    }
    props.onToggleMute();
  }, [forcedMute, muted, props, showControls]);

  // ---- keyboard shortcuts (web) -------------------------------------------
  useEffect(() => {
    if (Platform.OS !== 'web' || !interactive) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === ' ' || e.key === 'k') {
        if (target?.getAttribute('role') === 'button') return; // let the focused button handle Space
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seek(player.currentTime + 5);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seek(player.currentTime - 5);
      } else if (e.key === 'm') {
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [interactive, player, seek, toggleMute, togglePlay]);

  const failed = !url || status === 'error';
  const loading = !failed && status !== 'readyToPlay';

  return (
    <View style={styles.stage} testID="scene-player" onPointerMove={Platform.OS === 'web' ? onPointerMove : undefined}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => (shown && isPlaying ? setControlsVisible(false) : showControls())}
        accessible={false}
        testID="player-surface"
      >
        <VideoView
          player={player}
          style={styles.video}
          contentFit="contain"
          nativeControls={false}
          fullscreenOptions={{ enable: false }}
          allowsPictureInPicture={false}
          playsInline
          testID="video-view"
        />
      </Pressable>

      {loading && interactive ? (
        <View style={styles.center} pointerEvents="none" testID="player-loading">
          <ActivityIndicator size="large" color={colors.text} accessibilityLabel={hasLoaded ? 'Buffering' : 'Loading video'} />
        </View>
      ) : null}

      {failed ? (
        <View style={[styles.center, styles.errorBox]} testID="player-error" accessibilityRole="alert">
          <Feather name="alert-triangle" size={28} color={colors.warning} />
          <AppText variant="title">This scene couldn’t be played</AppText>
          <AppText tone="muted" style={styles.errorText}>
            {!url ? 'No media server is configured for this build.' : error?.message ?? 'Check your connection and try again.'}
          </AppText>
          <View style={styles.errorActions}>
            <Button label="Retry" icon="refresh-cw" onPress={props.onRetry} testID="player-retry" />
            <Button label="Back" variant="secondary" onPress={props.onBack} />
          </View>
        </View>
      ) : null}

      {autoplayBlocked && interactive && !failed ? (
        <View style={styles.center}>
          <Pressable
            onPress={togglePlay}
            accessibilityRole="button"
            accessibilityLabel="Play"
            style={styles.bigPlay}
            testID="player-tap-to-play"
          >
            <Feather name="play" size={34} color={colors.onAccent} />
          </Pressable>
        </View>
      ) : null}

      {forcedMute && interactive && isPlaying ? (
        <Pressable onPress={toggleMute} style={styles.unmute} accessibilityRole="button" accessibilityLabel="Unmute" testID="player-unmute-chip">
          <Feather name="volume-x" size={16} color={colors.text} />
          <AppText variant="small">Tap to unmute</AppText>
        </Pressable>
      ) : null}

      {interactive && !failed ? (
        <Animated.View style={[StyleSheet.absoluteFill, controlsStyle]} pointerEvents={shown ? 'box-none' : 'none'}>
          <PlayerTopBar storyTitle={storyTitle} sceneTitle={scene.title} muted={muted || forcedMute} onBack={props.onBack} onToggleMute={toggleMute} />
          <PlayerBottomBar
            player={player}
            fallbackDuration={scene.durationSeconds}
            isPlaying={isPlaying}
            onTogglePlay={togglePlay}
            onSeek={seek}
            onInteract={showControls}
            reducedMotion={reducedMotion}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // <video> is a replaced element: absolute insets alone don't stretch it, so size it explicitly.
  video: { width: '100%', height: '100%' },
  stage: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.black },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  errorBox: { backgroundColor: colors.scrimStrong, gap: space.md, padding: space.xxl },
  errorText: { textAlign: 'center', maxWidth: 420 },
  errorActions: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  bigPlay: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 4,
  },
  unmute: {
    position: 'absolute',
    top: 96,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.scrimStrong,
  },
});
