import { useRouter } from 'expo-router';
import { View, StyleSheet } from 'react-native';

import { StateView } from '@/components/StateView';
import { colors } from '@/theme/tokens';

export default function NotFound() {
  const router = useRouter();
  return (
    <View style={styles.root}>
      <StateView icon="map" title="Page not found" message="That page doesn't exist." actionLabel="Go to Discover" onAction={() => router.replace('/')} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' } });
