// Run with: node --test cloudflare/worker.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseRange, serveMedia } from './worker.mjs';

test('parseRange handles open, closed, suffix and invalid ranges', () => {
  assert.deepEqual(parseRange('bytes=0-', 100), { start: 0, end: 99 });
  assert.deepEqual(parseRange('bytes=10-19', 100), { start: 10, end: 19 });
  assert.deepEqual(parseRange('bytes=90-500', 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange('bytes=-10', 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange('bytes=-500', 100), { start: 0, end: 99 });
  assert.equal(parseRange('bytes=100-', 100), 'unsatisfiable');
  assert.equal(parseRange('bytes=-0', 100), 'unsatisfiable');
  assert.equal(parseRange(null, 100), null);
  assert.equal(parseRange('bytes=0-1,5-6', 100), null);
  assert.equal(parseRange('bytes=20-10', 100), null);
  assert.equal(parseRange('items=0-1', 100), null);
});

const file = new Uint8Array(Array.from({ length: 100 }, (_, i) => i));
const assets = {
  fetch: async (req) =>
    new URL(req.url).pathname === '/media/a.mp4'
      ? new Response(file, { status: 200, headers: { 'Content-Type': 'video/mp4' } })
      : new Response('not found', { status: 404 }),
};
const get = (headers = {}, method = 'GET', path = '/media/a.mp4') => new Request(`https://x.test${path}`, { method, headers });

test('serveMedia returns 206 with the requested bytes', async () => {
  const res = await serveMedia(get({ Range: 'bytes=10-14' }), assets);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('Content-Range'), 'bytes 10-14/100');
  assert.equal(res.headers.get('Content-Length'), '5');
  assert.equal(res.headers.get('Content-Type'), 'video/mp4');
  assert.equal(res.headers.get('Accept-Ranges'), 'bytes');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [10, 11, 12, 13, 14]);
});

test('serveMedia returns 200 with Accept-Ranges and cache headers without a Range', async () => {
  const res = await serveMedia(get(), assets);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Accept-Ranges'), 'bytes');
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=86400');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal((await res.arrayBuffer()).byteLength, 100);
});

test('serveMedia returns 416 past the end and passes 404s through', async () => {
  const res = await serveMedia(get({ Range: 'bytes=500-' }), assets);
  assert.equal(res.status, 416);
  assert.equal(res.headers.get('Content-Range'), 'bytes */100');
  const missing = await serveMedia(get({}, 'GET', '/media/missing.mp4'), assets);
  assert.equal(missing.status, 404);
});

test('HEAD with a Range reports the partial length without a body', async () => {
  const res = await serveMedia(get({ Range: 'bytes=0-9' }, 'HEAD'), assets);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('Content-Length'), '10');
  assert.equal(res.body, null);
});
