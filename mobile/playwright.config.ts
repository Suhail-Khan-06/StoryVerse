import { defineConfig, devices } from '@playwright/test';

/**
 * Browser end-to-end tests against a running StoryVerse web app + API.
 *
 * Local (servers already running):
 *   E2E_BASE_URL=http://localhost:8093 npx playwright test
 * Production export:
 *   E2E_BASE_URL=http://localhost:4175 npx playwright test
 *
 * PW_CHANNEL=chrome uses the locally installed Chrome (no browser download);
 * CI installs Playwright's Chromium and leaves it unset.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:8093';
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel }, testMatch: /responsive|smoke/ },
  ],
});
