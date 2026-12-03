export type ApiErrorKind = 'timeout' | 'network' | 'http' | 'parse' | 'aborted' | 'unconfigured';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }

  /** Worth retrying / falling back: connectivity problems and server errors, not 4xx. */
  get isTransient(): boolean {
    return this.kind === 'timeout' || this.kind === 'network' || (this.kind === 'http' && (this.status ?? 0) >= 500);
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export interface FetchJsonOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

/**
 * GET JSON with a bounded timeout. The caller's AbortSignal (TanStack Query
 * passes one when a query is cancelled) is honoured as well.
 */
export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const { timeoutMs = 6000, signal, fetchImpl = fetch } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    let response: Response;
    try {
      response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    } catch (e) {
      if (timedOut) throw new ApiError('timeout', `Request timed out after ${timeoutMs} ms`);
      if (signal?.aborted) throw new ApiError('aborted', 'Request cancelled');
      throw new ApiError('network', e instanceof Error ? e.message : 'Network request failed');
    }
    if (response.status === 404) throw new NotFoundError(`Not found: ${url}`);
    if (!response.ok) throw new ApiError('http', `HTTP ${response.status}`, response.status);
    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError('parse', 'Response was not valid JSON');
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
