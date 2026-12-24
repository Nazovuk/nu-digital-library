import { defineConfig, devices } from '@playwright/test';
import { AUTH_STATE_PATH } from './tests/e2e-prod/support/paths';

const PRODUCTION_ORIGIN = process.env.PROD_READONLY_URL || 'http://127.0.0.1:3000';
const configuredOrigin = process.env.PRODUCTION_BASE_URL ?? PRODUCTION_ORIGIN;

if (configuredOrigin !== PRODUCTION_ORIGIN) {
  throw new Error(`PRODUCTION_BASE_URL must equal ${PRODUCTION_ORIGIN}`);
}

export default defineConfig({
  testDir: './tests/e2e-prod',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/production-readonly', open: 'never' }]],
  use: {
    baseURL: PRODUCTION_ORIGIN,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    ...devices['Desktop Chrome'],
  },
  projects: [
    {
      name: 'auth-setup',
      testMatch: /auth\.setup\.ts/,
      use: { trace: 'off', screenshot: 'off', video: 'off' },
    },
    {
      name: 'safety-setup',
      testMatch: /safety\.setup\.ts/,
      dependencies: ['auth-setup'],
      teardown: 'safety-teardown',
      use: { storageState: AUTH_STATE_PATH },
    },
    {
      name: 'authenticated-readonly',
      testMatch: /authenticated\..*\.spec\.ts/,
      dependencies: ['safety-setup'],
      use: { storageState: AUTH_STATE_PATH },
    },
    {
      name: 'anonymous-privacy',
      testMatch: /anonymous\..*\.spec\.ts/,
      dependencies: ['safety-setup'],
    },
    {
      name: 'safety-teardown',
      testMatch: /safety\.teardown\.ts/,
      use: { storageState: AUTH_STATE_PATH },
    },
  ],
});
