import { expect } from '../../../../tests/component-fixture'
import { test as base } from '../../../../tests/fixture'

// Pulls in the `window.chartScenario` declaration the scenario page installs.
import './scenario-api'

/**
 * Opens a scenario and waits for it to settle. A chart's engine arrives through a dynamic import, so the
 * page flags itself only once every chart has drawn (or reported that it never will).
 */
export const test = base.extend<{ scenario: (name?: string) => Promise<void> }>({
  scenario: async ({ page }, use) => {
    await use(async (name = 'default') => {
      await page.goto(`/packages/components/chart/test/scenarios.html?scenario=${encodeURIComponent(name)}`)
      await expect(page.locator('main')).toHaveAttribute('data-ready', 'true')
    })
  },
})
/** The state a chart reports its engine by: `C2N_CHART_ENGINE=native` runs the suite on the built-in one. */
export const engineState = (engine: 'uplot' | 'echarts') => (process.env.C2N_CHART_ENGINE === 'native' ? 'engine-native' : `engine-${engine}`)

export { expect } from '../../../../tests/component-fixture'
