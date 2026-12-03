import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useResponsive } from '@/hooks/useResponsive';
import { colors, layout, space } from '@/theme/tokens';

import { AppText } from './AppText';

interface PageProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  headerRight?: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Page shell: safe areas, responsive gutters and a centred max width on desktop. */
export function Page({ children, title, subtitle, headerRight, scroll = true, refreshing, onRefresh, contentStyle, testID }: PageProps) {
  const insets = useSafeAreaInsets();
  const { gutter, isWide } = useResponsive();
  const header = title ? (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <AppText variant="display" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? <AppText tone="muted">{subtitle}</AppText> : null}
      </View>
      {headerRight}
    </View>
  ) : null;
  const inner = [styles.inner, { paddingHorizontal: gutter, paddingTop: (isWide ? space.x3 : space.lg) + insets.top }, contentStyle];

  if (!scroll) {
    return (
      <View style={styles.root} testID={testID}>
        <View style={[inner, styles.fill]}>
          {header}
          {children}
        </View>
      </View>
    );
  }
  return (
    <ScrollView
      style={styles.root}
      testID={testID}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: space.x5 + insets.bottom }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}
    >
      <View style={inner}>
        {header}
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  inner: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', gap: space.xxl },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.lg },
  headerText: { flex: 1, gap: space.xs },
});
