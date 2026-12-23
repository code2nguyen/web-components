import { defineConfig, devices } from '@playwright/test'

/**
 * The built app (`pnpm run build` first) on the test database. The second server ends idle sessions after 20 seconds,
 * for the test of the warning.
 */
const server = (port: number, env: Record<string, string> = {}) => ({
  command: `pnpm exec next start --port ${port}`,
  url: `http://localhost:${port}/sign-in`,
  // One that already runs may be on the database someone works in, which these tests empty.
  reuseExistingServer: false,
  env: {
    DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://admin:admin@127.0.0.1:5433/admin_test',
    BETTER_AUTH_URL: `http://localhost:${port}`,
    BETTER_AUTH_SECRET: 'only-for-the-tests-of-this-app-0123456789',
    MAIL_OUTBOX: '1',
    ...env,
  },
})

export default defineConfig({
  testDir: 'test/browser',
  globalSetup: './test/browser/global-setup.ts',
  forbidOnly: Boolean(process.env.CI),
  // They share a database: each test changes records of its own.
  fullyParallel: true,
  workers: 3,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:3100',
    trace: 'retain-on-failure',
    ...(process.env.CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } } : {}),
  },
  webServer: [server(3100), server(3101, { SESSION_IDLE_SECONDS: '20' })],
})
