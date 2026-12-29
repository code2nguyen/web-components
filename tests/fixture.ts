import { platform } from 'node:process'
import { test as base } from '@playwright/test'

export const test = base.extend<{ tab: (backward?: boolean) => Promise<void> }>({
  page: async ({ page }, use) => {
    // `C2N_CHART_ENGINE=native` draws every chart with the built-in engine, for the same suites to judge both.
    if (process.env.C2N_CHART_ENGINE === 'native') await page.addInitScript(() => Object.assign(globalThis, { [Symbol.for('c2n.chart.engine')]: 'native' }))
    await use(page)
  },
  tab: async ({ page, browserName }, use) => {
    // Option+Tab includes buttons in macOS WebKit's default keyboard navigation.
    // https://support.apple.com/guide/safari/cpsh003/mac
    const key = browserName === 'webkit' && platform === 'darwin' ? 'Alt+Tab' : 'Tab'
    await use(async (backward = false) => {
      await page.keyboard.press(backward ? `Shift+${key}` : key)
    })
  },
})
