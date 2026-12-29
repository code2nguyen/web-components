import { test, expect } from './fixture'

/**
 * Cost assertions, never wall-clock: these hold on any machine, so they can fail the build.
 *
 * Together they are the executable statement of the package's central claim — that data and presentation
 * travel separate paths, and that a realtime tick costs one engine redraw and no DOM.
 */

test('a hundred thousand points cost the same DOM as a hundred', async ({ page, scenario }) => {
  await scenario('perf')
  const chart = page.locator('c2-line-chart')
  await expect(chart).toHaveState('ready')

  const small = await chart.evaluate((element) => element.shadowRoot?.querySelectorAll('*').length ?? 0)

  await page.evaluate(() => window.chartScenario.setData(100_000))
  await page.waitForFunction(() => window.chartScenario.counts().setData > 0)

  const huge = await chart.evaluate((element) => element.shadowRoot?.querySelectorAll('*').length ?? 0)

  // A regression that renders per-point DOM — an SVG engine, a stray repeat() — fails right here.
  expect(huge).toBe(small)
  expect(await chart.evaluate((element) => element.shadowRoot?.querySelectorAll('canvas').length)).toBe(1)
})

test('streaming appends redraw without ever rebuilding the engine or its options', async ({ page, scenario }) => {
  await scenario('perf')
  await expect(page.locator('c2-line-chart')).toHaveState('ready')

  const before = await page.evaluate(() => window.chartScenario.counts())
  await page.evaluate(() => window.chartScenario.append(100))
  const after = await page.evaluate(() => window.chartScenario.counts())

  // One instance for the life of the element…
  expect(after.created).toBe(before.created)
  // …no option rebuilds, which under uPlot would mean a destroy and reconstruct per tick…
  expect(after.setOptions).toBe(before.setOptions)
  // …and one data push per append.
  expect(after.setData - before.setData).toBe(100)
})

test('a data change never rebuilds options, and a presentation change does', async ({ page, scenario }) => {
  await scenario('perf')
  await expect(page.locator('c2-line-chart')).toHaveState('ready')

  const start = await page.evaluate(() => window.chartScenario.counts())

  await page.evaluate(() => window.chartScenario.setData(200))
  await page.waitForFunction((n) => window.chartScenario.counts().setData > n, start.setData)
  const afterData = await page.evaluate(() => window.chartScenario.counts())
  expect(afterData.setOptions).toBe(start.setOptions)

  await page.evaluate(() => {
    const chart = window.chartScenario.element() as unknown as { curve: string }
    chart.curve = 'smooth'
  })
  await page.waitForFunction((n) => window.chartScenario.counts().setOptions > n, afterData.setOptions)
  const afterPresentation = await page.evaluate(() => window.chartScenario.counts())
  expect(afterPresentation.setOptions).toBeGreaterThan(afterData.setOptions)
})

test('the tooltip is one reused node, not a node per hovered point', async ({ page, scenario }) => {
  await scenario('default')
  const chart = page.locator('c2-line-chart')
  await expect(chart).toHaveState('ready')

  const count = () => chart.evaluate((element) => element.shadowRoot?.querySelectorAll('*').length ?? 0)
  const box = await chart.boundingBox()
  if (!box) throw new Error('the chart has no box')

  // Start in the middle of the plot: the left axis gutter is not part of it, and a cursor there
  // reports no datum.
  const startX = box.x + box.width / 2
  await page.mouse.move(startX, box.y + box.height / 2)
  await expect.poll(() => chart.evaluate((element) => element.shadowRoot?.querySelector('.tooltip')?.matches(':popover-open') ?? false)).toBe(true)
  const showing = await count()

  // From there it must be reused: twenty more positions, across many data points, allocate nothing.
  for (let step = 1; step < 20; step += 1) {
    await page.mouse.move(startX - step * 12, box.y + box.height / 2)
  }

  expect(await count()).toBe(showing)
})

