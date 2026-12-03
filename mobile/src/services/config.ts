import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * API and media base URLs.
 *
 * EXPO_PUBLIC_* values are inlined into the JavaScript bundle at build time and
 * are visible to anyone who downloads the app. They must never hold secrets;
 * here they only hold public URLs.
 *
 * Resolution order:
 *   1. EXPO_PUBLIC_API_BASE_URL / EXPO_PUBLIC_MEDIA_BASE_URL when set.
 *   2. Development only: derive the backend host from where the app is served
 *      (browser hostname, Metro host for a physical device, 10.0.2.2 for the
 *      Android emulator's alias of the development machine).
 *   3. Otherwise null: the app runs on its bundled catalogue and says so.
 *
 * Production builds refuse loopback / emulator-only hosts so a release can
 * never silently point at a developer machine.
 */

const DEV_API_PORT = 8013;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '10.0.2.2', '0.0.0.0']);

export interface EndpointConfig {
  apiBaseUrl: string | null;
  mediaBaseUrl: string | null;
  /** Why the API is unavailable when apiBaseUrl is null. */
  reason?: string;
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function hostOf(url: string): string | null {
  const match = /^[a-z]+:\/\/([^/:]+)/i.exec(url);
  return match ? match[1]!.toLowerCase() : null;
}

export interface ResolveInput {
  envApi?: string;
  envMedia?: string;
  isDev: boolean;
  platform: string;
  /** e.g. "192.168.1.20:8093" from Constants.expoConfig.hostUri */
  metroHostUri?: string | null;
  /** window.location for web */
  location?: { protocol: string; hostname: string; origin: string } | null;
}

export function resolveEndpoints(input: ResolveInput): EndpointConfig {
  const { envApi, envMedia, isDev, platform, metroHostUri, location } = input;
  let api: string | null = envApi?.trim() ? trimSlash(envApi.trim()) : null;
  // "same-origin" (or "/") means "the site that served this app": a web export
  // with the media copied into it. "same-origin" is preferred because some
  // shells (Git Bash on Windows) rewrite a bare "/" into a filesystem path.
  const mediaIsSameOrigin = envMedia?.trim() === '/' || envMedia?.trim().toLowerCase() === 'same-origin';
  let media: string | null = envMedia?.trim() && !mediaIsSameOrigin ? trimSlash(envMedia.trim()) : null;
  let reason: string | undefined;

  if (!api && isDev) {
    if (platform === 'web' && location) {
      api = `${location.protocol}//${location.hostname}:${DEV_API_PORT}`;
    } else if (metroHostUri) {
      const host = metroHostUri.split(':')[0] ?? '';
      const isLoopback = host === 'localhost' || host === '127.0.0.1';
      // On the Android emulator, the development machine is reachable at 10.0.2.2.
      api = `http://${isLoopback && platform === 'android' ? '10.0.2.2' : host}:${DEV_API_PORT}`;
    } else if (platform === 'android') {
      api = `http://10.0.2.2:${DEV_API_PORT}`;
    }
  }

  // Same-origin media cannot point at the wrong host, so it is exempt from
  // the production checks below.
  const sameOriginMedia = mediaIsSameOrigin && platform === 'web' && !!location;
  if (sameOriginMedia) media = location!.origin;
  if (!media) media = api;

  if (!isDev) {
    for (const [label, value] of [['API', api], ['media', media]] as const) {
      const host = value ? hostOf(value) : null;
      if (label === 'media' && sameOriginMedia) continue;
      if (value && (!host || LOCAL_HOSTS.has(host) || !value.startsWith('https://'))) {
        reason = `${label} URL ${value} is not a public HTTPS endpoint; ignored in production`;
        if (label === 'API') api = null;
        else media = null;
      }
    }
  }
  if (!api && !reason) reason = 'No API URL configured (EXPO_PUBLIC_API_BASE_URL)';
  return { apiBaseUrl: api, mediaBaseUrl: media, reason };
}

let cached: EndpointConfig | null = null;

export function getEndpoints(): EndpointConfig {
  if (cached) return cached;
  const location =
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location
      ? { protocol: window.location.protocol, hostname: window.location.hostname, origin: window.location.origin }
      : null;
  cached = resolveEndpoints({
    // Must be written as literal process.env.EXPO_PUBLIC_* for build-time inlining.
    envApi: process.env.EXPO_PUBLIC_API_BASE_URL,
    envMedia: process.env.EXPO_PUBLIC_MEDIA_BASE_URL,
    isDev: __DEV__,
    platform: Platform.OS,
    metroHostUri: Constants.expoConfig?.hostUri ?? null,
    location,
  });
  return cached;
}

/** Resolve a catalogue media path (e.g. "media/x/poster.jpg") to a URL. */
export function resolveMediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const base = getEndpoints().mediaBaseUrl;
  return base ? `${base}/${path.replace(/^\/+/, '')}` : null;
}

/** Test hook. */
export function __resetEndpointCache(): void {
  cached = null;
}
