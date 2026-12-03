import { Feather } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { focusRing, IconButton, type InteractionState } from '@/components/Button';
import { ConnectivityBanner } from '@/components/ConnectivityBanner';
import { Page } from '@/components/Page';
import { Section } from '@/components/Section';
import { ErrorState } from '@/components/StateView';
import { StoryCard } from '@/components/StoryCard';
import { StoryGrid, StoryGridSkeleton } from '@/components/StoryGrid';
import { FeaturedHero, FeaturedHeroSkeleton } from '@/features/discover/FeaturedHero';
import { useHydration } from '@/hooks/useHydration';
import { useResponsive } from '@/hooks/useResponsive';
import { useCategories, useFeaturedStory, useStories } from '@/services/queries';
import { useProgressStore } from '@/stores/progressStore';
import { colors, radii, space } from '@/theme/tokens';

export default function DiscoverScreen() {
  const router = useRouter();
  const { isWide } = useResponsive();
  const featured = useFeaturedStory();
  const stories = useStories();
  const categories = useCategories();
  const hydrated = useHydration();
  const progressByStory = useProgressStore((s) => s.progressByStory);

  const all = stories.data?.data.items;
  const continueWatching = useMemo(() => {
    if (!all || !hydrated) return [];
    return Object.values(progressByStory)
      .filter((p) => p.phase !== 'completed')
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((p) => all.find((s) => s.id === p.storyId))
      .filter((s): s is NonNullable<typeof s> => !!s);
  }, [all, progressByStory, hydrated]);

  const refetchAll = () => {
    void featured.refetch();
    void stories.refetch();
    void categories.refetch();
  };

  return (
    <Page
      testID="discover-screen"
      refreshing={stories.isRefetching}
      onRefresh={refetchAll}
      contentStyle={styles.content}
    >
      <View style={styles.brandRow}>
        <View style={styles.brand}>
          <AppText variant="title" accessibilityRole="header">
            StoryVerse
          </AppText>
          <AppText variant="small" tone="muted">
            Every choice changes the story.
          </AppText>
        </View>
        <IconButton icon="settings" accessibilityLabel="Settings" onPress={() => router.push('/settings')} testID="open-settings" />
      </View>

      <ConnectivityBanner />

      {featured.isPending ? (
        <FeaturedHeroSkeleton />
      ) : featured.data ? (
        <FeaturedHero story={featured.data.data} />
      ) : null}

      {continueWatching.length > 0 ? (
        <Section title="Continue watching" caption="Pick up where you left off" testID="continue-watching">
          <FlatList
            horizontal
            data={continueWatching}
            keyExtractor={(s) => s.id}
            renderItem={({ item }) => <StoryCard story={item} width={isWide ? 180 : 140} />}
            ItemSeparatorComponent={() => <View style={{ width: space.lg }} />}
            showsHorizontalScrollIndicator={false}
          />
        </Section>
      ) : null}

      <Section title="All stories" caption="Short interactive films. Each one branches into multiple endings." testID="all-stories">
        {stories.isPending ? (
          <StoryGridSkeleton />
        ) : stories.isError ? (
          <ErrorState onRetry={() => void stories.refetch()} />
        ) : all && all.length > 0 ? (
          <StoryGrid stories={all} testID="all-stories-grid" />
        ) : null}
      </Section>

      {categories.data && categories.data.data.length > 0 ? (
        <Section title="Browse by genre">
          <View style={[styles.genres, isWide && styles.genresWide]}>
            {categories.data.data.map((c) => (
              <Link key={c.id} href={{ pathname: '/explore', params: { genre: c.id } }} asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`${c.name}: ${c.storyCount} ${c.storyCount === 1 ? 'story' : 'stories'}`}
                  testID={`genre-${c.id}`}
                  style={(s) => {
                    const st = s as InteractionState;
                    return [styles.genre, isWide && styles.genreWide, (st.hovered || st.pressed) && styles.genreActive, focusRing(st)];
                  }}
                >
                  <View style={styles.genreText}>
                    <AppText variant="heading">{c.name}</AppText>
                    <AppText variant="small" tone="muted" numberOfLines={2}>
                      {c.description}
                    </AppText>
                  </View>
                  <Feather name="arrow-right" size={18} color={colors.textMuted} />
                </Pressable>
              </Link>
            ))}
          </View>
        </Section>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.x4 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { gap: 2 },
  genres: { gap: space.sm },
  genresWide: { flexDirection: 'row' },
  genre: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    minHeight: 72,
  },
  genreWide: { flex: 1 },
  genreActive: { backgroundColor: colors.surfaceRaised },
  genreText: { flex: 1, gap: 2 },
});
