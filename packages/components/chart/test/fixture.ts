import type { Page } from '@playwright/test'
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

/**
 * Gives the moves of Playwright's mouse a movement, and notes them in `window.mouse`: called before a drag. uPlot takes a
 * drag whose moves report none for a stray event. Playwright's mouse reports none in WebKit, where a real one does.
 */
export async function reportMouseMoves(page: Page) {
  await page.evaluate(() => {
    const mouse: string[] = []
    Object.assign(window, { mouse })
    let last: MouseEvent | undefined
    const note = (event: MouseEvent) => mouse.push(`${event.type} ${event.clientX},${event.clientY} moved ${event.movementX},${event.movementY}`)
    for (const type of ['mousedown', 'mouseup'] as const) window.addEventListener(type, note, true)
    window.addEventListener(
      'mousemove',
      (event) => {
        note(event)
        const { clientX = event.clientX, clientY = event.clientY } = last ?? {}
        last = event
        if (event.movementX || event.movementY) return
        Object.defineProperties(event, { movementX: { value: event.clientX - clientX }, movementY: { value: event.clientY - clientY } })
      },
      true,
    )
  })
}

/** The state a chart reports its engine by: `C2N_CHART_ENGINE=native` runs the suite on the built-in one. */
export const engineState = (engine: 'uplot' | 'echarts') => (process.env.C2N_CHART_ENGINE === 'native' ? 'engine-native' : `engine-${engine}`)

export { expect } from '../../../../tests/component-fixture'
