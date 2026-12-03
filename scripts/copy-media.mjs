#!/usr/bin/env node
/**
 * Copy content/media (videos, posters, manifest) into the web export so the
 * static site serves its own media (EXPO_PUBLIC_MEDIA_BASE_URL=/).
 * Skips the generator cache. Fails if any file would exceed Cloudflare Pages'
 * 25 MiB per-file limit.
 *
 *   node scripts/copy-media.mjs [distDir]   (default: mobile/dist)
 */
import { cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'content', 'media');
const dist = resolve(process.argv[2] ?? join(root, 'mobile', 'dist'));
const LIMIT = 25 * 1024 * 1024;

if (!existsSync(join(dist, 'index.html'))) {
  console.error(`No web export at ${dist} (run "npm run export:web" first).`);
  process.exit(1);
}

let count = 0;
let bytes = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue; // .cache and other generator state
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      walk(path);
      continue;
    }
    if (stat.size > LIMIT) throw new Error(`${relative(root, path)} is ${stat.size} bytes (> 25 MiB)`);
    cpSync(path, join(dist, 'media', relative(src, path)));
    count += 1;
    bytes += stat.size;
  }
};
walk(src);
console.log(`copied ${count} media files (${(bytes / 1048576).toFixed(1)} MiB) into ${relative(root, dist)}/media`);
