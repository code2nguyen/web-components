import { chromium } from 'playwright'
import { viewport } from '../measure.mjs'
import { interactionPlan, keys } from './interaction-scenarios.ts'

export async function collectInteractionSample(origin, implementation, scenario, cpuRate) {
  const browser = await chromium.launch({ headless: true })
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: 'light' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate })
    await page.goto(`${origin}/${implementation.entry}`, { waitUntil: 'load' })
    await page.waitForFunction(() => !!window.interactions)
    const { idleFrameMs } = await page.evaluate((id) => window.interactions.prepare(id), scenario.id)
    const interactions = []
    let previousKind
    for (const action of interactionPlan(scenario)) {
      if (previousKind !== action.kind && action.kind === 'sort') await page.evaluate(() => window.interactions.resetScroll())
      previousKind = action.kind
      if (action.kind === 'verticalScroll' || action.kind === 'horizontalScroll') {
        const point = await page.evaluate(() => window.interactions.scrollPoint())
        await page.mouse.move(point.x, point.y)
        await page.evaluate((action) => window.interactions.arm(action), action)
        await page.mouse.wheel(action.kind === 'horizontalScroll' ? action.delta : 0, action.kind === 'verticalScroll' ? action.delta : 0)
      } else if (action.kind === 'sort') {
        const point = await page.evaluate(() => window.interactions.headerPoint())
        await page.mouse.move(point.x, point.y)
        await page.evaluate((action) => window.interactions.arm(action), action)
        await page.mouse.click(point.x, point.y)
      } else {
        await page.evaluate((action) => window.interactions.arm(action), action)
        await page.keyboard.press(keys[action.kind])
      }
      interactions.push(await page.evaluate(() => window.interactions.result()))
    }
    await page.evaluate(() => window.interactions.destroy())
    if (errors.length) throw new Error(errors.join('\n'))
    return { browser: browser.version(), idleFrameMs, interactions }
  } finally {
    await browser.close()
  }
}
