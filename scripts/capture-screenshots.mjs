// Capture real screenshots of the running web app with Playwright.
//
//   node scripts/capture-screenshots.mjs [baseUrl] [outDir] [--only=name]
//
// Uses the locally installed Chrome (channel "chrome") so no browser download
// is needed; set PW_CHANNEL= (empty) to use Playwright's bundled Chromium.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'mobile', 'package.json'));
const { chromium } = require('@playwright/test');

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const only = process.argv.find((a) => a.startsWith('--only='))?.split('=')[1];
const base = args[0] ?? 'http://localhost:8093';
const out = path.resolve(args[1] ?? path.join(root, 'docs', 'screenshots'));
mkdirSync(out, { recursive: true });

const viewports = {
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1 },
};

const shots = [
  { name: 'discover', path: '/', wait: '[data-testid="featured-hero"]' },
  { name: 'explore', path: '/explore', wait: '[data-testid="story-card-the-signal"]' },
  { name: 'explore-search', path: '/explore?q=door', wait: '[data-testid="story-card-beyond-the-door"]' },
  { name: 'details', path: '/story/the-signal', wait: '[data-testid="story-title"]' },
  { name: 'library', path: '/library', wait: '[data-testid="library-screen"]' },
  { name: 'settings', path: '/settings', wait: '[data-testid="settings-screen"]' },
  { name: 'player', path: '/watch/the-signal', wait: '[data-testid="scene-player"]', settle: 4500 },
];

// After the static screens, play The Signal for real (seeking near the end of
// each scene so the browser fires `ended`) to capture the choice overlay, the
// ending panel, and a Library/Details that show actual progress.
async function waitForScene(page, file) {
  await page.waitForFunction(
    (name) => {
      const v = document.querySelector('video');
      return !!v && v.currentSrc.endsWith(name) && v.readyState >= 3 && !v.paused && v.currentTime > 0.25;
    },
    file,
    { timeout: 30000 },
  );
}
async function skipToEnd(page) {
  await page.evaluate(() => {
    const v = document.querySelector('video');
    v.currentTime = Math.max(0, v.duration - 0.35);
    void v.play();
  });
}
const journey = [
  { name: 'player-choice', run: async (page) => {
    await page.goto(base + '/story/the-signal', { waitUntil: 'networkidle' });
    await page.click('[data-testid="story-watchlist"]');
    await page.click('[data-testid="story-play"]');
    await waitForScene(page, 'signal-01.mp4');
    await skipToEnd(page);
    await page.waitForSelector('[data-testid="choice-signal-01-investigate"]', { state: 'visible' });
    await page.waitForTimeout(900);
  } },
  { name: 'player-ending', run: async (page) => {
    await page.click('[data-testid="choice-signal-01-investigate"]');
    await waitForScene(page, 'signal-02.mp4');
    await skipToEnd(page);
    await page.click('[data-testid="choice-signal-02-reply"]');
    await waitForScene(page, 'signal-ending-contact.mp4');
    await skipToEnd(page);
    await page.waitForSelector('[data-testid="ending-panel"]', { state: 'visible' });
    await page.waitForTimeout(1200);
  } },
  { name: 'details-progress', run: async (page) => {
    await page.goto(base + '/story/the-signal', { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="story-title"]');
    await page.waitForTimeout(900);
  } },
  { name: 'library-progress', run: async (page) => {
    await page.goto(base + '/library', { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="library-watchlist"]');
    await page.waitForTimeout(900);
  } },
];

const channel = process.env.PW_CHANNEL ?? 'chrome';
const browser = await chromium.launch({ channel: channel || undefined, args: ['--autoplay-policy=no-user-gesture-required'] });
for (const [vpName, vp] of Object.entries(viewports)) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: vp.isMobile, hasTouch: vp.hasTouch });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && console.log(`[console:${vpName}] ${m.text()}`));
  const save = async (name) => {
    const file = path.join(out, `${vpName}-${name}.png`);
    await page.screenshot({ path: file });
    console.log('saved', path.relative(root, file));
  };
  for (const shot of shots) {
    if (only && !shot.name.startsWith(only)) continue;
    await page.goto(base + shot.path, { waitUntil: 'networkidle' });
    await page.waitForSelector(shot.wait, { timeout: 20000 });
    await page.waitForTimeout(shot.settle ?? 900);
    await save(shot.name);
  }
  if (!only || journey.some((j) => j.name.startsWith(only))) {
    for (const step of journey) {
      await step.run(page);
      await save(step.name);
    }
  }
  await context.close();
}
await browser.close();
