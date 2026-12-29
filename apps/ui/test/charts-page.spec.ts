import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { COMPONENT_TOPICS } from '../src/data/component-topics.mjs'

/** The opening page of the charts and its topics: `src/pages/components/chart.astro` and `[componentId]/[topic].astro`. */
const example = (page: Page) => page.locator('.chart-example')
const codeOf = (page: Page) => example(page).locator('[data-code]')
const ready = (page: Page, tag: string) => example(page).locator(`${tag}:state(ready)`)

for (const type of ['Line', 'Area', 'Bar'])
  test(`the code beside the example makes the example: ${type}, live, without its legend`, async ({ page }) => {
    await page.goto('./components/chart/')
    const tag = `c2-${type.toLowerCase()}-chart`
    await example(page).scrollIntoViewIfNeeded()
    await expect(ready(page, 'c2-line-chart')).toBeVisible()
    await example(page).locator('c2-tab', { hasText: type }).click()
    await expect(ready(page, tag)).toBeVisible()
    await example(page).locator('c2-switch', { hasText: 'Live data' }).click()
    await example(page).locator('c2-switch', { hasText: 'Legend' }).click()
    await expect(codeOf(page)).toContainText('updateData')

    // What is marked is what the choices changed.
    const marked = await example(page).locator('.line.is-marked').allTextContents()
    expect(marked.some((line) => line.includes('legend="none"'))).toBe(true)
    expect(marked.some((line) => line.includes('import'))).toBe(type !== 'Line')

    const code = (await codeOf(page).textContent())!
    const specifier = /import '@c2n\/components(\/[^']+)'/.exec(code)![1]!
    const { exports } = JSON.parse(readFileSync(new URL('../node_modules/@c2n/components/package.json', import.meta.url), 'utf8')) as {
      exports: Record<string, unknown>
    }
    expect(Object.keys(exports)).toContain(`.${specifier}`)

    // The markup and the script on their own, in a page where the same elements are registered.
    const result = await page.evaluate(async (code) => {
      const [markup, script] = code.split('<script type="module">') as [string, string]
      document.body.innerHTML = markup
      const sockets: { onmessage?: (event: { data: string }) => void }[] = []
      const rows = [
        { month: 'Jan', revenue: 10, costs: 4 },
        { month: 'Feb', revenue: 12, costs: 5 },
      ]
      const run = new Function('fetch', 'WebSocket', `return (async () => {${script.replace(/import '[^']+'/, '').replace('</' + 'script>', '')}})()`) as (
        fetch: unknown,
        socket: unknown,
      ) => Promise<void>
      await run(
        async () => ({ json: async () => rows }),
        class {
          onmessage?: (event: { data: string }) => void
          constructor() {
            sockets.push(this)
          }
        },
      )
      const chart = document.querySelector<HTMLElement & { data: { month: string }[] }>('body > :first-child')!
      for (let tries = 0; tries < 100 && !chart.matches(':state(ready)'); tries++) await new Promise((resolve) => setTimeout(resolve, 50))
      sockets[0]!.onmessage!({ data: JSON.stringify([...rows, { month: 'Mar', revenue: 14, costs: 6 }]) })
      return {
        tag: chart.localName,
        ready: chart.matches(':state(ready)'),
        months: chart.data.map(({ month }) => month),
        legend: Boolean(chart.shadowRoot!.querySelector('[part~=legend]')),
      }
    }, code)
    expect(result).toEqual({ tag, ready: true, months: ['Jan', 'Feb', 'Mar'], legend: false })
  })

test('live data moves the chart, and stops with its switch', async ({ page }) => {
  await page.goto('./components/chart/')
  await example(page).scrollIntoViewIfNeeded()
  await expect(ready(page, 'c2-line-chart')).toBeVisible()
  const rows = () => example(page).evaluate((root) => JSON.stringify((root.querySelector('c2-line-chart') as unknown as { data: unknown[] }).data))
  const start = await rows()
  const live = example(page).locator('c2-switch', { hasText: 'Live data' })
  await live.click()
  await expect.poll(rows).not.toBe(start)
  const once = await rows()
  await expect.poll(rows).not.toBe(once)
  // The months stay: only the one in progress moves.
  expect(JSON.parse(await rows()).slice(0, -1)).toEqual(JSON.parse(start).slice(0, -1))
  await live.click()
  const stopped = await rows()
  await page.waitForTimeout(1800)
  expect(await rows()).toBe(stopped)
})

