import { expect, test } from '@playwright/test';

import { byTestId, choose, expectRealPlayback, freshStart, readProgress, skipToSceneEnd } from './helpers';

test.describe('interactive playback — The Signal', () => {
  test('ending A: investigate → transmit a reply → First Contact', async ({ page }) => {
    await freshStart(page, '/story/the-signal');
    await byTestId(page, 'story-play').click();

    await expectRealPlayback(page, 'signal-01.mp4');
    await skipToSceneEnd(page);
    await choose(page, 'signal-01-investigate');

    await expectRealPlayback(page, 'signal-02.mp4');
    await expect(byTestId(page, 'player-scene-title')).toHaveText('The Abandoned Station');
    await skipToSceneEnd(page);
    await choose(page, 'signal-02-reply');

    await expectRealPlayback(page, 'signal-ending-contact.mp4');
    await skipToSceneEnd(page);
    await expect(byTestId(page, 'ending-panel')).toBeVisible();
    await expect(byTestId(page, 'ending-title')).toHaveText('First Contact');

    const progress = await readProgress(page, 'the-signal');
    expect(progress.phase).toBe('completed');
    expect(progress.visitedSceneIds).toEqual(['signal-01', 'signal-02', 'signal-ending-contact']);
    expect(progress.selectedChoiceIds).toEqual(['signal-01-investigate', 'signal-02-reply']);
  });

  test('ending B: leave the plateau → keep driving → The Lost Transmission, then both endings are recorded', async ({ page }) => {
    await freshStart(page, '/story/the-signal');
    await byTestId(page, 'story-play').click();

    // First play through ending A quickly so the second ending completes the set.
    await expectRealPlayback(page, 'signal-01.mp4');
    await skipToSceneEnd(page);
    await choose(page, 'signal-01-investigate');
    await expectRealPlayback(page, 'signal-02.mp4');
    await skipToSceneEnd(page);
    await choose(page, 'signal-02-reply');
    await expectRealPlayback(page, 'signal-ending-contact.mp4');
    await skipToSceneEnd(page);
    await expect(byTestId(page, 'ending-title')).toHaveText('First Contact');

    await byTestId(page, 'ending-restart').click();
    await expectRealPlayback(page, 'signal-01.mp4');
    await skipToSceneEnd(page);
    await choose(page, 'signal-01-escape');

    await expectRealPlayback(page, 'signal-03.mp4');
    await expect(byTestId(page, 'player-scene-title')).toHaveText('Escaping the Area');
    await skipToSceneEnd(page);
    await choose(page, 'signal-03-drive');

    await expectRealPlayback(page, 'signal-ending-lost.mp4');
    await skipToSceneEnd(page);
    await expect(byTestId(page, 'ending-title')).toHaveText('The Lost Transmission');
    await expect(byTestId(page, 'ending-panel')).toContainText('every ending');

    // Discovered endings are reflected on the details page.
    await byTestId(page, 'ending-details').click();
    await expect(byTestId(page, 'story-endings')).toContainText('First Contact');
    await expect(byTestId(page, 'story-endings')).toContainText('The Lost Transmission');
    await expect(byTestId(page, 'story-endings')).toContainText('2/2 endings');
  });

  test('rapid repeated clicks on a choice advance the story exactly once', async ({ page }) => {
    await freshStart(page, '/watch/beyond-the-door');
    await expectRealPlayback(page, 'door-01.mp4');
    await skipToSceneEnd(page);
    const option = byTestId(page, 'choice-door-01-open');
    await expect(option).toBeVisible();
    await option.click({ clickCount: 3, delay: 10 });
    // The other option is gone (or disabled) once a choice is accepted.
    await byTestId(page, 'choice-door-01-leave').click({ force: true, timeout: 1000 }).catch(() => {});

    await expectRealPlayback(page, 'door-ending-other.mp4');
    const progress = await readProgress(page, 'beyond-the-door');
    expect(progress.selectedChoiceIds).toEqual(['door-01-open']);
    expect(progress.visitedSceneIds).toEqual(['door-01', 'door-ending-other']);
  });

  test('player controls: pause, mute and seek act on the real video', async ({ page }) => {
    await freshStart(page, '/watch/the-last-ferry');
    await expectRealPlayback(page, 'ferry-01.mp4');
    // Moving the mouse reveals the auto-hidden controls on desktop.
    await page.mouse.move(400, 400);
    await page.mouse.move(420, 380);
    await byTestId(page, 'player-play-pause').click();
    await expect.poll(() => page.evaluate(() => document.querySelector('video')!.paused)).toBe(true);

    await byTestId(page, 'player-mute').click();
    await expect.poll(() => page.evaluate(() => document.querySelector('video')!.muted)).toBe(true);

    const before = await page.evaluate(() => document.querySelector('video')!.currentTime);
    await byTestId(page, 'player-fwd10').click();
    await expect.poll(() => page.evaluate(() => document.querySelector('video')!.currentTime)).toBeGreaterThan(before + 8);

    // Keyboard alternative for seeking.
    const mid = await page.evaluate(() => document.querySelector('video')!.currentTime);
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => page.evaluate(() => document.querySelector('video')!.currentTime)).toBeLessThan(mid - 3);
  });
});
