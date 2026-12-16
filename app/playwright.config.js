import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests (e2e/). Every test gets its own server with a free port and a fresh data folder (fixture in
 * e2e/fixtures.js), so tests never share game state and can run in parallel. The client is built once per run
 * (e2e/global-setup.js), the servers serve that build like the release does.
 */
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.js',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // the controller plays buzzers without a click (clock at 0); tests record what is played (e2e/fixtures.js)
        launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
      },
    },
  ],
});
