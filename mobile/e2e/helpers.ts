import { expect, type Page } from '@playwright/test';

export const PROGRESS_KEY = 'storyverse/progress';
export const LIBRARY_KEY = 'storyverse/library';

export const byTestId = (page: Page, id: string) => page.locator(`[data-testid="${id}"]`);

/** Start every test from a clean device: no progress, watchlist or preferences. */
export async function freshStart(page: Page, path = '/') {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(path);
}

/**
 * Wait until the real <video> element is actually decoding and advancing —
 * not a mock: readyState, dimensions and currentTime come from the browser.
 */
export async function expectRealPlayback(page: Page, fileName: string) {
  await page.waitForFunction(
    (name) => {
      const v = document.querySelector('video');
      return !!v && v.currentSrc.endsWith(name) && v.readyState >= 3 && v.videoWidth === 1280 && !v.paused && v.currentTime > 0.25;
    },
    fileName,
    { timeout: 30_000 },
  );
}

/** Jump close to the end of the current scene so the browser fires `ended`. */
export async function skipToSceneEnd(page: Page) {
  await page.evaluate(() => {
    const v = document.querySelector('video')!;
    v.currentTime = Math.max(0, v.duration - 0.35);
    void v.play();
  });
}

export async function readProgress(page: Page, storyId: string) {
  return page.evaluate(
    ([key, id]) => {
      const raw = window.localStorage.getItem(key!);
      return raw ? JSON.parse(raw).state.progressByStory[id!] ?? null : null;
    },
    [PROGRESS_KEY, storyId],
  );
}

export async function choose(page: Page, choiceId: string) {
  const option = byTestId(page, `choice-${choiceId}`);
  await expect(option).toBeVisible();
  await option.click();
}
