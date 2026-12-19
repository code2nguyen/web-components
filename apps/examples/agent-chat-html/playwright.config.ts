import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './test/browser',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:4189/web-components/demo/agent-chat-html/' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'pnpm exec vite preview --host 127.0.0.1 --port 4189 --strictPort',
    url: 'http://127.0.0.1:4189/web-components/demo/agent-chat-html/',
    reuseExistingServer: !process.env.CI,
  },
})
