import { Link, useRouter } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { focusRing, IconButton } from '@/components/Button';
import { LinkPressable } from '@/components/LinkPressable';
import { EndingDots } from '@/components/EndingDots';
import { Page } from '@/components/Page';
import { PosterImage } from '@/components/PosterImage';
import { Section } from '@/components/Section';
import { Skeleton } from '@/components/Skeleton';
import { ErrorState, StateView } from '@/components/StateView';
import { useHydration } from '@/hooks/useHydration';
import { useResponsive } from '@/hooks/useResponsive';
import { useStories } from '@/services/queries';
import { useLibraryStore } from '@/stores/libraryStore';
import { useProgressStore } from '@/stores/progressStore';
import { colors, radii, space } from '@/theme/tokens';
import type { StorySummary } from '@/types/api';
import { formatRelative } from '@/utils/format';

export default function LibraryScreen() {
  const router = useRouter();
  const hydrated = useHydration();
  const { isWide } = useResponsive();
  const stories = useStories();
  const watchlist = useLibraryStore((s) => s.watchlist);
  const removeFromWatchlist = useLibraryStore((s) => s.remove);
  const progressByStory = useProgressStore((s) => s.progressByStory);
  const discoveredEndings = useProgressStore((s) => s.discoveredEndings);
  const history = useProgressStore((s) => s.history);

  const byId = useMemo(() => new Map((stories.data?.data.items ?? []).map((s) => [s.id, s])), [stories.data]);
  const pick = (id: string) => byId.get(id);

  const inProgress = Object.values(progressByStory)
    .filter((p) => p.phase !== 'completed')
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .flatMap((p) => {
      const s = pick(p.storyId);
      return s ? [{ story: s, progress: p }] : [];
    });
  const saved = watchlist.flatMap((w) => {
    const s = pick(w.storyId);
    return s ? [{ story: s, addedAt: w.addedAt }] : [];
  });
  const completed = Object.keys(discoveredEndings)
    .flatMap((id) => {
      const s = pick(id);
      return s && (discoveredEndings[id]?.length ?? 0) > 0 ? [s] : [];
    });
  const recent = Object.values(history)
    .sort((a, b) => b.lastWatchedAt - a.lastWatchedAt)
    .flatMap((h) => {
      const s = pick(h.storyId);
      return s ? [{ story: s, entry: h }] : [];
    });

  if (!hydrated || stories.isPending) {
    return (
      <Page title="Library" testID="library-screen">
        <View style={styles.list}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={96} radius={radii.md} />
          ))}
        </View>
      </Page>
    );
  }
  if (stories.isError) {
    return (
      <Page title="Library" testID="library-screen">
        <ErrorState onRetry={() => void stories.refetch()} />
      </Page>
    );
  }

  const nothing = inProgress.length + saved.length + completed.length + recent.length === 0;
  if (nothing) {
    return (
      <Page title="Library" testID="library-screen">
        <StateView
          icon="bookmark"
          title="Your library is empty"
          message="Stories you save, start or finish will appear here, along with the endings you have discovered."
          actionLabel="Discover stories"
          onAction={() => router.navigate('/')}
          testID="library-empty"
        />
      </Page>
    );
  }

  return (
    <Page title="Library" subtitle="Saved on this device" testID="library-screen" contentStyle={styles.content}>
      <View style={[styles.columns, isWide && styles.columnsWide]}>
        <View style={[styles.column, isWide && styles.columnWide]}>
          <Section title="Continue watching" testID="library-continue">
            {inProgress.length === 0 ? (
              <EmptyLine text="Nothing in progress." />
            ) : (
              <View style={styles.list}>
                {inProgress.map(({ story, progress }) => (
                  <LibraryRow
                    key={story.id}
                    story={story}
                    subtitle={progress.phase === 'choosing' ? 'A decision is waiting' : `Scene ${progress.visitedSceneIds.length} · ${formatRelative(progress.updatedAt)}`}
                    action={
                      <IconButton
                        icon="play"
                        tone="accent"
                        accessibilityLabel={`Resume ${story.title}`}
                        onPress={() => router.push({ pathname: '/watch/[id]', params: { id: story.id } })}
                      />
                    }
                  />
                ))}
              </View>
            )}
          </Section>

          <Section title="Watchlist" testID="library-watchlist">
            {saved.length === 0 ? (
              <EmptyLine text="Save a story from its details page to watch it later." testID="watchlist-empty" />
            ) : (
              <View style={styles.list}>
                {saved.map(({ story, addedAt }) => (
                  <LibraryRow
                    key={story.id}
                    story={story}
                    subtitle={`Added ${formatRelative(addedAt).toLowerCase()}`}
                    action={
                      <IconButton
                        icon="x"
                        accessibilityLabel={`Remove ${story.title} from watchlist`}
                        onPress={() => removeFromWatchlist(story.id)}
                        testID={`watchlist-remove-${story.id}`}
                      />
                    }
                  />
                ))}
              </View>
            )}
          </Section>
        </View>

        <View style={[styles.column, isWide && styles.columnWide]}>
          <Section title="Completed" caption="Endings you have reached" testID="library-completed">
            {completed.length === 0 ? (
              <EmptyLine text="Finish a story to start collecting endings." />
            ) : (
              <View style={styles.list}>
                {completed.map((story) => {
                  const found = discoveredEndings[story.id] ?? [];
                  return (
                    <LibraryRow
                      key={story.id}
                      story={story}
                      subtitle={story.endings.filter((e) => found.includes(e.id)).map((e) => e.title).join(' · ')}
                      footer={<EndingDots endings={story.endings} discovered={found} />}
                    />
                  );
                })}
              </View>
            )}
          </Section>

          <Section title="History" testID="library-history">
            {recent.length === 0 ? (
              <EmptyLine text="No viewing history." />
            ) : (
              <View style={styles.list}>
                {recent.map(({ story, entry }) => (
                  <LibraryRow
                    key={story.id}
                    story={story}
                    subtitle={`${formatRelative(entry.lastWatchedAt)}${entry.timesCompleted > 0 ? ` · finished ${entry.timesCompleted}×` : ''}`}
                  />
                ))}
              </View>
            )}
          </Section>
        </View>
      </View>
    </Page>
  );
}

