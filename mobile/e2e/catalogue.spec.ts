import { expect, test } from '@playwright/test';

import { byTestId, choose, expectRealPlayback, freshStart, skipToSceneEnd } from './helpers';

test('discover → details → watchlist → library, and it survives a reload', async ({ page }) => {
  await freshStart(page);
  await expect(byTestId(page, 'featured-hero')).toContainText('The Signal');
  await byTestId(page, 'story-card-beyond-the-door').click();
  await expect(byTestId(page, 'story-title')).toHaveText('Beyond the Door');

  await byTestId(page, 'story-watchlist').click();
  await expect(byTestId(page, 'story-watchlist')).toContainText('In watchlist');

  await page.goto('/library');
  await expect(byTestId(page, 'library-watchlist')).toContainText('Beyond the Door');
  // Regression: <Link asChild> once dropped the Pressable's function-form
  // style on web, collapsing this row into a vertical stack.
  await expect(page.locator('[data-testid="library-row-beyond-the-door"] a')).toHaveCSS('flex-direction', 'row');
  await page.reload();
  await expect(byTestId(page, 'library-watchlist')).toContainText('Beyond the Door');

  await byTestId(page, 'watchlist-remove-beyond-the-door').click();
  await expect(byTestId(page, 'library-empty')).toBeVisible();
});

test('search is debounced, filters by title and synopsis, and can be cleared', async ({ page }) => {
  const searchRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/v1/stories?')) searchRequests.push(new URL(r.url()).searchParams.get('q') ?? '');
  });
  await freshStart(page, '/explore');
  await expect(byTestId(page, 'story-card-the-signal')).toBeVisible();

  await byTestId(page, 'search-input').pressSequentially('hallway', { delay: 40 });
  await expect(byTestId(page, 'story-card-beyond-the-door')).toBeVisible(); // matches synopsis only
  await expect(byTestId(page, 'story-card-the-signal')).toHaveCount(0);
  // Debounce: typing 7 characters did not send 7 requests.
  expect(searchRequests.filter((q) => q.length > 0 && 'hallway'.startsWith(q)).length).toBeLessThanOrEqual(2);
  await expect(page).toHaveURL(/q=hallway/);

  await byTestId(page, 'search-clear').click();
  await expect(byTestId(page, 'story-card-the-signal')).toBeVisible();
  await expect(byTestId(page, 'result-count')).toHaveText('3 stories');

  await byTestId(page, 'chip-thriller').click();
  await expect(byTestId(page, 'result-count')).toHaveText('1 story in Thriller');
  await expect(byTestId(page, 'story-card-the-last-ferry')).toBeVisible();

  await byTestId(page, 'search-input').fill('nothing-matches-this');
  await expect(byTestId(page, 'no-results')).toBeVisible();
  await byTestId(page, 'no-results').getByRole('button').click();
  await expect(byTestId(page, 'result-count')).toHaveText('3 stories');
});

test('progress survives a reload, including a pending decision', async ({ page }) => {
  await freshStart(page, '/watch/the-signal');
  await expectRealPlayback(page, 'signal-01.mp4');
  await skipToSceneEnd(page);
  await expect(byTestId(page, 'choice-overlay')).toBeVisible();

  await page.reload();
  await expect(byTestId(page, 'choice-overlay')).toBeVisible();
  await choose(page, 'signal-01-escape');
  await expectRealPlayback(page, 'signal-03.mp4');

  // Continue watching appears on Discover and in the Library after another reload.
  await page.goto('/');
  await page.reload();
  await expect(byTestId(page, 'continue-watching')).toContainText('The Signal');
  await page.goto('/library');
  await expect(byTestId(page, 'library-continue')).toContainText('The Signal');
});

test('resume continues from the saved position', async ({ page }) => {
  await freshStart(page, '/watch/the-last-ferry');
  await expectRealPlayback(page, 'ferry-01.mp4');
  await page.evaluate(() => {
    document.querySelector('video')!.currentTime = 9;
  });
  await page.waitForTimeout(6000); // > save interval (5 s)
  await page.goto('/story/the-last-ferry');
  await expect(byTestId(page, 'story-play')).toContainText('Resume');
  await byTestId(page, 'story-play').click();
  await expectRealPlayback(page, 'ferry-01.mp4');
  const t = await page.evaluate(() => document.querySelector('video')!.currentTime);
  expect(t).toBeGreaterThan(8);
});

test('unknown story shows a not-found state', async ({ page }) => {
  await page.goto('/story/does-not-exist');
  await expect(byTestId(page, 'story-not-found')).toBeVisible();
});
