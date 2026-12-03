import { useEvent } from 'expo';
import type { VideoPlayer } from 'expo-video';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { IconButton } from '@/components/Button';
import { colors, space } from '@/theme/tokens';
import { formatClock } from '@/utils/format';

import { SeekBar } from './SeekBar';

interface TopBarProps {
  storyTitle: string;
  sceneTitle: string;
  muted: boolean;
  onBack: () => void;
  onToggleMute: () => void;
}

export function PlayerTopBar({ storyTitle, sceneTitle, muted, onBack, onToggleMute }: TopBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.top, { paddingTop: insets.top + space.sm, paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md }]}>
      <IconButton icon="arrow-left" tone="onMedia" accessibilityLabel="Back" onPress={onBack} testID="player-back" />
      <View style={styles.titles}>
        <AppText variant="label" tone="accent" numberOfLines={1}>
          {storyTitle}
        </AppText>
        <AppText variant="heading" numberOfLines={1} testID="player-scene-title">
          {sceneTitle}
        </AppText>
      </View>
      <IconButton
        icon={muted ? 'volume-x' : 'volume-2'}
        tone="onMedia"
        accessibilityLabel={muted ? 'Unmute' : 'Mute'}
        accessibilityState={{ checked: muted }}
        onPress={onToggleMute}
        testID="player-mute"
      />
    </View>
  );
}

interface BottomBarProps {
  player: VideoPlayer;
  fallbackDuration: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onInteract: () => void;
  reducedMotion: boolean;
}

/**
 * Subscribes to the player's timeUpdate events itself, so only this bar
 * re-renders as playback advances — not the whole player screen.
 */
export function PlayerBottomBar({ player, fallbackDuration, isPlaying, onTogglePlay, onSeek, onInteract, reducedMotion }: BottomBarProps) {
  const insets = useSafeAreaInsets();
  const { currentTime } = useEvent(player, 'timeUpdate', {
    currentTime: player.currentTime,
    bufferedPosition: 0,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
  });
  const duration = player.duration > 0 ? player.duration : fallbackDuration;
  const skip = useCallback(
    (delta: number) => {
      onInteract();
      onSeek(Math.min(Math.max(0, currentTime + delta), Math.max(0, duration - 0.05)));
    },
    [currentTime, duration, onInteract, onSeek],
  );

  return (
    <View style={[styles.bottom, { paddingBottom: insets.bottom + space.md, paddingLeft: insets.left + space.lg, paddingRight: insets.right + space.lg }]}>
      <SeekBar position={currentTime} duration={duration} onSeek={onSeek} onInteract={onInteract} reducedMotion={reducedMotion} />
      <View style={styles.row}>
        <View style={styles.buttons}>
          <IconButton
            icon={isPlaying ? 'pause' : 'play'}
            tone="onMedia"
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
            onPress={onTogglePlay}
            testID="player-play-pause"
          />
          <IconButton icon="rotate-ccw" tone="onMedia" size={20} accessibilityLabel="Back 10 seconds" onPress={() => skip(-10)} testID="player-back10" />
          <IconButton icon="rotate-cw" tone="onMedia" size={20} accessibilityLabel="Forward 10 seconds" onPress={() => skip(10)} testID="player-fwd10" />
        </View>
        <AppText variant="mono" testID="player-time" accessibilityLabel={`${formatClock(currentTime)} of ${formatClock(duration)}`}>
          {formatClock(currentTime)} / {formatClock(duration)}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingBottom: space.lg,
    backgroundColor: 'rgba(5,6,10,0.45)',
  },
  titles: { flex: 1, gap: 2 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: space.md, gap: space.xs, backgroundColor: 'rgba(5,6,10,0.55)' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  mono: { color: colors.text },
});