test('hovering never rebuilds the engine or its options', async ({ page, scenario }) => {
  await scenario('perf')
  const chart = page.locator('c2-line-chart')
  await expect(chart).toHaveState('ready')

  const before = await page.evaluate(() => window.chartScenario.counts())

  const box = await chart.boundingBox()
  if (!box) throw new Error('the chart has no box')
  for (let step = 0; step < 30; step += 1) {
    await page.mouse.move(box.x + 60 + step * 12, box.y + box.height / 2)
  }

  const after = await page.evaluate(() => window.chartScenario.counts())

  // The hover state is a reactive property, so treating every non-data change as a presentation change
  // sends a mouse move through `setOptions` — which under uPlot destroys and reconstructs the chart on
  // every pixel, and resets the cursor so the tooltip can never appear.
  expect(after.setOptions).toBe(before.setOptions)
  expect(after.created).toBe(before.created)
  expect(after.setData).toBe(before.setData)
})

/** Lets the mutation observer, the update it may schedule and the frame after it all run. */
const settle = `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))`

for (const [name, tag] of [
  ['default', 'c2-line-chart'],
  ['treemap', 'c2-treemap-chart'],
]) {
  test(`a class on the page that changes no colour leaves the ${name} chart alone, and one that does redraws it`, async ({ page, scenario }) => {
    await scenario(name)
    await expect(page.locator(tag)).toHaveState('ready')
    await page.addStyleTag({ content: '.dialog-open { overflow: hidden } .dusk { --c2-chart__grid--width: 3; --c2-chart__series-1--color: #ff0000 }' })
    await page.evaluate(settle)
    const rebuilds = () => page.evaluate(() => window.chartScenario.counts().setOptions)

    // A scroll lock or an open dialog marks `<html>` too: rebuilding every chart of a dashboard for it is a visible stall.
    const before = await rebuilds()
    for (let index = 0; index < 4; index += 1) {
      await page.evaluate(() => document.documentElement.classList.toggle('dialog-open'))
      await page.evaluate(settle)
    }
    expect(await rebuilds()).toBe(before)

    await page.evaluate(() => document.documentElement.classList.add('dusk'))
    await expect.poll(rebuilds).toBe(before + 1)
    await page.evaluate(() => document.documentElement.classList.remove('dusk'))
    await expect.poll(rebuilds).toBe(before + 2)
  })
}

test('a font loader class redraws the chart once its font has arrived', async ({ page, scenario }) => {
  await scenario('default')
  await expect(page.locator('c2-line-chart')).toHaveState('ready')
  await page.addStyleTag({ content: 'html { --c2-chart--font-family: "Chart Sans", sans-serif }' })
  // Stands in for a web font still on its way: the browser's answer is all the chart asks for.
  await page.evaluate(() => {
    const scope = window as unknown as { arrived: boolean }
    scope.arrived = false
    // On the prototype: WebKit may drop the `document.fonts` object nothing holds, and what was written on it.
    const fonts = Object.getPrototypeOf(document.fonts) as FontFaceSet
    const { check } = fonts
    fonts.check = function (font, text) {
      return font.includes('Chart Sans') ? scope.arrived : check.call(this, font, text)
    }
    document.documentElement.classList.add('styled')
  })
  await page.evaluate(settle)
  const rebuilds = () => page.evaluate(() => window.chartScenario.counts().setOptions)
  const before = await rebuilds()
  await page.evaluate(() => document.documentElement.classList.add('fonts-loading'))
  await page.evaluate(settle)
  expect(await rebuilds()).toBe(before)
  await page.evaluate(() => {
    Object.assign(window, { arrived: true })
    document.documentElement.classList.add('fonts-loaded')
  })
  await expect.poll(rebuilds).toBe(before + 1)
})

