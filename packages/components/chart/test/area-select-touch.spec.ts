import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

type Point = [x: number, y: number]

/** A chart taller than a swipe on a page that scrolls, as on a phone. `selections` collects what it fires. */
async function mount(page: Page, tag: string, props: Record<string, unknown> = {}): Promise<void> {
  await page.evaluate(
    async ([tag, props]) => {
      if (!customElements.get(tag)) await import(`/packages/components/chart/src/${tag.slice(3)}.ts`)
      const chart = document.createElement(tag)
      const data = Array.from({ length: 10 }, (_, x) => ({ x, value: (x * 7) % 10 }))
      Object.assign(chart, { id: 'pick', animation: 'none', legend: 'none', xField: 'x', areaSelect: true, data, ...props })
      chart.style.cssText = 'display:flex;width:340px;height:300px;margin-top:200px'
      const selections: unknown[] = []
      Object.assign(window, { selections })
      chart.addEventListener('points-select', (event) => selections.push((event as CustomEvent).detail.area))
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')?.replaceChildren(chart)
      document.body.style.paddingBottom = '2000px'
      await ready
    },
    [tag, props] as const,
  )
}

/**
 * A finger from one place to another, both shares of the plot, through the browser's own input: what it scrolls, and what
 * it takes from the page, is what a phone does.
 */
async function swipe(
  page: Page,
  from: Point,
  to: Point,
  { hold = 0, release = true, then }: { hold?: number; release?: boolean; then?: Point } = {},
): Promise<void> {
  const box = (await page.locator('#pick').locator('.plot').boundingBox())!
  const session = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: box.x + box.width * at[0], y: box.y + box.height * at[1] }] : [] })
  await send('touchStart', from)
  // The hold is the behaviour: there is nothing on the page to wait for.
  if (hold) await page.waitForTimeout(hold)
  const steps = 20
  for (const [start, end] of then ? [[from, to] as const, [to, then] as const] : [[from, to] as const])
    for (let step = 1; step <= steps; step += 1)
      await send('touchMove', [start[0] + ((end[0] - start[0]) * step) / steps, start[1] + ((end[1] - start[1]) * step) / steps])
  if (release) await send('touchEnd')
}

const selections = (page: Page) => page.evaluate(() => (window as unknown as { selections: unknown[] }).selections)
const scrolled = (page: Page) => page.evaluate(() => window.scrollY)

test.use({ hasTouch: true, viewport: { width: 400, height: 700 } })
test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium takes touches from a test')

for (const tag of ['c2-line-chart', 'c2-bar-chart', 'c2-scatter-chart']) {
  test(`a finger draws a rectangle from corner to corner of a ${tag}`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, tag)
    await swipe(page, [0.4, 0.2], [0.8, 0.8])
    await expect(page.locator('#pick').locator('.selection')).toBeVisible()
    expect(await selections(page)).toHaveLength(1)
    expect(await scrolled(page)).toBe(0)
  })
}

test('a vertical swipe over the chart scrolls the page and selects nothing', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  await swipe(page, [0.5, 0.8], [0.55, 0.1])
  await expect.poll(() => scrolled(page)).toBeGreaterThan(50)
  await expect(page.locator('#pick').locator('.selection')).toBeHidden()
  expect(await selections(page)).toEqual([])
})

test('a finger held still first draws straight down too', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  await swipe(page, [0.4, 0.2], [0.5, 0.8], { hold: 600 })
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
  expect(await selections(page)).toHaveLength(1)
  expect(await scrolled(page)).toBe(0)
})

test('a finger that turns down after it started sideways keeps its rectangle', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  await swipe(page, [0.3, 0.2], [0.6, 0.25], { then: [0.62, 0.8] })
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
  expect(await selections(page)).toHaveLength(1)
  expect(await scrolled(page)).toBe(0)
})

test('a chart without area-select leaves every swipe to the page', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart', { areaSelect: undefined })
  await swipe(page, [0.4, 0.8], [0.8, 0.1])
  await expect.poll(() => scrolled(page)).toBeGreaterThan(50)
  expect(await selections(page)).toEqual([])
  await expect(page.locator('#pick').locator('.selection')).toHaveCount(0)
})

