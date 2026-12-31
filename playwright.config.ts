import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

// The worker processes, started after this file is read, take Node's default locale from the environment: on a
// machine set to French, a suite's server-side render (format-number's hydration test) formats in French. CI's Linux
// runners are English; pin the same everywhere. The browsers' locale is Playwright's own (`en-US`).
process.env.LC_ALL = 'en_US.UTF-8'

// Tests that fail in Firefox or WebKit on macOS only. Most come from the platform's key bindings (Home does not move the
// caret, WebKit's Tab skips buttons and links unless keyboard navigation is on) and date formats; some from WebKit on
// macOS not focusing a clicked button, which can be a real Safari bug in the component (tests/README.md). CI runs
// Linux, where they pass, so a local Mac run leaves them out. The list only shrinks: a test fixed for macOS, or a
// component fixed for Safari, leaves it. Run them anyway with C2N_MACOS_KNOWN_FAILURES=run.
function macosKnownFailures(browser: 'firefox' | 'webkit'): RegExp[] | undefined {
  if (process.platform !== 'darwin' || process.env.C2N_MACOS_KNOWN_FAILURES === 'run') return undefined
  const known: Record<string, Record<string, string[]>> = JSON.parse(readFileSync(new URL('./tests/macos-known-failures.json', import.meta.url), 'utf8'))
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Playwright matches grep against the file, the describe titles and the test title joined by spaces, then the tags.
  return Object.entries(known[browser] ?? {}).flatMap(([file, titles]) =>
    titles.map((title) => new RegExp(`${escape(`${file} ${title.split(' › ').join(' ')}`)}(?: @\\S+)*$`)),
  )
}

// A second checkout sets its own port, or it would reuse the first one's server and test the wrong sources.
const server = `http://127.0.0.1:${Number(process.env.C2N_TEST_PORT) || 4175}`

export default defineConfig({
  testDir: '.',
  testMatch: ['packages/components/*/test/*.spec.ts', 'packages/umbrella/test/*.spec.ts', 'packages/data/test/*.spec.ts', 'tests/style-contracts/*.spec.ts'],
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
    baseURL: server,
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
      grepInvert: macosKnownFailures('firefox'),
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
    { name: 'webkit', grepInvert: macosKnownFailures('webkit'), use: { ...devices['Desktop Safari'] } },
    {
      name: 'reorder-touch',
      testMatch: ['packages/components/reorder-list/test/*.spec.ts'],
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: {
    command: 'pnpm run test:serve',
    url: `${server}/tests/health.html`,
    reuseExistingServer: !process.env.CI && !process.env.C2N_PLAYWRIGHT_CACHE_RUN,
    timeout: 30_000,
  },
})
