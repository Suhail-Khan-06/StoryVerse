import type { StoryGraph } from '@/domain/story-engine';
import catalogue from '@/services/fallback/catalogue.generated.json';
import type { StoryDetail } from '@/types/api';

const data = catalogue as unknown as { graphs: Record<string, StoryGraph>; stories: StoryDetail[] };

export const signalGraph = data.graphs['the-signal']!;
export const signalStory = data.stories.find((s) => s.id === 'the-signal')!;
export const allStories = data.stories;
