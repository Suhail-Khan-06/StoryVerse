import { Feather } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EndingDots } from '@/components/EndingDots';
import { colors, space } from '@/theme/tokens';
import type { EndingRef } from '@/types/api';

interface EndingPanelProps {
  endingTitle: string;
  endings: EndingRef[];
  discovered: string[];
  onRestart: () => void;
  onDetails: () => void;
  onDiscover: () => void;
  reducedMotion: boolean;
}

/** Terminal state: names the ending reached and offers restart or a way out. */
export function EndingPanel({ endingTitle, endings, discovered, onRestart, onDetails, onDiscover, reducedMotion }: EndingPanelProps) {
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(reducedMotion ? 1 : 0);
  useEffect(() => {
    if (!reducedMotion) progress.set(withTiming(1, { duration: 520, easing: Easing.out(Easing.quad) }));
  }, [progress, reducedMotion]);
  const style = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const found = endings.filter((e) => discovered.includes(e.id)).length;
  const remaining = endings.length - found;

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xxl }, style]}
      accessibilityViewIsModal
      testID="ending-panel"
    >
      <View style={styles.content}>
        <AppText variant="label" tone="accent">
          Ending reached
        </AppText>
        <AppText variant="hero" style={styles.title} accessibilityRole="header" testID="ending-title">
          {endingTitle}
        </AppText>
        <EndingDots endings={endings} discovered={discovered} />
        <View style={styles.list}>
          {endings.map((e) => {
            const isFound = discovered.includes(e.id);
            return (
              <View key={e.id} style={styles.item}>
                <Feather name={isFound ? 'unlock' : 'lock'} size={15} color={isFound ? colors.accent : colors.textFaint} />
                <AppText tone={isFound ? 'default' : 'faint'}>{isFound ? e.title : 'Undiscovered ending'}</AppText>
              </View>
            );
          })}
        </View>
        <AppText tone="muted" style={styles.center}>
          {remaining > 0
            ? `${remaining} ${remaining === 1 ? 'ending is' : 'endings are'} still out there. Make different choices to find ${remaining === 1 ? 'it' : 'them'}.`
            : 'You have discovered every ending in this story.'}
        </AppText>
        <View style={styles.actions}>
          <Button label="Play again" icon="rotate-ccw" size="lg" onPress={onRestart} testID="ending-restart" />
          <Button label="Story details" variant="secondary" size="lg" onPress={onDetails} testID="ending-details" />
          <Button label="Discover" variant="ghost" size="lg" onPress={onDiscover} testID="ending-discover" />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.scrimStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xxl },
  content: { alignItems: 'center', gap: space.lg, maxWidth: 560, width: '100%' },
  title: { textAlign: 'center', fontFamily: 'InstrumentSerif_400Regular_Italic' },
  list: { gap: space.sm, alignSelf: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  center: { textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm, marginTop: space.md },
});
