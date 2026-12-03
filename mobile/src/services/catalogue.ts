import type { StoryGraph } from '@/domain/story-engine';
import { useConnectivityStore } from '@/stores/connectivityStore';
import type { Category, Sourced, StoryDetail, StoryList, StoryQuery } from '@/types/api';

import { getEndpoints } from './config';
import { bundledCategories, bundledFeatured, bundledGraph, bundledStories, bundledStory } from './fallback';
import { ApiError, NotFoundError, delay, fetchJson } from './http';

/**
 * Catalogue access with graceful degradation:
 *   live API (bounded timeout, one retry with backoff for transient failures)
 *     -> on transient failure: bundled catalogue, tagged source: 'bundled'
 *     -> on 404: NotFoundError (the live API is authoritative; never masked)
 */

const RETRY_DELAY_MS = 400;

async function getLive<T>(path: string, signal?: AbortSignal): Promise<T> {
  const { apiBaseUrl } = getEndpoints();
  if (!apiBaseUrl) throw new ApiError('unconfigured', 'API URL not configured');
  const url = `${apiBaseUrl}/api/v1${path}`;
  try {
    return await fetchJson<T>(url, { signal });
  } catch (e) {
    if (e instanceof ApiError && e.isTransient && !signal?.aborted) {
      await delay(RETRY_DELAY_MS);
      return fetchJson<T>(url, { signal });
    }
    throw e;
  }
}

async function withFallback<T>(path: string, fallback: () => T | undefined, signal?: AbortSignal): Promise<Sourced<T>> {
  const connectivity = useConnectivityStore.getState();
  try {
    const data = await getLive<T>(path, signal);
    connectivity.reportLive();
    return { data, source: 'live' };
  } catch (e) {
    if (e instanceof NotFoundError) {
      connectivity.reportLive();
      throw e;
    }
    if (e instanceof ApiError && e.kind === 'aborted') throw e;
    if (e instanceof ApiError && (e.isTransient || e.kind === 'unconfigured' || e.kind === 'parse')) {
      connectivity.reportFallback(e.kind === 'unconfigured' ? 'unconfigured' : 'offline', e.message);
      const data = fallback();
      if (data === undefined) throw new NotFoundError(`Not available offline: ${path}`);
      return { data, source: 'bundled' };
    }
    throw e;
  }
}

function toQueryString(query: StoryQuery): string {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.genre) params.set('genre', query.genre);
  params.set('limit', '50');
  const s = params.toString();
  return s ? `?${s}` : '';
}

export const catalogueApi = {
  stories: (query: StoryQuery = {}, signal?: AbortSignal) =>
    withFallback<StoryList>(`/stories${toQueryString(query)}`, () => bundledStories(query), signal),
  featured: (signal?: AbortSignal) => withFallback<StoryDetail>('/stories/featured', bundledFeatured, signal),
  story: (id: string, signal?: AbortSignal) =>
    withFallback<StoryDetail>(`/stories/${encodeURIComponent(id)}`, () => bundledStory(id), signal),
  graph: (id: string, signal?: AbortSignal) =>
    withFallback<StoryGraph>(`/stories/${encodeURIComponent(id)}/graph`, () => bundledGraph(id), signal),
  categories: (signal?: AbortSignal) => withFallback<Category[]>('/categories', bundledCategories, signal),
};
