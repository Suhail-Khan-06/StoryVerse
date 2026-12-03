import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme/tokens';
import type { EndingRef } from '@/types/api';

import { AppText } from './AppText';

/** Discovered-ending indicator: one mark per ending, filled when found. */
export function EndingDots({ endings, discovered, showLabel = true }: { endings: EndingRef[]; discovered: string[]; showLabel?: boolean }) {
  const found = endings.filter((e) => discovered.includes(e.id)).length;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${found} of ${endings.length} endings discovered`}
      testID="ending-dots"
    >
      <View style={styles.dots}>
        {endings.map((e) => (
          <View key={e.id} style={[styles.dot, discovered.includes(e.id) ? styles.on : styles.off]} />
        ))}
      </View>
      {showLabel ? (
        <AppText variant="small" tone="muted">
          {found}/{endings.length} endings
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 14, height: 4, borderRadius: 2 },
  on: { backgroundColor: colors.accent },
  off: { backgroundColor: colors.border },
});
