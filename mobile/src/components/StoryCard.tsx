import { Link } from 'expo-router';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { selectDiscovered, selectProgress, useProgressStore } from '@/stores/progressStore';
import { radii, space } from '@/theme/tokens';
import type { StorySummary } from '@/types/api';
import { formatEndings, formatRuntime } from '@/utils/format';

import { AppText } from './AppText';
import { focusRing, type InteractionState } from './Button';
import { LinkPressable } from './LinkPressable';
import { PosterImage } from './PosterImage';

interface StoryCardProps {
  story: StorySummary;
  /** Fixed width for horizontal rails; omit inside grids. */
  width?: number;
}

/**
 * Poster card used by Discover rails, Explore results and the Library.
 * Subscribes only to its own story's progress slice, so updating one story's
 * progress does not re-render every card.
 */
export const StoryCard = memo(function StoryCard({ story, width }: StoryCardProps) {
  const progress = useProgressStore(selectProgress(story.id));
  const discovered = useProgressStore(selectDiscovered(story.id))?.length ?? 0;
  const status =
    progress?.phase === 'choosing'
      ? 'Decision waiting'
      : progress && progress.phase !== 'completed'
        ? `In progress · scene ${progress.visitedSceneIds.length}`
        : discovered > 0
          ? `${discovered} of ${story.endingCount} endings found`
          : null;

  return (
    <Link href={{ pathname: '/story/[id]', params: { id: story.id } }} asChild>
      <LinkPressable
        accessibilityRole="link"
        accessibilityLabel={`${story.title}. ${story.genreName}, ${formatEndings(story.endingCount)}.${status ? ` ${status}.` : ''}`}
        testID={`story-card-${story.id}`}
        interactionStyle={(state) => [styles.card, width ? { width } : null, focusRing(state)]}
      >
        {(s) => {
          const state = s as InteractionState;
          return (
            <>
              <View style={[styles.posterWrap, (state.hovered || state.pressed) && styles.posterActive]}>
                <PosterImage path={story.posterUrl} alt={null} aspectRatio={2 / 3} />
              </View>
              <View style={styles.meta}>
                <AppText variant="heading" numberOfLines={1}>
                  {story.title}
                </AppText>
                <AppText variant="small" tone="muted" numberOfLines={1}>
                  {story.genreName} · {formatRuntime(story.duration)}
                </AppText>
                {status ? (
                  <AppText variant="small" tone="accent" numberOfLines={1}>
                    {status}
                  </AppText>
                ) : null}
              </View>
            </>
          );
        }}
      </LinkPressable>
    </Link>
  );
});

const styles = StyleSheet.create({
  card: { gap: space.sm, borderRadius: radii.sm },
  posterWrap: { borderRadius: radii.sm, overflow: 'hidden' },
  posterActive: { opacity: 0.85 },
  meta: { gap: 2 },
});
