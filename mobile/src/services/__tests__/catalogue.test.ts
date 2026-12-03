import { useConnectivityStore } from '@/stores/connectivityStore';

import { catalogueApi } from '../catalogue';
import { __resetEndpointCache } from '../config';
import { bundledStories } from '../fallback';
import { NotFoundError, fetchJson, ApiError } from '../http';

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('catalogue with fallback', () => {
  const realFetch = globalThis.fetch;
  const fetchMock = jest.fn();

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.test';
    __resetEndpointCache();
    fetchMock.mockReset();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    useConnectivityStore.setState({ status: 'unknown', lastError: undefined });
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    __resetEndpointCache();
  });

  it('returns live data tagged as live', async () => {
    fetchMock.mockImplementation(() => json(200, { items: [], total: 0 }));
    await expect(catalogueApi.stories({ q: 'door' })).resolves.toEqual({ data: { items: [], total: 0 }, source: 'live' });
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.test/api/v1/stories?q=door&limit=50');
    expect(useConnectivityStore.getState().status).toBe('live');
  });

  it('retries once, then serves the bundled catalogue tagged as bundled', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('Network request failed')));
    const result = await catalogueApi.stories({ genre: 'thriller' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.source).toBe('bundled');
    expect(result.data.items.map((s) => s.id)).toEqual(['the-last-ferry']);
    expect(useConnectivityStore.getState().status).toBe('offline');
  });

  it('retries a 5xx and uses the live answer if the retry succeeds', async () => {
    fetchMock.mockImplementationOnce(() => json(503, {})).mockImplementationOnce(() => json(200, [{ id: 'sci-fi' }]));
    await expect(catalogueApi.categories()).resolves.toEqual({ data: [{ id: 'sci-fi' }], source: 'live' });
  });

  it('never masks a live 404 with bundled data', async () => {
    fetchMock.mockImplementation(() => json(404, { detail: 'Story not found' }));
    await expect(catalogueApi.story('the-signal')).rejects.toBeInstanceOf(NotFoundError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not fall back on a 4xx client error', async () => {
    fetchMock.mockImplementation(() => json(422, {}));
    await expect(catalogueApi.stories()).rejects.toMatchObject({ kind: 'http', status: 422 });
  });

  it('serves the bundle and reports "unconfigured" when no API URL exists', async () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    __resetEndpointCache();
    // In Jest __DEV__ is true but there is no Metro host or browser location.
    const result = await catalogueApi.featured();
    expect(result).toMatchObject({ source: 'bundled', data: { id: 'the-signal' } });
  });

  it('reports a story missing from the bundle as not found while offline', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('offline')));
    await expect(catalogueApi.graph('not-a-story')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('fetchJson', () => {
  it('times out with a typed, transient error', async () => {
    jest.useFakeTimers();
    const never = jest.fn((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    const pending = fetchJson('https://api.test/x', { timeoutMs: 50, fetchImpl: never as unknown as typeof fetch });
    jest.advanceTimersByTime(60);
    await expect(pending).rejects.toMatchObject({ kind: 'timeout', isTransient: true });
    jest.useRealTimers();
  });

  it('distinguishes caller cancellation from a timeout', async () => {
    const controller = new AbortController();
    const fetchImpl = jest.fn((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    const pending = fetchJson('https://api.test/x', { signal: controller.signal, fetchImpl: fetchImpl as unknown as typeof fetch });
    controller.abort();
    const error = await pending.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'aborted', isTransient: false });
  });
});

describe('bundled search', () => {
  it('matches title, tagline and synopsis case-insensitively, and filters by genre', () => {
    expect(bundledStories({ q: 'FERRY' }).items.map((s) => s.id)).toEqual(['the-last-ferry']);
    expect(bundledStories({ q: 'hallway' }).items.map((s) => s.id)).toEqual(['beyond-the-door']);
    expect(bundledStories({ genre: 'mystery' }).total).toBe(1);
    expect(bundledStories({ q: 'zzz' }).items).toEqual([]);
  });
});
