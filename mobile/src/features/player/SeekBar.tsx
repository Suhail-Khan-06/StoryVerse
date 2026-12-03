import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/AppText';
import { colors, radii, space } from '@/theme/tokens';
import { formatClock } from '@/utils/format';

interface SeekBarProps {
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
  /** Called on any interaction so the parent can keep controls visible. */
  onInteract?: () => void;
  reducedMotion?: boolean;
}

const TRACK_HEIGHT = 4;
const THUMB = 14;

/**
 * Scrubbable timeline. The drag is tracked on the UI thread (Gesture Handler
 * pan + Reanimated shared values); only the final position crosses back to
 * JavaScript to seek the player. Screen readers get an adjustable control
 * with increment/decrement actions, and the player also has ±10 s buttons
 * and arrow-key shortcuts as conventional alternatives.
 */
export function SeekBar({ position, duration, onSeek, onInteract, reducedMotion }: SeekBarProps) {
  const width = useSharedValue(1);
  const scrubbing = useSharedValue(false);
  const scrubFraction = useSharedValue(0);
  const fraction = useSharedValue(duration > 0 ? position / duration : 0);
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (scrubbing.get()) return;
    const target = duration > 0 ? Math.min(1, Math.max(0, position / duration)) : 0;
    fraction.set(reducedMotion ? target : withTiming(target, { duration: 250, easing: Easing.linear }));
  }, [position, duration, reducedMotion, fraction, scrubbing]);

  const onScrub = useCallback(
    (f: number) => {
      setScrubSeconds(f * duration);
      onInteract?.();
    },
    [duration, onInteract],
  );
  const onCommit = useCallback(
    (f: number) => {
      setScrubSeconds(null);
      onSeek(f * duration);
    },
    [duration, onSeek],
  );

  const pan = usePanGesture({
    minDistance: 0,
    hitSlop: { top: 14, bottom: 14 },
    onBegin: (e) => {
      'worklet';
      scrubbing.set(true);
      scrubFraction.set(Math.min(1, Math.max(0, e.x / width.get())));
      scheduleOnRN(onScrub, scrubFraction.get());
    },
    onUpdate: (e) => {
      'worklet';
      scrubFraction.set(Math.min(1, Math.max(0, e.x / width.get())));
      scheduleOnRN(onScrub, scrubFraction.get());
    },
    onFinalize: () => {
      'worklet';
      if (!scrubbing.get()) return;
      scrubbing.set(false);
      fraction.set(scrubFraction.get());
      scheduleOnRN(onCommit, scrubFraction.get());
    },
  });

  const fillStyle = useAnimatedStyle(() => ({
    width: `${(scrubbing.get() ? scrubFraction.get() : fraction.get()) * 100}%`,
  }));
  const thumbStyle = useAnimatedStyle(() => {
    const f = scrubbing.get() ? scrubFraction.get() : fraction.get();
    return {
      transform: [{ translateX: f * width.get() - THUMB / 2 }, { scale: withTiming(scrubbing.get() ? 1.35 : 1, { duration: 120 }) }],
    };
  });

  const onLayout = (e: LayoutChangeEvent) => {
    width.set(Math.max(1, e.nativeEvent.layout.width));
  };

  const step = Math.min(10, Math.max(1, duration / 10));
  return (
    <View style={styles.wrap}>
      {scrubSeconds !== null ? (
        <View style={styles.bubble} pointerEvents="none">
          <AppText variant="mono">{formatClock(scrubSeconds)}</AppText>
        </View>
      ) : null}
      <GestureDetector gesture={pan}>
        <View
          style={styles.hit}
          onLayout={onLayout}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Playback position"
          accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(position), text: `${formatClock(position)} of ${formatClock(duration)}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            onInteract?.();
            if (e.nativeEvent.actionName === 'increment') onSeek(Math.min(duration, position + step));
            if (e.nativeEvent.actionName === 'decrement') onSeek(Math.max(0, position - step));
          }}
          testID="seek-bar"
        >
          <View style={styles.track}>
            <Animated.View style={[styles.fill, fillStyle]} />
          </View>
          <Animated.View style={[styles.thumb, thumbStyle]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', justifyContent: 'center' },
  hit: { height: 28, justifyContent: 'center', cursor: 'pointer' } as never,
  track: { height: TRACK_HEIGHT, borderRadius: radii.pill, backgroundColor: 'rgba(245,243,255,0.22)', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.accent },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.text,
  },
  bubble: {
    position: 'absolute',
    bottom: 30,
    alignSelf: 'center',
    backgroundColor: colors.scrimStrong,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radii.xs,
  },
});