test('a second finger puts away the rectangle of the first', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  await swipe(page, [0.3, 0.3], [0.6, 0.6], { release: false })
  const selection = page.locator('#pick').locator('.selection')
  await expect(selection).toBeVisible()
  await page
    .locator('#pick')
    .locator('.plot')
    .evaluate((plot) =>
      plot.dispatchEvent(
        new PointerEvent('pointerdown', { pointerId: 99, isPrimary: false, pointerType: 'touch', clientX: 100, clientY: 300, bubbles: true, composed: true }),
      ),
    )
  await expect(selection).toBeHidden()
  expect(await selections(page)).toEqual([])
})

test('a tap clears the selection a finger drew', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-scatter-chart')
  await swipe(page, [0.4, 0.2], [0.8, 0.8])
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
  const box = (await page.locator('#pick').locator('.plot').boundingBox())!
  await page.touchscreen.tap(box.x + box.width * 0.3, box.y + box.height * 0.5)
  await expect(page.locator('#pick').locator('.selection')).toBeHidden()
  expect((await selections(page)).at(-1)).toBeNull()
})

/** Whether the page may still scroll with a finger that moved this far, and what the chart then drew. */
const move = (page: Page, steps: Point[]) =>
  page
    .locator('#pick')
    .locator('.plot')
    .evaluate((plot, steps) => {
      const box = plot.getBoundingClientRect()
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2]
      const pointer = (type: string, clientX: number, clientY: number) =>
        plot.dispatchEvent(new PointerEvent(type, { pointerId: 9, isPrimary: true, pointerType: 'touch', clientX, clientY, bubbles: true, composed: true }))
      plot.setPointerCapture = () => undefined
      pointer('pointerdown', x, y)
      return steps.map(([dx, dy]) => {
        pointer('pointermove', x + dx, y + dy)
        const finger = new Touch({ identifier: 9, target: plot, clientX: x + dx, clientY: y + dy })
        return plot.dispatchEvent(new TouchEvent('touchmove', { touches: [finger], targetTouches: [finger], cancelable: true, bubbles: true, composed: true }))
      })
    }, steps)

test('a swipe that starts with a tremble still scrolls the page', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  // Safari gives the whole swipe up once its first move is prevented.
  expect(
    await move(page, [
      [1, 1],
      [2, -9],
      [3, -40],
    ]),
  ).toEqual([true, true, true])
  await expect(page.locator('#pick').locator('.selection')).toBeHidden()
})

test('a slanted move is kept from the page as soon as it draws', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  expect(
    await move(page, [
      [5, 6],
      [20, 60],
    ]),
  ).toEqual([false, false])
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
})

for (const alone of [false, true])
  test(`a menu the application opens on a long press leaves the selection alone${alone ? ', kept to itself' : ''}`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, 'c2-line-chart')
    await swipe(page, [0.4, 0.2], [0.8, 0.8])
    const selection = page.locator('#pick').locator('.selection')
    await expect(selection).toBeVisible()
    await page.locator('#pick').evaluate(async (chart, alone) => {
      chart.addEventListener('contextmenu', (event) => {
        event.preventDefault()
        if (alone) event.stopPropagation()
      })
      const plot = (chart.shadowRoot as ShadowRoot).querySelector<HTMLElement>('.plot')!
      plot.setPointerCapture = () => undefined
      const { left, top, width, height } = plot.getBoundingClientRect()
      const send = (type: string, down = 0) => {
        const place = { clientX: left + width / 2, clientY: top + height / 2 + down }
        plot.dispatchEvent(
          new PointerEvent(type, { ...place, pointerId: 9, isPrimary: true, pointerType: 'touch', bubbles: true, composed: true, cancelable: true }),
        )
      }
      send('pointerdown')
      await new Promise((resolve) => setTimeout(resolve, 500))
      send('contextmenu')
      await new Promise((resolve) => setTimeout(resolve, 20))
      send('pointermove', 40)
      send('pointerup', 40)
    }, alone)
    await expect(selection).toBeVisible()
    expect(await selections(page)).toHaveLength(1)
  })

