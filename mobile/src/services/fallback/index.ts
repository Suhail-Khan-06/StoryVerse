import type { StoryGraph } from '@/domain/story-engine';
import type { Category, StoryDetail, StoryList, StoryQuery, StorySummary } from '@/types/api';

import bundled from './catalogue.generated.json';

/**
 * Read-only catalogue bundled into the app, generated from content/stories.json
 * by scripts/build_fallback.py using the backend's own code. It is only used
 * when the live API is unreachable, and every value served from it is tagged
 * `source: 'bundled'` so the UI can say so.
 */
interface BundledCatalogue {
  contentHash: string;
  categories: Category[];
  stories: StoryDetail[];
  graphs: Record<string, StoryGraph>;
}

const catalogue = bundled as unknown as BundledCatalogue;

function toSummary({ startSceneId: _omit, ...summary }: StoryDetail): StorySummary {
  return summary;
}

/** Mirrors the API's search semantics: case-insensitive substring of title, tagline or synopsis. */
export function bundledStories(query: StoryQuery = {}): StoryList {
  const q = query.q?.trim().toLowerCase();
  const items = catalogue.stories
    .filter((s) => !query.genre || s.genre === query.genre)
    .filter((s) => !q || [s.title, s.tagline, s.synopsis].some((field) => field.toLowerCase().includes(q)))
    .map(toSummary);
  return { items, total: items.length, limit: 50, offset: 0 };
}

export function bundledFeatured(): StoryDetail | undefined {
  return catalogue.stories.find((s) => s.featured);
}

export function bundledStory(id: string): StoryDetail | undefined {
  return catalogue.stories.find((s) => s.id === id);
}

export function bundledGraph(id: string): StoryGraph | undefined {
  return catalogue.graphs[id];
}

export function bundledCategories(): Category[] {
  return catalogue.categories;
}

export const bundledContentHash = catalogue.contentHash;
