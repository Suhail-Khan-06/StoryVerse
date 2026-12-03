import { resolveEndpoints } from '../config';

const web = { protocol: 'http:', hostname: 'localhost', origin: 'http://localhost:8093' };

describe('resolveEndpoints', () => {
  it('uses explicit environment URLs and trims trailing slashes', () => {
    expect(resolveEndpoints({ envApi: 'https://api.example.dev/', isDev: false, platform: 'android' })).toEqual({
      apiBaseUrl: 'https://api.example.dev',
      mediaBaseUrl: 'https://api.example.dev',
      reason: undefined,
    });
  });

  it('derives the dev API from the browser host on web', () => {
    expect(resolveEndpoints({ isDev: true, platform: 'web', location: web }).apiBaseUrl).toBe('http://localhost:8013');
  });

  it('maps a loopback Metro host to 10.0.2.2 on the Android emulator', () => {
    expect(resolveEndpoints({ isDev: true, platform: 'android', metroHostUri: 'localhost:8093' }).apiBaseUrl).toBe('http://10.0.2.2:8013');
  });

  it('uses the LAN Metro host for a physical device', () => {
    expect(resolveEndpoints({ isDev: true, platform: 'android', metroHostUri: '192.168.1.20:8093' }).apiBaseUrl).toBe('http://192.168.1.20:8013');
  });

  it('falls back to the emulator alias on Android with no Metro host', () => {
    expect(resolveEndpoints({ isDev: true, platform: 'android' }).apiBaseUrl).toBe('http://10.0.2.2:8013');
  });

  it('serves media from the site origin when EXPO_PUBLIC_MEDIA_BASE_URL is "/"', () => {
    expect(resolveEndpoints({ envMedia: '/', isDev: true, platform: 'web', location: web }).mediaBaseUrl).toBe('http://localhost:8093');
  });

  it.each(['/', 'same-origin'])('allows same-origin media (%s) in a production web export, even on localhost', (envMedia) => {
    const r = resolveEndpoints({ envMedia, isDev: false, platform: 'web', location: { protocol: 'http:', hostname: 'localhost', origin: 'http://localhost:4175' } });
    expect(r.mediaBaseUrl).toBe('http://localhost:4175');
    expect(r.apiBaseUrl).toBeNull(); // the API still has to be a public HTTPS endpoint
  });

  it.each([
    ['plain http', 'http://api.example.dev'],
    ['localhost', 'https://localhost:8013'],
    ['emulator alias', 'https://10.0.2.2'],
  ])('rejects %s in production builds', (_label, url) => {
    const r = resolveEndpoints({ envApi: url, isDev: false, platform: 'android' });
    expect(r.apiBaseUrl).toBeNull();
    expect(r.reason).toMatch(/not a public HTTPS endpoint/);
  });

  it('explains when no API is configured in production', () => {
    const r = resolveEndpoints({ isDev: false, platform: 'web', location: web });
    expect(r.apiBaseUrl).toBeNull();
    expect(r.reason).toMatch(/EXPO_PUBLIC_API_BASE_URL/);
  });
});