test('a class that changes a variable of the app, read through a mark colour, redraws the chart', async ({ page, scenario }) => {
  await scenario('sankey')
  const chart = page.locator('c2-sankey-chart')
  await expect(chart).toHaveState('ready')
  await page.addStyleTag({ content: ':root { --brand: #112233 } .rebrand { --brand: #445566 }' })
  await chart.evaluate(async (element) => {
    const sankey = element as HTMLElement & { nodes: unknown; updateComplete: Promise<boolean> }
    sankey.nodes = [{ id: 'Revenue', color: 'var(--brand)' }]
    await sankey.updateComplete
  })
  const color = () =>
    chart.evaluate((element) => {
      const items = (element as HTMLElement & { getLegendItems(): { label: string; color: string }[] }).getLegendItems()
      return items.find((item) => item.label === 'Revenue')?.color
    })
  expect(await color()).toBe('rgb(17, 34, 51)')
  await page.evaluate(() => document.documentElement.classList.add('rebrand'))
  await expect.poll(color).toBe('rgb(68, 85, 102)')
})

test('hovering a tile formats that tile, not the hidden table of every tile', async ({ page, scenario }) => {
  await scenario('treemap')
  const chart = page.locator('c2-treemap-chart')
  await expect(chart).toHaveState('ready')

  const result = await chart.evaluate(async (element) => {
    const treemap = element as HTMLElement & { updateComplete: Promise<boolean> }
    const series = element.querySelector('c2-chart-series') as HTMLElement & { format: (value: number) => string; updateComplete: Promise<boolean> }
    let calls = 0
    series.format = (value) => {
      calls += 1
      return String(value)
    }
    await series.updateComplete
    await treemap.updateComplete
    const rows = treemap.shadowRoot?.querySelectorAll('table tbody tr').length ?? 0
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    calls = 0
    window.chartScenario.hover({ index: 1, seriesIndex: 0, px: 40, py: 40 })
    await treemap.updateComplete
    return { rows, calls }
  })
  expect(result.calls).toBeGreaterThan(0)
  expect(result.calls).toBeLessThan(result.rows)
})

for (const [name, tag] of [
  ['sankey', 'c2-sankey-chart'],
  ['chord', 'c2-chord-chart'],
  ['treemap', 'c2-treemap-chart'],
]) {
  test(`new data draws the ${name} once and builds no number formatter`, async ({ page, scenario }) => {
    await scenario(name)
    const chart = page.locator(tag)
    await expect(chart).toHaveState('ready')
    // The entrance animation draws frames of its own: measure after its last one.
    await chart.evaluate(async (element) => {
      const canvas = element.shadowRoot?.querySelector('canvas')
      for (let last = '', same = 0; same < 5;) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        const now = canvas?.toDataURL() ?? ''
        same = now === last ? same + 1 : 0
        last = now
      }
    })

    const cost = await chart.evaluate(async (element) => {
      const host = element as HTMLElement & { data: unknown[]; updateComplete: Promise<boolean> }
      let formatters = 0
      const Original = Intl.NumberFormat
      Intl.NumberFormat = new Proxy(Original, {
        construct: (target, args) => {
          formatters += 1
          return new target(...(args as ConstructorParameters<typeof Original>))
        },
      })
      let clears = 0
      const { clearRect } = CanvasRenderingContext2D.prototype
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        clears += 1
        clearRect.apply(this, args)
      }
      host.data = [...host.data]
      await host.updateComplete
      Intl.NumberFormat = Original
      CanvasRenderingContext2D.prototype.clearRect = clearRect
      return { formatters, clears }
    })
    expect(cost).toEqual({ formatters: 0, clears: 1 })
  })
}

