import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { ConnectivityBanner } from '@/components/ConnectivityBanner';
import { EndingDots } from '@/components/EndingDots';
import { PosterImage } from '@/components/PosterImage';
import { Skeleton } from '@/components/Skeleton';
import { ErrorState, StateView } from '@/components/StateView';
import { useStoryActions } from '@/features/story/useStoryActions';
import { useResponsive } from '@/hooks/useResponsive';
import { NotFoundError } from '@/services/http';
import { useStory } from '@/services/queries';
import { colors, layout, radii, space } from '@/theme/tokens';
import type { StoryDetail } from '@/types/api';
import { formatEndings, formatRuntime } from '@/utils/format';

export default function StoryDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gutter } = useResponsive();
  const query = useStory(id);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.x5 }} testID="story-screen">
      <View style={[styles.inner, { paddingHorizontal: gutter }]}>
        <View style={styles.topBar}>
          <IconButton icon="arrow-left" accessibilityLabel="Back" onPress={back} testID="story-back" />
        </View>
        <ConnectivityBanner />
        {query.isPending ? (
          <DetailsSkeleton />
        ) : query.error instanceof NotFoundError ? (
          <StateView
            icon="film"
            title="Story not found"
            message="This story isn't in the catalogue. It may have been removed or the link is wrong."
            actionLabel="Back to Discover"
            onAction={() => router.replace('/')}
            testID="story-not-found"
          />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : query.data ? (
          <Details story={query.data.data} />
        ) : null}
      </View>
    </ScrollView>
  );
}

function Details({ story }: { story: StoryDetail }) {
  const { isWide } = useResponsive();
  const actions = useStoryActions(story.id);
  const discoveredCount = story.endings.filter((e) => actions.discovered.includes(e.id)).length;

  return (
    <View style={[styles.details, isWide && styles.detailsWide]}>
      <View style={[styles.posterCol, isWide && styles.posterColWide]}>
        <PosterImage path={story.posterUrl} alt={`${story.title} poster`} aspectRatio={2 / 3} priority="high" radius={radii.md} />
      </View>
      <View style={[styles.info, isWide && styles.infoWide]}>
        <AppText variant="label" tone="accent">
          {story.genreName}
        </AppText>
        <AppText variant={isWide ? 'hero' : 'display'} accessibilityRole="header" testID="story-title">
          {story.title}
        </AppText>
        <AppText variant="bodyStrong">{story.tagline}</AppText>

        <View style={styles.facts}>
          <Fact icon="clock" text={formatRuntime(story.duration)} />
          <Fact icon="film" text={`${story.sceneCount} scenes`} />
          <Fact icon="git-branch" text={formatEndings(story.endingCount)} />
        </View>

        <AppText tone="muted" style={styles.synopsis}>
          {story.synopsis}
        </AppText>

        <View style={styles.actions}>
          <Button label={actions.playLabel} icon="play" size="lg" onPress={actions.play} testID="story-play" />
          {actions.canResume ? (
            <Button label="Restart" icon="rotate-ccw" variant="secondary" size="lg" onPress={actions.restart} testID="story-restart" />
          ) : null}
          <Button
            label={actions.inWatchlist ? 'In watchlist' : 'Add to watchlist'}
            icon={actions.inWatchlist ? 'check' : 'plus'}
            variant="secondary"
            size="lg"
            accessibilityState={{ selected: actions.inWatchlist }}
            onPress={actions.toggleWatchlist}
            testID="story-watchlist"
          />
        </View>

        <View style={styles.endings} testID="story-endings">
          <View style={styles.endingsHead}>
            <AppText variant="heading">Endings</AppText>
            <EndingDots endings={story.endings} discovered={actions.discovered} />
          </View>
          {story.endings.map((e) => {
            const found = actions.discovered.includes(e.id);
            return (
              <View key={e.id} style={styles.endingRow}>
                <Feather name={found ? 'unlock' : 'lock'} size={16} color={found ? colors.accent : colors.textFaint} />
                <AppText tone={found ? 'default' : 'faint'}>{found ? e.title : 'Undiscovered ending'}</AppText>
              </View>
            );
          })}
          {discoveredCount < story.endingCount ? (
            <AppText variant="small" tone="muted">
              Different choices lead to different endings.
            </AppText>
          ) : (
            <AppText variant="small" tone="accent">
              You have found every ending.
            </AppText>
          )}
        </View>
      </View>
    </View>
  );
}

function Fact({ icon, text }: { icon: 'clock' | 'film' | 'git-branch'; text: string }) {
  return (
    <View style={styles.fact}>
      <Feather name={icon} size={15} color={colors.textMuted} />
      <AppText variant="small" tone="muted">
        {text}
      </AppText>
    </View>
  );
}

function DetailsSkeleton() {
  const { isWide } = useResponsive();
  return (
    <View style={[styles.details, isWide && styles.detailsWide]} testID="story-skeleton">
      <View style={[styles.posterCol, isWide && styles.posterColWide]}>
        <Skeleton aspectRatio={2 / 3} radius={radii.md} />
      </View>
      <View style={[styles.info, isWide && styles.infoWide]}>
        <Skeleton width={100} height={14} />
        <Skeleton width="60%" height={44} />
        <Skeleton width="90%" height={16} />
        <Skeleton width="85%" height={16} />
        <Skeleton width={200} height={52} radius={radii.md} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  inner: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', gap: space.lg },
  topBar: { flexDirection: 'row', marginLeft: -space.md },
  details: { gap: space.xxl },
  detailsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: space.x5 },
  posterCol: { width: '62%', maxWidth: 320, alignSelf: 'center' },
  posterColWide: { width: 340, maxWidth: 340, alignSelf: 'flex-start' },
  info: { gap: space.md },
  // flex:1 only beside the poster; in the phone stack it would set flexBasis 0.
  infoWide: { flex: 1 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, marginTop: space.xs },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  synopsis: { maxWidth: 620 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  endings: { marginTop: space.lg, gap: space.md, padding: space.lg, borderRadius: radii.md, backgroundColor: colors.surface, maxWidth: 620 },
  endingsHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  endingRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
