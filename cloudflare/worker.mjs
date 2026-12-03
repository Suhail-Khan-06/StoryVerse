// Cloudflare Worker for the StoryVerse web export.
//
// Static assets are served by Cloudflare directly; this script runs only for
// /media/* (see `run_worker_first` in wrangler.jsonc). Cloudflare's asset
// server answers every request with the whole file (200), ignoring `Range`.
// Browsers then report the video as not seekable (seeking fails) and Safari
// refuses to play it at all. This adds byte-range support (206/416).
//
// `_headers` rules are not applied to responses a Worker returns, so the
// media headers are set here as well.

const MEDIA_HEADERS = {
  'Accept-Ranges': 'bytes',
  'Cache-Control': 'public, max-age=86400',
  'Access-Control-Allow-Origin': '*',
  'X-Content-Type-Options': 'nosniff',
};

/**
 * Parse a single-range `Range` header against a resource of `size` bytes.
 * Returns { start, end } (inclusive), 'unsatisfiable', or null when the
 * header should be ignored (absent, malformed or multi-range: serve 200).
 */
export function parseRange(header, size) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  const [, a, b] = m;
  if (a === '' && b === '') return null;
  let start;
  let end;
  if (a === '') {
    // Suffix range: the last N bytes.
    const n = Number(b);
    if (n === 0) return 'unsatisfiable';
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(a);
    end = b === '' ? size - 1 : Math.min(Number(b), size - 1);
    if (b !== '' && Number(b) < start) return null;
  }
  if (start >= size) return 'unsatisfiable';
  return { start, end };
}

function withHeaders(source, extra) {
  const headers = new Headers(source.headers);
  for (const [k, v] of Object.entries(MEDIA_HEADERS)) headers.set(k, v);
  for (const [k, v] of Object.entries(extra ?? {})) headers.set(k, v);
  return headers;
}

export async function serveMedia(request, assets) {
  const asset = await assets.fetch(request);
  const method = request.method;
  if (asset.status !== 200 || (method !== 'GET' && method !== 'HEAD')) return asset;

  const body = await asset.arrayBuffer();
  const size = body.byteLength;
  const range = parseRange(request.headers.get('Range'), size);

  if (range === 'unsatisfiable') {
    return new Response(null, { status: 416, headers: withHeaders(asset, { 'Content-Range': `bytes */${size}`, 'Content-Length': '0' }) });
  }
  if (range === null) {
    return new Response(method === 'HEAD' ? null : body, { status: 200, headers: withHeaders(asset, { 'Content-Length': String(size) }) });
  }
  const { start, end } = range;
  const headers = withHeaders(asset, {
    'Content-Range': `bytes ${start}-${end}/${size}`,
    'Content-Length': String(end - start + 1),
  });
  return new Response(method === 'HEAD' ? null : body.slice(start, end + 1), { status: 206, headers });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/media/')) return serveMedia(request, env.ASSETS);
    return env.ASSETS.fetch(request);
  },
};