test('a slow tap clears the selection like a quick one', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  await swipe(page, [0.4, 0.2], [0.8, 0.8])
  const selection = page.locator('#pick').locator('.selection')
  await expect(selection).toBeVisible()
  await page.locator('#pick').evaluate(async (chart) => {
    const plot = (chart.shadowRoot as ShadowRoot).querySelector('.plot')!
    const { left, top, width, height } = plot.getBoundingClientRect()
    const init = { pointerId: 9, isPrimary: true, pointerType: 'touch', clientX: left + width / 2, clientY: top + height / 2, bubbles: true, composed: true }
    plot.dispatchEvent(new PointerEvent('pointerdown', init))
    await new Promise((resolve) => setTimeout(resolve, 450))
    plot.dispatchEvent(new PointerEvent('pointerup', init))
  })
  await expect(selection).toBeHidden()
})

for (const [where, second] of [
  ['on', 0.8],
  ['beside', 1.3],
] as const)
  test(`a pinch with its second finger ${where} the chart zooms the page`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, 'c2-line-chart')
    const box = (await page.locator('#pick').locator('.plot').boundingBox())!
    const session = await page.context().newCDPSession(page)
    const x = box.x + box.width / 2
    const [first, other] = [box.y + box.height * 0.6, box.y + box.height * second]
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...ys: number[]) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: ys.map((y, id) => ({ x, y, id })) })
    await send('touchStart', first)
    await send('touchStart', first, other)
    for (let step = 1; step <= 10; step += 1) await send('touchMove', first - step * 10, other + step * 10)
    await send('touchEnd')
    await expect.poll(() => page.evaluate(() => visualViewport?.scale ?? 1)).toBeGreaterThan(1)
    expect(await selections(page)).toEqual([])
  })

test('a finger that lands on an axis label leaves the selection alone', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  await swipe(page, [0.4, 0.2], [0.8, 0.8])
  const selection = page.locator('#pick').locator('.selection')
  await expect(selection).toBeVisible()
  // Under the plotting box, where the names of the x axis are.
  await swipe(page, [0.4, 0.97], [0.7, 0.97])
  await expect(selection).toBeVisible()
  expect(await selections(page)).toHaveLength(1)
})

test('a finger that slips a little during a long press draws nothing', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  await swipe(page, [0.5, 0.5], [0.52, 0.52], { hold: 600 })
  await expect(page.locator('#pick').locator('.selection')).toBeHidden()
  expect(await selections(page)).toEqual([])
})

for (const opens of [true, false])
  test(`a finger that slides on inside a c2-context-menu that ${opens ? 'opened leaves the selection alone' : 'has nothing to show draws'}`, async ({
    page,
    scenario,
  }) => {
    await scenario('empty')
    await mount(page, 'c2-line-chart')
    await page.evaluate(async (opens) => {
      await import('/packages/components/context-menu/src/context-menu.ts' as string)
      await import('/packages/components/menu/src/menu.ts' as string)
      const chart = document.querySelector('#pick')!
      const around = document.createElement('c2-context-menu')
      if (opens) around.innerHTML = '<c2-menu slot="menu"><c2-menu-item>Export</c2-menu-item></c2-menu>'
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      chart.before(around)
      around.append(chart)
      // Safari on iOS sends none for a finger.
      window.addEventListener('contextmenu', (event) => event.stopImmediatePropagation(), true)
      await ready
    }, opens)
    await swipe(page, [0.4, 0.2], [0.8, 0.8])
    const selection = page.locator('#pick').locator('.selection')
    await expect(selection).toBeVisible()
    await swipe(page, [0.5, 0.3], [0.6, 0.7], { hold: 900 })
    if (opens) await expect(page.locator('c2-menu-item')).toBeVisible()
    await expect(selection).toBeVisible()
    expect(await selections(page)).toHaveLength(opens ? 1 : 2)
    expect(await scrolled(page)).toBe(0)
  })

test('a rectangle goes on when the chart is drawn afresh under the finger', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'c2-line-chart')
  await page.evaluate(() => {
    let moves = 0
    const count = () => {
      moves += 1
      if (moves === 8) Object.assign(document.querySelector('#pick')!, { yMax: 20 })
    }
    document.addEventListener('touchmove', count, { capture: true, passive: true })
  })
  await swipe(page, [0.4, 0.2], [0.7, 0.8])
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
  expect(await selections(page)).toHaveLength(1)
  expect(await scrolled(page)).toBe(0)
})
