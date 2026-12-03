import { StyleSheet, View } from 'react-native';

import { useResponsive } from '@/hooks/useResponsive';
import { space } from '@/theme/tokens';
import type { StorySummary } from '@/types/api';

import { Skeleton } from './Skeleton';
import { StoryCard } from './StoryCard';

/**
 * Responsive poster grid for small, bounded lists (the catalogue holds a
 * handful of stories). Explore uses a virtualised FlatList instead.
 */
export function StoryGrid({ stories, testID }: { stories: StorySummary[]; testID?: string }) {
  const { gridColumns } = useResponsive();
  const basis = `${100 / gridColumns}%` as const;
  return (
    <View style={styles.grid} testID={testID}>
      {stories.map((story) => (
        <View key={story.id} style={[styles.cell, { width: basis }]}>
          <StoryCard story={story} />
        </View>
      ))}
    </View>
  );
}

export function StoryGridSkeleton({ count }: { count?: number }) {
  const { gridColumns } = useResponsive();
  const basis = `${100 / gridColumns}%` as const;
  return (
    <View style={styles.grid} testID="grid-skeleton">
      {Array.from({ length: count ?? gridColumns }, (_, i) => (
        <View key={i} style={[styles.cell, { width: basis }]}>
          <Skeleton aspectRatio={2 / 3} />
          <Skeleton width="70%" height={16} style={styles.line} />
          <Skeleton width="45%" height={12} style={styles.line} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.sm, rowGap: space.xxl },
  cell: { paddingHorizontal: space.sm },
  line: { marginTop: space.sm },
});
