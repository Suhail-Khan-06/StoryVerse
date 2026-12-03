import { expect, test } from '@playwright/test';

import { byTestId, expectRealPlayback, freshStart } from './helpers';

test('API outage: bundled catalogue is shown and labelled, retry recovers', async ({ page }) => {
  // Simulate the API being down (videos are served separately and still load).
  await page.route('**/api/v1/**', (route) => route.abort('connectionrefused'));
  await freshStart(page);

  await expect(byTestId(page, 'connectivity-banner')).toBeVisible();
  await expect(byTestId(page, 'connectivity-banner')).toContainText('Offline catalogue');
  await expect(byTestId(page, 'featured-hero')).toContainText('The Signal');
  await expect(byTestId(page, 'story-card-the-last-ferry')).toBeVisible();

  // API comes back: Retry (in-app, no reload) clears the banner because live data arrives.
  await page.unroute('**/api/v1/**');
  await byTestId(page, 'connectivity-retry').click();
  await expect(byTestId(page, 'connectivity-banner')).toHaveCount(0);
});

test('API outage: details and story graph come from the bundle and playback still works', async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.abort('connectionrefused'));
  await freshStart(page);
  await byTestId(page, 'story-card-beyond-the-door').click();
  await expect(byTestId(page, 'story-title')).toHaveText('Beyond the Door');
  // The Discover tab stays mounted underneath the details screen, so match only the visible banner.
  await expect(byTestId(page, 'connectivity-banner').filter({ visible: true })).toBeVisible();
  await byTestId(page, 'story-play').click();
  await expectRealPlayback(page, 'door-01.mp4');
});

test('search works against the bundled catalogue while offline', async ({ page }) => {
  await page.route('**/api/v1/**', (route) => route.abort('connectionrefused'));
  await freshStart(page, '/explore');
  await byTestId(page, 'search-input').fill('ferry');
  await expect(byTestId(page, 'result-count')).toHaveText('1 story matching “ferry”');
});