function EmptyLine({ text, testID }: { text: string; testID?: string }) {
  return (
    <View style={styles.emptyLine} testID={testID}>
      <AppText tone="muted">{text}</AppText>
    </View>
  );
}

function LibraryRow({ story, subtitle, action, footer }: { story: StorySummary; subtitle?: string; action?: ReactNode; footer?: ReactNode }) {
  return (
    <View style={styles.row} testID={`library-row-${story.id}`}>
      <Link href={{ pathname: '/story/[id]', params: { id: story.id } }} asChild>
        <LinkPressable
          accessibilityRole="link"
          accessibilityLabel={`${story.title}${subtitle ? `, ${subtitle}` : ''}`}
          interactionStyle={(st) => [styles.rowMain, (st.hovered || st.pressed) && styles.rowActive, focusRing(st)]}
        >
          <View style={styles.thumb}>
            <PosterImage path={story.posterUrl} alt={null} aspectRatio={2 / 3} />
          </View>
          <View style={styles.rowText}>
            <AppText variant="heading" numberOfLines={1}>
              {story.title}
            </AppText>
            {subtitle ? (
              <AppText variant="small" tone="muted" numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
            {footer}
          </View>
        </LinkPressable>
      </Link>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.x3 },
  columns: { gap: space.x4 },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { gap: space.x4 },
  // Only side by side: flex:1 in a vertical stack sets flexBasis 0 and lets a
  // column shrink below its content, so the sections overlapped on phones.
  columnWide: { flex: 1 },
  list: { gap: space.sm },
  emptyLine: { paddingVertical: space.lg, paddingHorizontal: space.lg, borderRadius: radii.md, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radii.md, paddingRight: space.sm },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.sm, borderRadius: radii.md },
  rowActive: { backgroundColor: colors.surfaceRaised },
  thumb: { width: 52 },
  rowText: { flex: 1, gap: 4 },
});