test('the example follows the dark theme from its first drawing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('c2n-theme', 'dark'))
  await page.goto('./components/chart/')
  await example(page).scrollIntoViewIfNeeded()
  await expect(ready(page, 'c2-line-chart')).toBeVisible()
  const colours = await example(page).evaluate((root) => {
    const chart = root.querySelector('c2-line-chart')!
    const legend = (chart as unknown as { getLegendItems(): { color: string }[] }).getLegendItems()[0]!.color
    const probe = document.body.appendChild(document.createElement('i'))
    const computed = (colour: string) => ((probe.style.color = colour), getComputedStyle(probe).color)
    return [computed(legend), computed(getComputedStyle(chart).getPropertyValue('--c2-chart__series-1--color'))]
  })
  expect(colours[0]).toBe(colours[1])
})

for (const width of [1440, 900, 360])
  test(`every chart is drawn in its card, and links to its page, at ${width}px`, async ({ page }) => {
    test.slow()
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => ['error', 'warning'].includes(message.type()) && errors.push(message.text()))
    await page.setViewportSize({ width, height: 900 })
    await page.goto('./components/chart/')
    const cards = page.locator('.chart-card')
    for (const card of await cards.all()) {
      await card.scrollIntoViewIfNeeded()
      const id = (await card.getAttribute('data-chart'))!
      const chart = card.locator(id === 'sparkline' ? 'c2-sparkline' : `c2-${id}`)
      if (id !== 'state-timeline') await expect.poll(() => chart.evaluate((element) => element.matches(':state(ready)')), id).toBe(true)
      // The card keeps its room, and nothing of it reaches the page around it.
      expect((await card.locator('.chart-card__plot').boundingBox())!.height, id).toBeGreaterThan(80)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    expect(errors).toEqual([])
  })

for (const width of [360, 390, 430, 700, 1024, 1200, 1280, 1366, 1440, 1920])
  test(`no text of a chart is cut, tilted or touches another at ${width}px`, async ({ page }) => {
    // What the canvases write, by card. A chart that has no room for a label ends it with dots, or leaves only the dots.
    await page.addInitScript(() => {
      const cut = new Set<string>()
      Object.assign(window, { cut })
      const fillText = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
        const card = ((this.canvas.getRootNode() as ShadowRoot).host as HTMLElement | undefined)?.closest<HTMLElement>('[data-chart]')
        if (card && /(\.\.\.|\u2026)$/.test(text)) cut.add(`${card.dataset.chart}: ${text}`)
        if (card && Math.abs(this.getTransform().b) > 0.01) cut.add(`${card.dataset.chart}: ${text}, tilted`)
        return fillText.call(this, text, ...rest)
      }
    })
    await page.setViewportSize({ width, height: 900 })
    await page.goto('./components/chart/')
    // The font of the reader may be wider than the one here.
    await page.addStyleTag({ content: '.chart-card__plot > * { --c2-chart--font-size: 13px !important; --c2-chart__axis--font-size: 12px !important }' })
    for (const card of await page.locator('.chart-card').all()) {
      await card.scrollIntoViewIfNeeded()
      await expect(card.locator(':state(ready), c2-state-timeline:defined').first()).toBeAttached()
    }
    expect(await page.evaluate(() => [...(window as unknown as { cut: Set<string> }).cut])).toEqual([])

    const pie = page.locator('[data-chart=pie-chart]')
    for (const name of ['Plans', 'Services', 'Goods', 'Courses']) await expect(pie.locator('[part~=legend]')).toContainText(name)
    // A number alone in the middle of a small picture says nothing.
    await expect(page.locator('[data-chart=sunburst-chart] [part~=center]')).toHaveText('', { useInnerText: true })

    // A phone has the bands without their axis.
    if (width < 700) return
    const times = await page
      .locator('[data-chart=state-timeline] [part~=tick]')
      .evaluateAll((ticks) => ticks.map((tick) => tick.getBoundingClientRect()).map(({ left, right }) => ({ left, right })))
    expect(times.length).toBeGreaterThan(1)
    for (const [index, { left }] of times.slice(1).entries()) expect(left - times[index]!.right).toBeGreaterThan(12)
  })

