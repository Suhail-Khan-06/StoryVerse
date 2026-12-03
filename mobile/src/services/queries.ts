import { QueryClient, keepPreviousData, useQuery, type Query } from '@tanstack/react-query';

import type { Sourced, StoryQuery } from '@/types/api';

import { catalogueApi } from './catalogue';
import { NotFoundError } from './http';

/**
 * Server-owned data lives in TanStack Query. Client-owned data (progress,
 * watchlist, preferences) lives in Zustand — the two never mix.
 *
 * Cache policy:
 *  - live catalogue data is fresh for 5 minutes (it changes only on deploys)
 *  - bundled fallback data is considered stale after 20 s, so the next mount or
 *    a manual retry tries the live API again
 *  - one query-level retry for unexpected errors; 404s are never retried
 */
const LIVE_STALE_MS = 5 * 60_000;
const BUNDLED_STALE_MS = 20_000;

function staleTime(query: Query): number {
  const data = query.state.data as Sourced<unknown> | undefined;
  return data?.source === 'bundled' ? BUNDLED_STALE_MS : LIVE_STALE_MS;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime,
        gcTime: 30 * 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => !(error instanceof NotFoundError) && failureCount < 1,
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
      },
    },
  });
}

export const queryKeys = {
  all: ['catalogue'] as const,
  stories: (query: StoryQuery) => ['catalogue', 'stories', query.q?.trim().toLowerCase() ?? '', query.genre ?? ''] as const,
  featured: () => ['catalogue', 'featured'] as const,
  story: (id: string) => ['catalogue', 'story', id] as const,
  graph: (id: string) => ['catalogue', 'graph', id] as const,
  categories: () => ['catalogue', 'categories'] as const,
};

export function useStories(query: StoryQuery = {}) {
  return useQuery({
    queryKey: queryKeys.stories(query),
    queryFn: ({ signal }) => catalogueApi.stories(query, signal),
    // Keep showing previous results while a new search is in flight.
    placeholderData: keepPreviousData,
  });
}

export function useFeaturedStory() {
  return useQuery({ queryKey: queryKeys.featured(), queryFn: ({ signal }) => catalogueApi.featured(signal) });
}

export function useStory(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.story(id ?? ''),
    queryFn: ({ signal }) => catalogueApi.story(id!, signal),
    enabled: !!id,
  });
}

export function useStoryGraph(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.graph(id ?? ''),
    queryFn: ({ signal }) => catalogueApi.graph(id!, signal),
    enabled: !!id,
    // A graph is versioned; while a story is open we never swap it underneath the player.
    refetchOnMount: false,
    refetchOnReconnect: false,
  });
}

export function useCategories() {
  return useQuery({ queryKey: queryKeys.categories(), queryFn: ({ signal }) => catalogueApi.categories(signal) });
}
