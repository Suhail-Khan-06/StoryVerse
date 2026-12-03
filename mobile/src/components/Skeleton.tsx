import { useEffect } from 'react';
import { type DimensionValue, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { useMotion } from '@/hooks/useMotion';
import { colors, radii } from '@/theme/tokens';

interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  aspectRatio?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** Loading placeholder; pulses gently unless reduced motion is on. */
export function Skeleton({ width = '100%', height, aspectRatio, radius = radii.sm, style }: SkeletonProps) {
  const { reduced } = useMotion();
  const opacity = useSharedValue(0.55);
  useEffect(() => {
    if (reduced) {
      opacity.set(0.6);
      return;
    }
    opacity.set(withRepeat(withTiming(1, { duration: 900 }), -1, true));
    return () => cancelAnimation(opacity);
  }, [reduced, opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.base, { width, height, aspectRatio, borderRadius: radius }, animated, style]}
    />
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.surface },
});