test('a chart gets its names back when the page is wide again', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./components/chart/')
  const labels = () =>
    page.evaluate(() => ['pyramid', 'chord'].map((name) => (document.querySelector(`.chart-card c2-${name}-chart`) as unknown as { labels: string }).labels))
  for (const id of ['pyramid-chart', 'chord-chart']) {
    await page.locator(`[data-chart=${id}]`).scrollIntoViewIfNeeded()
    await expect(page.locator(`[data-chart=${id}] c2-${id}:state(ready)`)).toHaveCount(1)
  }
  expect(await labels()).toEqual(['none', 'none'])
  await page.setViewportSize({ width: 844, height: 390 })
  await expect.poll(labels).toEqual(['outside', 'outside'])
})

test('every chart of the sidebar has its card', async ({ page }) => {
  await page.goto('./components/chart/')
  const paths = (selector: string) => page.locator(selector).evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).pathname))
  const listed = await paths('#docs-sidebar .sidebar__group[data-group=Chart] > .sidebar__item > a')
  expect(listed.length).toBeGreaterThan(20)
  expect(new Set(await paths('.chart-card > a'))).toEqual(new Set(listed.filter((path) => !path.endsWith('/chart/'))))
})

test('a card keeps its text and its link when its chart cannot load', async ({ page }) => {
  await page.route(/echarts|gauge-chart/, (route) => route.abort())
  await page.goto('./components/chart/')
  const card = page.locator('[data-chart=gauge-chart]')
  await card.scrollIntoViewIfNeeded()
  await expect(card.getByRole('link', { name: 'Gauge' })).toBeVisible()
  await expect(card.getByText('One number on a dial.')).toBeVisible()
  expect((await card.boundingBox())!.height).toBeGreaterThan(180)
})

test('the small pictures leave the keyboard and the screen reader to the links', async ({ page }) => {
  await page.goto('./components/chart/')
  await page.getByRole('link', { name: 'Bar', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Butterfly', exact: true })).toBeFocused()
})

test('the line of links follows the page, and leads to how to use a chart', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./components/chart/')
  const nav = page.getByRole('navigation', { name: 'On this page' })
  await expect(nav.locator('[aria-current]')).toHaveText('Compare values')
  await page.getByRole('link', { name: 'How to use them' }).click()
  await expect(page.getByRole('heading', { name: 'How to use' })).toBeInViewport()
  await expect(nav.locator('[aria-current]')).toHaveText('How to use')
})

test('a link to a section that has moved goes on to its topic', async ({ page }) => {
  for (const [hash, url] of [
    ['theming', '/components/chart/colours-and-theme/'],
    ['realtime-updates', '/components/chart/live-data/'],
    ['engines', '/components/chart/install/'],
  ]) {
    await page.goto(`./components/chart/#${hash}`)
    await expect(page).toHaveURL(new RegExp(`${url}$`))
  }
})

test('every topic has its text and the way to the others', async ({ page }) => {
  const topics = COMPONENT_TOPICS.chart!
  for (const [index, topic] of topics.entries()) {
    const errors: string[] = []
    page.removeAllListeners('pageerror')
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`./components/chart/${topic.id}/`)
    await expect(page.getByRole('heading', { level: 1, name: topic.title })).toBeVisible()
    await expect(page.locator('.docs__parent')).toHaveText(/Charts$/)
    await expect(page.locator('.sidebar__topic a[aria-current="page"]')).toHaveText(topic.title)
    const next = page.getByRole('navigation', { name: 'Topics of Charts' }).locator('[rel=next]')
    if (topics[index + 1]) await expect(next).toContainText(topics[index + 1]!.title)
    else await expect(next).toHaveCount(0)
    // A chart with rows is drawn.
    for (const chart of await page.locator('article figure.example :is(c2-line-chart, c2-area-chart, c2-bar-chart, c2-pie-chart)[data*=revenue]').all()) {
      await chart.scrollIntoViewIfNeeded()
      await expect.poll(() => chart.evaluate((element) => element.matches(':state(ready)')), topic.id).toBe(true)
    }
    expect(errors, topic.id).toEqual([])
  }
})

