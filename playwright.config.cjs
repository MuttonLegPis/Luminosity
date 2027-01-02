'use strict';
// Playwright E2E configuration (E2ET-01, E2ET-02, D-03, D-08).

const { defineConfig } = require('@playwright/test');

const BASE_URL = 'http://127.0.0.1:4173';

module.exports = defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.cjs',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  timeout: 45000,
  expect: {
    timeout: 10000
  },
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    acceptDownloads: true
  },
  webServer: {
    command: 'node tests/e2e/server.cjs',
    url: `${BASE_URL}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 15000
  },
  projects: [
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        viewport: { width: 1280, height: 800 }
      },
      testMatch: '**/smoke.spec.cjs'
    },
    {
      name: 'mobile',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true
      },
      testMatch: '**/mobile.spec.cjs'
    }
  ]
});
