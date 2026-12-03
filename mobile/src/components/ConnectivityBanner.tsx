import { Feather } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '@/services/queries';
import { useConnectivityStore } from '@/stores/connectivityStore';
import { colors, radii, space } from '@/theme/tokens';

import { AppText } from './AppText';
import { Button } from './Button';

/**
 * Tells the viewer when the catalogue is coming from the bundled copy rather
 * than the live API, and lets them retry. Hidden while the API is reachable.
 */
export function ConnectivityBanner() {
  const status = useConnectivityStore((s) => s.status);
  const queryClient = useQueryClient();
  const [retrying, setRetrying] = useState(false);
  if (status !== 'offline' && status !== 'unconfigured') return null;

  const retry = async () => {
    setRetrying(true);
    try {
      await queryClient.invalidateQueries({ queryKey: queryKeys.all });
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={styles.banner} accessibilityRole="alert" testID="connectivity-banner">
      <Feather name="cloud-off" size={18} color={colors.warning} />
      <View style={styles.text}>
        <AppText variant="bodyStrong">Offline catalogue</AppText>
        <AppText variant="small" tone="muted">
          {status === 'unconfigured'
            ? 'This build has no server configured, so it shows the stories bundled with the app.'
            : "Can't reach the StoryVerse server. Showing the stories bundled with the app; videos still need a connection."}
        </AppText>
      </View>
      {status === 'offline' ? (
        <Button label={retrying ? 'Retrying…' : 'Retry'} variant="secondary" onPress={retry} disabled={retrying} testID="connectivity-retry" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    paddingLeft: space.lg,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderLeftWidth: 3,
    borderLeftColor: colors.warning,
  },
  text: { flex: 1, gap: 2 },
});