for (const [name, tag, highlighted] of [
  ['sankey', 'c2-sankey-chart', 'Revenue'],
  ['chord', 'c2-chord-chart', 'EUR'],
  ['treemap', 'c2-treemap-chart', 'Energy'],
]) {
  test(`the ${name} still follows the pointer after a rebuild that sends its data only once`, async ({ page, scenario }) => {
    await scenario(name)
    const chart = page.locator(tag)
    await expect(chart).toHaveState('ready')
    await chart.evaluate(async (element, key) => {
      const host = element as HTMLElement & { highlighted: string | null; updateComplete: Promise<boolean> }
      host.addEventListener('tooltip-change', (event) => (host.dataset.hover = (event as CustomEvent<unknown>).detail ? 'yes' : 'no'))
      host.highlighted = key
      await host.updateComplete
    }, highlighted)
    const box = await chart.locator('.plot').boundingBox()
    if (!box) throw new Error('no plot')
    // A diagonal crosses a mark in each of the three layouts.
    const hovered = async () => {
      for (let step = 1; step < 24; step += 1) {
        await page.mouse.move(box.x + (box.width * step) / 24, box.y + (box.height * step) / 24)
        if ((await chart.getAttribute('data-hover')) === 'yes') return true
      }
      return false
    }
    await expect.poll(hovered).toBe(true)
  })
}

test('a theme set on a part of the page redraws the chart in it, another class there does not', async ({ page, scenario }) => {
  await scenario('default')
  const chart = page.locator('c2-line-chart')
  await expect(chart).toHaveState('ready')
  await page.addStyleTag({ content: '[data-theme="dark"], .c2-dark { --c2-chart__series-1--color: #ff0000 }' })
  await page.evaluate(settle)
  const rebuilds = () => page.evaluate(() => window.chartScenario.counts().setOptions)
  const before = await rebuilds()
  const part = chart.locator('..')
  await part.evaluate((element) => element.classList.add('is-hovered'))
  await page.evaluate(settle)
  expect(await rebuilds()).toBe(before)
  await part.evaluate((element) => element.setAttribute('data-theme', 'dark'))
  await expect.poll(rebuilds).toBe(before + 1)
  await part.evaluate((element) => element.removeAttribute('data-theme'))
  await expect.poll(rebuilds).toBe(before + 2)
  await part.evaluate((element) => element.classList.add('c2-dark'))
  await expect.poll(rebuilds).toBe(before + 3)
})

for (const late of [false, true])
  test(`a chart slotted into a wrapper follows the theme set in its shadow root, wrapper registered ${late ? 'after' : 'before'} it`, async ({
    page,
    scenario,
  }) => {
    await scenario('default')
    const chart = page.locator('c2-line-chart')
    await expect(chart).toHaveState('ready')
    await page.evaluate(settle)
    const rebuilds = () => page.evaluate(() => window.chartScenario.counts().setOptions)
    // Stands in for a Lit wrapper: it renders its slot in a microtask, after the chart in it has connected.
    const define = () =>
      page.evaluate(() => {
        customElements.define(
          'preview-canvas',
          class extends HTMLElement {
            async connectedCallback() {
              await null
              if (this.shadowRoot) return
              this.attachShadow({ mode: 'open' }).innerHTML =
                '<style>[data-theme="dark"] { --c2-chart__series-1--color: #ff0000 }</style><div data-theme="dark"><slot></slot></div>'
            }
          },
        )
      })
    const wrap = () =>
      chart.evaluate((element) => {
        const wrapper = document.createElement('preview-canvas')
        element.replaceWith(wrapper)
        wrapper.append(element)
      })
    const color = () => chart.evaluate((element) => (element as HTMLElement & { getLegendItems(): { color: string }[] }).getLegendItems()[0].color)
    if (late) {
      await wrap()
      await page.evaluate(settle)
      await define()
    } else {
      await define()
      await wrap()
    }
    // The theme the wrapper starts with, then a switch.
    await expect.poll(color).toBe('rgb(255, 0, 0)')
    await page.evaluate(settle)
    const before = await rebuilds()
    await page.locator('preview-canvas [data-theme]').evaluate((element) => element.setAttribute('data-theme', 'light'))
    await expect.poll(rebuilds).toBe(before + 1)
    expect(await color()).not.toBe('rgb(255, 0, 0)')
  })
