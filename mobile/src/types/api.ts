/** Response shapes of the StoryVerse REST API (backend/app/schemas.py). */
import type { StoryGraph } from '@/domain/story-engine';

export interface EndingRef {
  id: string;
  title: string;
}

export interface DurationRange {
  minSeconds: number;
  maxSeconds: number;
}

export interface StorySummary {
  id: string;
  title: string;
  tagline: string;
  synopsis: string;
  genre: string;
  genreName: string;
  posterUrl: string;
  backdropUrl: string;
  featured: boolean;
  version: number;
  sceneCount: number;
  endingCount: number;
  endings: EndingRef[];
  duration: DurationRange;
}

export interface StoryDetail extends StorySummary {
  startSceneId: string;
}

export interface StoryList {
  items: StorySummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  storyCount: number;
}

export interface Health {
  status: string;
  environment: string;
  stories: number;
  contentHash: string;
}

export type ApiStoryGraph = StoryGraph;

export interface StoryQuery {
  q?: string;
  genre?: string;
}

/** Where a piece of catalogue data came from. Never presented as live when bundled. */
export type DataSource = 'live' | 'bundled';

export interface Sourced<T> {
  data: T;
  source: DataSource;
}
