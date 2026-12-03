import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { PosterImage } from '@/components/PosterImage';
import { Skeleton } from '@/components/Skeleton';
import { useStoryActions } from '@/features/story/useStoryActions';
import { useResponsive } from '@/hooks/useResponsive';
import { colors, radii, space } from '@/theme/tokens';
import type { StoryDetail } from '@/types/api';
import { formatEndings, formatRuntime } from '@/utils/format';

export function FeaturedHero({ story }: { story: StoryDetail }) {
  const router = useRouter();
  const { isWide } = useResponsive();
  const actions = useStoryActions(story.id);

  return (
    <View style={[styles.hero, isWide && styles.heroWide]} testID="featured-hero">
      <View style={[styles.media, isWide && styles.mediaWide]}>
        <PosterImage path={story.backdropUrl} alt={`Still from ${story.title}`} aspectRatio={16 / 9} priority="high" radius={radii.md} />
      </View>
      <View style={[styles.copy, isWide && styles.copyWide]}>
        <AppText variant="label" tone="accent">
          Featured · {story.genreName}
        </AppText>
        <AppText variant={isWide ? 'hero' : 'display'} accessibilityRole="header">
          {story.title}
        </AppText>
        <AppText variant="bodyStrong" tone="muted" style={styles.tagline}>
          {story.tagline}
        </AppText>
        <AppText tone="muted" numberOfLines={isWide ? 4 : 3}>
          {story.synopsis}
        </AppText>
        <AppText variant="small" tone="faint">
          {formatRuntime(story.duration)} · {story.sceneCount} scenes · {formatEndings(story.endingCount)}
        </AppText>
        <View style={styles.actions}>
          <Button label={actions.playLabel} icon="play" size="lg" onPress={actions.play} testID="hero-play" />
          <Button
            label="Details"
            variant="secondary"
            size="lg"
            onPress={() => router.push({ pathname: '/story/[id]', params: { id: story.id } })}
            testID="hero-details"
          />
          <Button
            label={actions.inWatchlist ? (isWide ? 'In watchlist' : 'Saved') : isWide ? 'Watchlist' : 'Save'}
            icon={actions.inWatchlist ? 'check' : 'plus'}
            variant="secondary"
            size="lg"
            accessibilityLabel={actions.inWatchlist ? `Remove ${story.title} from watchlist` : `Add ${story.title} to watchlist`}
            accessibilityState={{ selected: actions.inWatchlist }}
            onPress={actions.toggleWatchlist}
            testID="hero-watchlist"
          />
        </View>
      </View>
    </View>
  );
}

export function FeaturedHeroSkeleton() {
  const { isWide } = useResponsive();
  return (
    <View style={[styles.hero, isWide && styles.heroWide]} testID="featured-skeleton">
      <View style={[styles.media, isWide && styles.mediaWide]}>
        <Skeleton aspectRatio={16 / 9} radius={radii.md} />
      </View>
      <View style={[styles.copy, isWide && styles.copyWide]}>
        <Skeleton width={120} height={14} />
        <Skeleton width="70%" height={44} />
        <Skeleton width="90%" height={16} />
        <Skeleton width="80%" height={16} />
        <Skeleton width={220} height={48} radius={radii.md} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: space.xl },
  heroWide: { flexDirection: 'row-reverse', alignItems: 'center', gap: space.x4 },
  media: { width: '100%' },
  mediaWide: { flex: 1.25, width: undefined },
  copy: { gap: space.md },
  copyWide: { flex: 1 },
  tagline: { color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
});
