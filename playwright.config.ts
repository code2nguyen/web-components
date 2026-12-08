import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

// The worker processes, started after this file is read, take Node's default locale from the environment: on a
// machine set to French, a suite's server-side render (format-number's hydration test) formats in French. CI's Linux
// runners are English; pin the same everywhere. The browsers' locale is Playwright's own (`en-US`).
process.env.LC_ALL = 'en_US.UTF-8'

export default defineConfig({
  testDir: '.',
  testMatch: ['packages/components/*/test/*.spec.ts', 'packages/umbrella/test/*.spec.ts', 'tests/style-contracts/*.spec.ts'],
  // Agent worktrees live inside the repo and carry their own copy of every suite and of @playwright/test. Anchored to
  // this checkout: a bare `**/.claude/worktrees/**` would also match every file of a run started inside a worktree.
  testIgnore: [`${fileURLToPath(new URL('./.claude/worktrees/', import.meta.url))}**`],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // GitHub's Linux runners have four vCPUs.
  workers: process.env.CI ? 4 : undefined,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4175',
    trace: 'retain-on-failure',
  },
  projects: [
    // `CHROMIUM_PATH` points at a browser installed outside Playwright's cache (a container with a pinned Chromium).
    // The browser's own user agent, not the device's Windows one: components pick ⌘ or Ctrl from the platform the page
    // reports, and Playwright's `ControlOrMeta` from the host's, so on a Mac the two must agree.
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], userAgent: undefined, launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
    },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        // Lets Web Audio run in CI, as it does in Chromium and WebKit: the media suites feed an oscillator stream into an
        // AudioContext, which Firefox keeps suspended on a machine with no audio device (the null backend stands in
        // for one) and, without a click, under its autoplay policy.
        launchOptions: {
          firefoxUserPrefs: { 'media.cubeb.force_null_context': true, 'media.autoplay.default': 0, 'media.autoplay.block-webaudio': false },
        },
      },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    {
      name: 'reorder-touch',
      testMatch: ['packages/components/reorder-list/test/*.spec.ts'],
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: {
    command: 'pnpm run test:serve',
    url: 'http://127.0.0.1:4175/tests/health.html',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
})
