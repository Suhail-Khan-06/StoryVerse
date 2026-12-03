import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import { catalogueApi } from '@/services/catalogue';
import { bundledCategories, bundledStories, bundledStory } from '@/services/fallback';
import { useLibraryStore } from '@/stores/libraryStore';
import { useProgressStore } from '@/stores/progressStore';
import type { StoryQuery } from '@/types/api';

import ExploreScreen from '@/app/(tabs)/explore';
import LibraryScreen from '@/app/(tabs)/library';
import StoryDetailsScreen from '@/app/story/[id]';

// Network boundary: screens get catalogue data from a mocked API module.
jest.mock('@/services/catalogue', () => ({
  catalogueApi: { stories: jest.fn(), featured: jest.fn(), story: jest.fn(), graph: jest.fn(), categories: jest.fn() },
}));
const api = jest.mocked(catalogueApi);

function wrapperWith(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function renderApp(initialUrl: string) {
  // No retries in tests so error states appear immediately.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return renderRouter(
    { '(tabs)/explore': ExploreScreen, '(tabs)/library': LibraryScreen, 'story/[id]': StoryDetailsScreen },
    { initialUrl, wrapper: wrapperWith(client) },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  useLibraryStore.getState().clear();
  useProgressStore.getState().resetAll();
  api.stories.mockImplementation(async (q: StoryQuery = {}) => ({ data: bundledStories(q), source: 'live' }));
  api.categories.mockResolvedValue({ data: bundledCategories(), source: 'live' });
  api.story.mockImplementation(async (id: string) => ({ data: bundledStory(id)!, source: 'live' }));
});

describe('Explore', () => {
  it('lists every story with a result count', async () => {
    await renderApp('/explore');
    expect(await screen.findByTestId('story-card-the-signal')).toBeOnTheScreen();
    expect(screen.getByTestId('result-count')).toHaveTextContent('3 stories');
  });

  it('debounces search input and shows matching stories', async () => {
    await renderApp('/explore');
    await screen.findByTestId('story-card-the-signal');
    api.stories.mockClear();
    await fireEvent.changeText(screen.getByTestId('search-input'), 'f');
    await fireEvent.changeText(screen.getByTestId('search-input'), 'fe');
    await fireEvent.changeText(screen.getByTestId('search-input'), 'ferry');
    await waitFor(() => expect(screen.getByTestId('result-count')).toHaveTextContent('1 story matching “ferry”'));
    expect(api.stories.mock.calls.map(([q]) => q?.q)).toEqual(['ferry']); // intermediate keystrokes never hit the API
    expect(screen.queryByTestId('story-card-the-signal')).toBeNull();
  });

  it('filters by category chip and clears back to all', async () => {
    await renderApp('/explore');
    await fireEvent.press(await screen.findByTestId('chip-mystery'));
    await waitFor(() => expect(screen.getByTestId('result-count')).toHaveTextContent('1 story in Mystery'));
    expect(screen.getByTestId('story-card-beyond-the-door')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('chip-all'));
    await waitFor(() => expect(screen.getByTestId('result-count')).toHaveTextContent('3 stories'));
  });

  it('shows a no-results state with a way back', async () => {
    await renderApp('/explore?q=zzzz');
    expect(await screen.findByTestId('no-results')).toBeOnTheScreen();
  });

  it('shows an error state with retry when the catalogue cannot load', async () => {
    api.stories.mockRejectedValue(new Error('boom'));
    await renderApp('/explore');
    expect(await screen.findByTestId('error-state')).toBeOnTheScreen();
    api.stories.mockImplementation(async (q: StoryQuery = {}) => ({ data: bundledStories(q), source: 'live' }));
    await fireEvent.press(screen.getByRole('button', { name: /try again|retry/i }));
    expect(await screen.findByTestId('story-card-the-signal')).toBeOnTheScreen();
  });
});

describe('Library', () => {
  it('shows the empty state for a new user', async () => {
    await renderApp('/library');
    expect(await screen.findByTestId('library-empty')).toBeOnTheScreen();
  });

  it('lists watchlist items and removes them', async () => {
    useLibraryStore.getState().add('the-last-ferry', 1);
    await renderApp('/library');
    expect(await screen.findByTestId('library-watchlist')).toHaveTextContent(/The Last Ferry/);
    await fireEvent.press(screen.getByTestId('watchlist-remove-the-last-ferry'));
    expect(await screen.findByTestId('library-empty')).toBeOnTheScreen();
  });
});

describe('Story details', () => {
  it('shows metadata, locked endings and toggles the watchlist', async () => {
    await renderApp('/story/the-signal');
    expect(await screen.findByTestId('story-title')).toHaveTextContent('The Signal');
    expect(screen.getAllByText('Undiscovered ending')).toHaveLength(2);
    await fireEvent.press(screen.getByTestId('story-watchlist'));
    expect(useLibraryStore.getState().watchlist.map((e) => e.storyId)).toEqual(['the-signal']);
    expect(screen.getByTestId('story-watchlist')).toHaveTextContent(/In watchlist/);
  });

  it('reveals discovered endings', async () => {
    useProgressStore.getState().recordEnding('the-signal', 'signal-ending-lost', 1);
    await renderApp('/story/the-signal');
    expect(await screen.findByText('The Lost Transmission')).toBeOnTheScreen();
    expect(screen.getAllByText('Undiscovered ending')).toHaveLength(1);
  });
});
