import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/tokens';

import { AppText } from './AppText';

export function Section({ title, caption, right, children, testID }: { title: string; caption?: string; right?: ReactNode; children: ReactNode; testID?: string }) {
  return (
    <View style={styles.section} testID={testID}>
      <View style={styles.head}>
        <View style={styles.titles}>
          <AppText variant="title" accessibilityRole="header">
            {title}
          </AppText>
          {caption ? (
            <AppText variant="small" tone="muted">
              {caption}
            </AppText>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
  titles: { flex: 1, gap: 2 },
});
