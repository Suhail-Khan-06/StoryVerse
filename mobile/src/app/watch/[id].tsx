import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/Button';
import { ErrorState, StateView } from '@/components/StateView';
import { validateGraph } from '@/domain/story-engine';
import { PlayerScreen } from '@/features/player/PlayerScreen';
import { useHydration } from '@/hooks/useHydration';
import { NotFoundError } from '@/services/http';
import { useStory, useStoryGraph } from '@/services/queries';
import { colors, space } from '@/theme/tokens';

export default function WatchRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const hydrated = useHydration();
  const graphQuery = useStoryGraph(id);
  const storyQuery = useStory(id);
  const graph = graphQuery.data?.data;
  const story = storyQuery.data?.data;
  // Never play a graph that fails validation (broken targets, cycles, ...).
  const graphErrors = useMemo(() => (graph ? validateGraph(graph) : []), [graph]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const chrome = (
    <View style={[styles.back, { top: insets.top + space.sm, left: insets.left + space.md }]}>
      <IconButton icon="arrow-left" tone="onMedia" accessibilityLabel="Back" onPress={back} />
    </View>
  );

  if (graphQuery.error instanceof NotFoundError || storyQuery.error instanceof NotFoundError) {
    return (
      <View style={styles.root}>
        <StateView icon="film" title="Story not found" actionLabel="Back to Discover" onAction={() => router.replace('/')} testID="watch-not-found" />
        {chrome}
      </View>
    );
  }
  if (graphQuery.isError || storyQuery.isError) {
    return (
      <View style={styles.root}>
        <ErrorState onRetry={() => { void graphQuery.refetch(); void storyQuery.refetch(); }} />
        {chrome}
      </View>
    );
  }
  if (!graph || !story || !hydrated) {
    return (
      <View style={styles.root} testID="watch-loading">
        <ActivityIndicator size="large" color={colors.text} accessibilityLabel="Loading story" />
        {chrome}
      </View>
    );
  }
  if (graphErrors.length > 0) {
    return (
      <View style={styles.root}>
        <StateView
          icon="alert-octagon"
          title="This story can't be played"
          message={`Its scene graph failed validation (${graphErrors[0]!.code}).`}
          actionLabel="Back"
          onAction={back}
          testID="watch-invalid-graph"
        />
      </View>
    );
  }
  return <PlayerScreen key={`${graph.storyId}@${graph.version}`} graph={graph} story={story} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute' },
});
