import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { focusRing, type InteractionState } from '@/components/Button';
import { ConnectivityBanner } from '@/components/ConnectivityBanner';
import { ErrorState, StateView } from '@/components/StateView';
import { StoryCard } from '@/components/StoryCard';
import { StoryGridSkeleton } from '@/components/StoryGrid';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useResponsive } from '@/hooks/useResponsive';
import { useCategories, useStories } from '@/services/queries';
import { colors, fonts, layout, radii, space } from '@/theme/tokens';

const SEARCH_DEBOUNCE_MS = 300;

export default function ExploreScreen() {
  const params = useLocalSearchParams<{ q?: string; genre?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gutter, gridColumns } = useResponsive();
  const [text, setText] = useState(params.q ?? '');
  const q = useDebouncedValue(text.trim(), SEARCH_DEBOUNCE_MS);

  // The genre filter lives in the URL (deep links and genre tiles set it), so
  // chips update the params instead of keeping a second copy in state.
  const genre = params.genre || undefined;
  const setGenre = useCallback((next: string | undefined) => router.setParams({ genre: next }), [router]);

  // Mirror the debounced search into the URL (shareable on web) without new
  // history entries; skipped when it already matches, e.g. on first mount.
  const urlQ = params.q ?? '';
  useEffect(() => {
    if (q !== urlQ) router.setParams({ q: q || undefined });
  }, [q, urlQ, router]);

  const categories = useCategories();
  const results = useStories({ q, genre });
  const items = results.data?.data.items ?? [];
  const searching = results.isFetching || text.trim() !== q;
  const genreName = categories.data?.data.find((c) => c.id === genre)?.name;

  const header = (
    <View style={styles.header}>
      <AppText variant="display" accessibilityRole="header">
        Explore
      </AppText>
      <View style={styles.searchBox}>
        <Feather name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Search titles and synopses"
          placeholderTextColor={colors.textFaint}
          style={styles.input}
          accessibilityLabel="Search stories"
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          testID="search-input"
        />
        {searching && text.trim() ? <ActivityIndicator size="small" color={colors.textMuted} accessibilityLabel="Searching" /> : null}
        {text ? (
          <Pressable
            onPress={() => setText('')}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={8}
            testID="search-clear"
            style={(s) => [styles.clear, focusRing(s as InteractionState)]}
          >
            <Feather name="x" size={18} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist">
        <Chip label="All" selected={!genre} onPress={() => setGenre(undefined)} testID="chip-all" />
        {categories.data?.data.map((c) => (
          <Chip key={c.id} label={c.name} selected={genre === c.id} onPress={() => setGenre(genre === c.id ? undefined : c.id)} testID={`chip-${c.id}`} />
        ))}
      </ScrollView>
      <ConnectivityBanner />
      {results.data ? (
        <AppText variant="small" tone="muted" accessibilityLiveRegion="polite" testID="result-count">
          {items.length === 1 ? '1 story' : `${items.length} stories`}
          {genreName ? ` in ${genreName}` : ''}
          {q ? ` matching “${q}”` : ''}
        </AppText>
      ) : null}
    </View>
  );

  const empty = results.isPending ? (
    <StoryGridSkeleton count={gridColumns} />
  ) : results.isError ? (
    <ErrorState onRetry={() => void results.refetch()} />
  ) : (
    <StateView
      icon="search"
      title="No stories found"
      message={
        q
          ? `Nothing matches “${q}”${genreName ? ` in ${genreName}` : ''}. Try a different word or clear the filters.`
          : 'No stories in this category yet.'
      }
      actionLabel="Clear search and filters"
      onAction={() => {
        setText('');
        setGenre(undefined);
      }}
      testID="no-results"
    />
  );

  return (
    <View style={styles.root} testID="explore-screen">
      <FlatList
        key={`cols-${gridColumns}`}
        data={items}
        numColumns={gridColumns}
        keyExtractor={(s) => s.id}
        renderItem={({ item }) => (
          <View style={[styles.cell, { width: `${100 / gridColumns}%` }]}>
            <StoryCard story={item} />
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.list,
          { paddingHorizontal: gutter - space.sm, paddingTop: space.lg + insets.top, paddingBottom: space.x5 + insets.bottom },
        ]}
        columnWrapperStyle={gridColumns > 1 ? styles.row : undefined}
        style={results.isPlaceholderData ? styles.dimmed : undefined}
        testID="explore-results"
      />
    </View>
  );
}

function Chip({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      testID={testID}
      style={(s) => {
        const st = s as InteractionState;
        return [styles.chip, selected && styles.chipOn, !selected && (st.hovered || st.pressed) && styles.chipHover, focusRing(st)];
      }}
    >
      <AppText variant="bodyStrong" style={{ color: selected ? colors.onAccent : colors.text }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  list: { width: '100%', maxWidth: layout.maxContentWidth + space.lg, alignSelf: 'center', flexGrow: 1 },
  header: { gap: space.lg, paddingHorizontal: space.sm, marginBottom: space.xl },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: space.lg,
    minHeight: 52,
    maxWidth: 640,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.body, fontSize: 16, paddingVertical: space.md, outlineStyle: 'none' } as never,
  clear: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  chips: { gap: space.sm, paddingRight: space.lg },
  chip: { minHeight: 40, paddingHorizontal: space.lg, borderRadius: radii.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.accent },
  chipHover: { backgroundColor: colors.surfaceRaised },
  row: { rowGap: space.xxl },
  cell: { paddingHorizontal: space.sm, marginBottom: space.xxl },
  dimmed: { opacity: 0.6 },
});
