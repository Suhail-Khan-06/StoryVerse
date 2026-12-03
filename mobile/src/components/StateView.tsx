import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme/tokens';

import { AppText } from './AppText';
import { Button, type IconName } from './Button';

interface StateViewProps {
  icon: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
  compact?: boolean;
}

/** Shared empty / error presentation so every screen handles both consistently. */
export function StateView({ icon, title, message, actionLabel, onAction, testID, compact }: StateViewProps) {
  return (
    <View style={[styles.wrap, compact && styles.compact]} testID={testID} accessibilityRole="summary">
      <Feather name={icon} size={compact ? 22 : 28} color={colors.textMuted} />
      <AppText variant={compact ? 'heading' : 'title'} style={styles.center}>
        {title}
      </AppText>
      {message ? (
        <AppText tone="muted" style={[styles.center, styles.message]}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? <Button label={actionLabel} variant="secondary" onPress={onAction} style={styles.action} /> : null}
    </View>
  );
}

export function ErrorState({ onRetry, message, testID }: { onRetry?: () => void; message?: string; testID?: string }) {
  return (
    <StateView
      icon="alert-circle"
      title="Something went wrong"
      message={message ?? "We couldn't load this. Check your connection and try again."}
      actionLabel={onRetry ? 'Try again' : undefined}
      onAction={onRetry}
      testID={testID ?? 'error-state'}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: space.x5, paddingHorizontal: space.xxl, gap: space.md },
  compact: { paddingVertical: space.x3 },
  center: { textAlign: 'center' },
  message: { maxWidth: 420 },
  action: { marginTop: space.sm },
});
