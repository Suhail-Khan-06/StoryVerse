import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { focusRing, type InteractionState } from '@/components/Button';
import type { Choice } from '@/domain/story-engine';
import { colors, radii, space } from '@/theme/tokens';

interface ChoiceOverlayProps {
  prompt?: string | null;
  choices: Choice[];
  /** Returns false if the engine rejected the choice. */
  onChoose: (choiceId: string) => boolean;
  reducedMotion: boolean;
}

/**
 * Decision panel shown when a non-terminal scene ends. It slides up over the
 * final frame (Reanimated), accepts taps, Enter/Space on a focused option, or
 * the number keys on web, and locks after the first accepted choice so rapid
 * repeated input cannot trigger a second transition.
 */
export function ChoiceOverlay({ prompt, choices, onChoose, reducedMotion }: ChoiceOverlayProps) {
  const insets = useSafeAreaInsets();
  const [chosen, setChosen] = useState<string | null>(null);
  const lock = useRef(false);
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (!reducedMotion) progress.set(withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }));
  }, [progress, reducedMotion]);

  const panelStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * 32 }],
  }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));

  const pick = useCallback(
    (id: string) => {
      if (lock.current) return;
      lock.current = true;
      if (onChoose(id)) {
        setChosen(id);
      } else {
        lock.current = false;
      }
    },
    [onChoose],
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const index = Number.parseInt(e.key, 10) - 1;
      const choice = Number.isInteger(index) ? choices[index] : undefined;
      if (choice) {
        e.preventDefault();
        pick(choice.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices, pick]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none" testID="choice-overlay">
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]} pointerEvents="none" />
      <Animated.View
        style={[styles.panel, { paddingBottom: insets.bottom + space.xxl, paddingLeft: insets.left + space.xxl, paddingRight: insets.right + space.xxl }, panelStyle]}
        accessibilityViewIsModal
      >
        <AppText variant="label" tone="accent">
          Your decision
        </AppText>
        {prompt ? (
          <AppText variant="title" accessibilityRole="header" accessibilityLiveRegion="assertive" style={styles.prompt}>
            {prompt}
          </AppText>
        ) : null}
        <View style={styles.choices}>
          {choices.map((c, i) => {
            const isChosen = chosen === c.id;
            return (
              <Pressable
                key={c.id}
                onPress={() => pick(c.id)}
                disabled={chosen !== null}
                accessibilityRole="button"
                accessibilityLabel={`Option ${i + 1}: ${c.label}`}
                accessibilityState={{ disabled: chosen !== null, selected: isChosen }}
                testID={`choice-${c.id}`}
                style={(s) => {
                  const st = s as InteractionState;
                  return [
                    styles.choice,
                    (st.hovered || st.pressed) && styles.choiceHover,
                    isChosen && styles.choiceChosen,
                    chosen !== null && !isChosen && styles.choiceDim,
                    focusRing(st),
                  ];
                }}
              >
                <View style={[styles.key, isChosen && styles.keyChosen]}>
                  <AppText variant="mono" style={{ color: isChosen ? colors.onAccent : colors.text }}>
                    {i + 1}
                  </AppText>
                </View>
                <AppText variant="bodyStrong" style={styles.choiceLabel}>
                  {c.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: colors.scrim },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: space.xxl,
    gap: space.md,
    alignItems: 'center',
  },
  prompt: { textAlign: 'center', maxWidth: 680 },
  choices: { width: '100%', maxWidth: 560, gap: space.sm, marginTop: space.sm },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 60,
    paddingHorizontal: space.lg,
    borderRadius: radii.md,
    backgroundColor: 'rgba(22,27,36,0.92)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  choiceHover: { borderColor: colors.accent },
  choiceChosen: { borderColor: colors.accent, backgroundColor: colors.surfaceRaised },
  choiceDim: { opacity: 0.4 },
  key: { width: 28, height: 28, borderRadius: radii.xs, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  keyChosen: { backgroundColor: colors.accent },
  choiceLabel: { flex: 1 },
});
