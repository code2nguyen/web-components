import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:4186' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
    ...(process.env.C2N_WEBMCP_TEST === '1'
      ? [{ name: 'chrome-webmcp', use: { channel: 'chrome', launchOptions: { args: ['--enable-features=WebMCP,WebMCPTesting'] } } }]
      : []),
  ],
  webServer: {
    command: 'pnpm exec vite --host 127.0.0.1 --port 4186 --strictPort',
    url: 'http://127.0.0.1:4186/web-components/demo/agent-booking-html/',
    reuseExistingServer: !process.env.CI,
  },
})