test('the examples of the topics do what their text says', async ({ page }) => {
  await page.goto('./components/chart/legend-and-tooltip/')
  const legend = page.locator('[data-chart-demo=legend] c2-chart-legend')
  await legend.scrollIntoViewIfNeeded()
  await expect(legend).toContainText('$156k')

  await page.goto('./components/chart/live-data/')
  const live = page.locator('[data-chart-demo=live]')
  await live.scrollIntoViewIfNeeded()
  /** When the newest point was added. */
  const last = () =>
    live.evaluate((root) => {
      const { frame } = root.querySelector('c2-line-chart') as unknown as { frame: { x: number[]; length: number } }
      return frame.x[frame.length - 1]
    })
  await expect(live.locator('c2-line-chart:state(ready)')).toBeVisible()
  const before = await last()
  await expect.poll(last).not.toBe(before)
  await live.locator('c2-button', { hasText: 'Pause' }).click()
  await expect(live.locator('c2-button', { hasText: 'Start' })).toBeVisible()

  await page.goto('./components/chart/events/')
  const events = page.locator('[data-chart-demo=events]')
  await events.scrollIntoViewIfNeeded()
  await expect(events.locator('output')).toContainText('chart-ready')
  await events.getByRole('button', { name: 'Costs' }).click()
  await expect(events.locator('output')).toContainText('series-highlight')
  // A zoom is named, although the pointer is over the chart when it ends.
  const plot = (await events.locator('c2-line-chart').boundingBox())!
  await page.mouse.move(plot.x + plot.width * 0.4, plot.y + 120)
  await page.mouse.down()
  await page.mouse.move(plot.x + plot.width * 0.7, plot.y + 120, { steps: 8 })
  await page.mouse.up()
  await page.mouse.move(plot.x + plot.width * 0.65, plot.y + 130, { steps: 3 })
  await expect(events.locator('output')).toContainText('range-change')
})

test('the native engine draws its examples', async ({ page }) => {
  await page.goto('./components/chart/native-engine/')
  await page.locator('.native').scrollIntoViewIfNeeded()
  for (const tag of ['c2-pie-chart', 'c2-bar-chart', 'c2-gauge-chart'])
    await expect(page.locator(`.native ${tag}:state(ready):state(engine-native)`)).toBeVisible()
})

test('the colours of a report have a value for each theme', async ({ page }) => {
  const first = async (theme: string) => {
    await page.addInitScript((theme) => localStorage.setItem('c2n-theme', theme), theme)
    await page.goto('./components/chart/colours-and-theme/')
    const chart = page.locator('.report c2-area-chart')
    await chart.scrollIntoViewIfNeeded()
    await expect(page.locator('.report c2-area-chart:state(ready)')).toBeVisible()
    return chart.evaluate((element) => (element as unknown as { getLegendItems(): { color: string }[] }).getLegendItems()[0]!.color)
  }
  expect(await first('light')).toBe('rgb(109, 40, 217)')
  expect(await first('dark')).toBe('rgb(167, 139, 250)')
})

test('the site search finds a chart topic by the title of its section', async ({ page }) => {
  await page.goto('./components/chart/')
  await page.waitForLoadState('load')
  await page.evaluate(() => customElements.whenDefined('c2-shortcut'))
  await page.keyboard.press('ControlOrMeta+k')
  const palette = page.locator('.search-palette__command')
  await expect(palette).toBeVisible()
  await page.keyboard.type('connect a feed')
  await palette.locator('c2-command-item', { hasText: 'Connect a feed' }).click()
  await expect(page).toHaveURL(/\/components\/chart\/live-data\/#connect-a-feed$/)
})
