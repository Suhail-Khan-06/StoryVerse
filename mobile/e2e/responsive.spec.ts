import { expect, test } from '@playwright/test';

import { byTestId, freshStart } from './helpers';

test('smoke: home renders featured story and the catalogue without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await freshStart(page);
  await expect(byTestId(page, 'featured-hero')).toBeVisible();
  await expect(page.locator('[data-testid^="story-card-"]')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('responsive: navigation placement and no horizontal overflow', async ({ page }, testInfo) => {
  await freshStart(page);
  await expect(byTestId(page, 'featured-hero')).toBeVisible();
  const tab = await byTestId(page, 'tab-explore').boundingBox();
  const viewport = page.viewportSize()!;
  expect(tab).not.toBeNull();
  if (testInfo.project.name === 'desktop') {
    expect(tab!.x).toBeLessThan(240); // left rail
    expect(tab!.y).toBeLessThan(viewport.height / 2);
  } else {
    expect(tab!.y).toBeGreaterThan(viewport.height - 120); // bottom tab bar
  }
  for (const path of ['/', '/explore', '/library', '/story/the-signal', '/settings']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
  }
});

test('SPA deep link to a player route loads directly', async ({ page }) => {
  await freshStart(page, '/watch/the-signal');
  await expect(byTestId(page, 'scene-player')).toBeVisible();
});
