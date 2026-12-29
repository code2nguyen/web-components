import { expect, test } from './fixture'

interface Drawn {
  text: string
  left: number
  right: number
  top: number
  bottom: number
}

interface Case {
  size: [number, number]
  attributes?: Record<string, string>
  name?: string
  value?: number
  /** The size it is first drawn at, before it is resized to `size`. */
  from?: [number, number]
  /** A value that comes once it is drawn. */
  later?: number
}

/** Draws each gauge and returns every text its canvas was asked to write in the last frame, in CSS pixels from its middle. */
async function drawn(page: import('@playwright/test').Page, cases: Case[]): Promise<Drawn[][]> {
  return page.evaluate(async (list) => {
    const written = new Map<HTMLCanvasElement, Drawn[]>()
    const { fillText, clearRect } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.clearRect = function (...rect) {
      written.set(this.canvas, [])
      clearRect.apply(this, rect)
    }
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      const matrix = this.getTransform()
      const ratio = this.canvas.width / this.canvas.clientWidth
      const metrics = this.measureText(text)
      const at = matrix.transformPoint({ x, y })
      const [middleX, middleY] = [this.canvas.clientWidth / 2, this.canvas.clientHeight / 2]
      written.get(this.canvas)?.push({
        text,
        left: at.x / ratio - metrics.actualBoundingBoxLeft - middleX,
        right: at.x / ratio + metrics.actualBoundingBoxRight - middleX,
        top: at.y / ratio - metrics.actualBoundingBoxAscent - middleY,
        bottom: at.y / ratio + metrics.actualBoundingBoxDescent - middleY,
      })
      fillText.call(this, text, x, y, ...rest)
    }
    const main = document.querySelector('main')!
    main.replaceChildren()
    const resize = (chart: HTMLElement, [width, height]: [number, number]) => {
      for (const [property, size] of Object.entries({ width, height })) {
        chart.style.setProperty(`--c2-chart--${property}`, `${size}px`)
        chart.style.setProperty(property, `${size}px`, 'important')
      }
    }
    const charts = list.map(({ size, from, attributes = {}, name = 'Services mix', value = 26.2 }) => {
      const chart = document.createElement('c2-gauge-chart') as HTMLElement & { data: unknown; series: unknown }
      for (const [attribute, text] of Object.entries({ 'label-field': 'm', animation: 'none', ...attributes })) chart.setAttribute(attribute, text)
      chart.style.setProperty('--c2-chart--padding', '0px')
      resize(chart, from ?? size)
      chart.series = [{ field: 'v' }]
      chart.data = [{ m: name, v: value }]
      return chart
    })
    const ready = charts.map((chart) => new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true })))
    main.append(...charts)
    await Promise.all(ready)
    list.forEach(({ from, size }, index) => from && resize(charts[index]!, size))
    list.forEach(({ later, name = 'Services mix' }, index) => {
      if (later !== undefined) charts[index]!.data = [{ m: name, v: later }]
    })
    await new Promise((resolve) => setTimeout(resolve, 500))
    Object.assign(CanvasRenderingContext2D.prototype, { fillText, clearRect })
    return charts.map((chart) => written.get(chart.shadowRoot!.querySelector('canvas')!) ?? [])
  }, cases)
}

const overlap = (a: Drawn, b: Drawn): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** Pairs of texts that are drawn over each other. */
const collisions = (texts: Drawn[]): string[] =>
  texts.flatMap((one, index) =>
    texts
      .slice(index + 1)
      .filter((other) => overlap(one, other))
      .map((other) => `${one.text} / ${other.text}`),
  )

/** Texts drawn over the ring, which ECharts draws clockwise, 12px thick, at 75% of the box. Its ticks reach 32px in. */
function overRing(texts: Drawn[], { size, attributes }: Case, depth = 12): string[] {
  const start = Number(attributes?.['start-angle'] ?? 225)
  const sweep = (start - Number(attributes?.['end-angle'] ?? -45) + 360) % 360 || 360
  const middle = (Math.min(...size) / 2) * 0.75 - depth / 2
  const ring = Array.from({ length: sweep + 1 }, (_, degree) => {
    const angle = ((start - degree) * Math.PI) / 180
    return [Math.cos(angle) * middle, -Math.sin(angle) * middle] as const
  })
  return texts
    .filter(({ left, right, top, bottom }) => ring.some(([x, y]) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom)) < depth / 2))
    .map(({ text }) => text)
}

const PERCENT = { 'value-suffix': '%', precision: '1' }
const RING = { ...PERCENT, marks: 'none', 'split-number': '1' }

test('the texts of a gauge never run into each other or its ring, at any size', async ({ page, scenario }) => {
  await scenario('family')
  // `180` to `360` is written the other way round and drawn like `180` to `0`.
  const variants: Record<string, string>[] = [
    { ...PERCENT, 'start-angle': '180', 'end-angle': '360' },
    PERCENT,
    RING,
    { ...PERCENT, max: '40' },
    { 'start-angle': '180', 'end-angle': '0' },
  ]
  const long: Record<string, string>[] = [
    { max: '1200000', 'value-suffix': ' €' },
    { max: '1200000', 'value-suffix': ' €', 'start-angle': '90', 'end-angle': '-270' },
    { max: '1200000', 'value-suffix': ' €', 'start-angle': '260', 'end-angle': '-80', marks: 'none' },
  ]
  const cases: Case[] = [100, 132, 180, 186, 220, 260, 320].flatMap((side) => [
    ...variants.map((attributes): Case => ({ attributes, size: [side + 60, side] })),
    // At 100px a value this long is wider than the ring in the smallest type it is written in.
    ...(side > 100 ? long.map((attributes): Case => ({ attributes, value: 640000, size: [side + 60, side] })) : []),
  ])
  cases.push({ size: [540, 415], value: 640000, attributes: { ...long[0]!, 'start-angle': '180', 'end-angle': '0', marks: 'none' } })
  const all = await drawn(page, cases)
  all.forEach((texts, index) => {
    const { size, attributes } = cases[index]!
    const where = `${JSON.stringify(attributes)} at ${size[1]}px`
    expect(texts.length, where).toBeGreaterThan(0)
    expect(collisions(texts), where).toEqual([])
    expect(overRing(texts, cases[index]!), where).toEqual([])
  })
})

test('a gauge of any shape keeps the lowest and the highest of its scale, and its name', async ({ page, scenario }) => {
  await scenario('family')
  const shapes: [string, string][] = [
    ['225', '-45'],
    ['180', '0'],
    ['180', '360'],
    ['90', '-180'],
    ['0', '-180'],
    ['180', '90'],
    ['260', '-80'],
    ['90', '-269'],
    ['90', '-270'],
  ]
  const cases: Case[] = shapes.flatMap(([start, end]) =>
    [120, 160, 200, 320].flatMap((side) =>
      ['CPU', 'Customer satisfaction'].map((name): Case => ({
        name,
        size: [side + 80, side],
        attributes: { 'start-angle': start, 'end-angle': end, 'value-suffix': '%' },
        value: 68,
      })),
    ),
  )
  const all = await drawn(page, cases)
  all.forEach((texts, index) => {
    const { size, attributes, name } = cases[index]!
    const where = `${name}, ${attributes!['start-angle']} to ${attributes!['end-angle']} at ${size[1]}px`
    const written = texts.map(({ text }) => text)
    expect(collisions(texts), where).toEqual([])
    expect(overRing(texts, cases[index]!), where).toEqual([])
    expect(written, where).toContain('68%')
    expect(written, where).toContain('0%')
    // A closed ring has one place for both, and so has one whose ends all but touch.
    const closed = ['-269', '-270'].includes(attributes!['end-angle']!) || (attributes!['end-angle'] === '-80' && size[1] === 120)
    if (!closed) expect(written, where).toContain('100%')
    // Whole, but on the smallest ones: there it can be cut, or left out where only a few letters would stay.
    const cut = written.find((text) => text.endsWith('...'))
    if (size[1] >= 200) expect(written, where).toContain(name)
    else if (cut) expect(name!.startsWith(cut.slice(0, -3)) && cut.length >= 7, `${where}: ${cut}`).toBe(true)
  })
})

test('a gauge writes its whole scale when it has room, else only the two ends under the ring', async ({ page, scenario }) => {
  await scenario('family')
  const [large, small, names, full, resized, smallFull, shrunk, tiny] = (
    await drawn(page, [
      // Wide enough for the widest font a test machine has.
      { size: [480, 460], attributes: PERCENT },
      { size: [200, 180], attributes: PERCENT },
      { size: [200, 180], attributes: { ...PERCENT, 'label-field': '' } },
      { size: [340, 320], attributes: { 'start-angle': '90', 'end-angle': '-270' }, value: 68 },
      { size: [200, 180], from: [480, 460], attributes: PERCENT },
      { size: [200, 160], attributes: { 'start-angle': '90', 'end-angle': '-270' }, value: 68 },
      { size: [200, 170], attributes: PERCENT, name: 'Health score' },
      { size: [180, 110], attributes: { 'value-suffix': '%' }, name: 'Progress', value: 68 },
    ])
  ).map((texts) => texts.map(({ text }) => text).sort())
  expect(large).toEqual(['0.0%', '100.0%', '20.0%', '26.2%', '40.0%', '60.0%', '80.0%', 'Services mix'])
  expect(small).toEqual(['0.0%', '100.0%', '26.2%', 'Services mix'])
  // Without names, there is no number of the row under the value.
  expect(names).toEqual(['0.0%', '100.0%', '26.2%'])
  // The lowest and the highest share one place on a full circle.
  expect(full).toEqual(['0', '20', '40', '60', '68', '80', 'Services mix'])
  expect(resized).toEqual(small)
  expect(smallFull).toEqual(['0', '68', 'Services mix'])
  // An ordinary name gets smaller before it is cut.
  expect(shrunk).toContain('Health score')
  // With room for one of the two only, the scale says more than the name.
  expect(tiny).toEqual(['0%', '100%', '68%'])
})

test('a gauge draws the ticks of its scale when it has room, and names every row that has one', async ({ page, scenario }) => {
  await scenario('gauge')
  const shown = await page.locator('c2-gauge-chart').evaluate(async (element) => {
    const gauge = element as unknown as HTMLElement & {
      data: unknown
      updateComplete: Promise<unknown>
      buildContext(): Record<string, unknown>
      seriesOption(index: number, context: unknown): { axisTick: { show: boolean }; splitLine: { show: boolean }; title: { show: boolean } }
    }
    gauge.setAttribute('marks', 'show')
    gauge.setAttribute('split-number', '1')
    // The first row has no name.
    gauge.data = [{ value: 10 }, { metric: 'Beta', value: 60 }]
    await gauge.updateComplete
    return [600, 120].map((side) => {
      const { axisTick, splitLine, title } = gauge.seriesOption(0, { ...gauge.buildContext(), width: side, height: side })
      return [axisTick.show, splitLine.show, title.show]
    })
  })
  expect(shown).toEqual([
    [true, true, true],
    [false, false, true],
  ])
})

test('the name of a half gauge stands on one line with the two ends of its scale', async ({ page, scenario }) => {
  await scenario('family')
  const [texts] = await drawn(page, [{ size: [300, 240], attributes: { ...RING, 'start-angle': '180', 'end-angle': '0' }, name: '100' }])
  const [left, name, right] = ['0.0%', '100', '100.0%'].map((text) => texts!.find((drawnText) => drawnText.text === text)!)
  expect(Math.abs(name!.bottom - left!.bottom)).toBeLessThanOrEqual(1)
  expect(Math.abs(name!.bottom - right!.bottom)).toBeLessThanOrEqual(1)
})

test('a gauge with a large axis font, and one with an empty scale, keep their texts apart', async ({ page, scenario }) => {
  await scenario('family')
  await page.addStyleTag({ content: 'c2-gauge-chart[lang] { --c2-chart__axis--font-size: 20px; }' })
  const all = await drawn(page, [
    { size: [240, 176], attributes: { lang: 'en', 'value-suffix': '%' }, name: 'Customer satisfaction' },
    { size: [160, 100], attributes: { lang: 'en', 'value-suffix': '%', 'start-angle': '180', 'end-angle': '0' }, name: 'CPU' },
    { size: [200, 120], attributes: { min: '0', max: '0' }, value: 0 },
  ])
  for (const texts of all) expect(collisions(texts)).toEqual([])
  // The value, and the two ends of the scale.
  expect(all[2]!.filter(({ text }) => text === '0')).toHaveLength(3)
})

test('a narrow gauge keeps a long name, cut, and any gauge a unit on a line of its own', async ({ page, scenario }) => {
  await scenario('family')
  const cases: Case[] = [
    { size: [122, 180], attributes: { 'value-suffix': '%' }, name: 'Customer satisfaction score this year', value: 68 },
    { size: [220, 200], attributes: { 'value-suffix': '\nkm/h' }, name: 'Speed', value: 68 },
  ]
  const [long, unit] = await drawn(page, cases)
  expect(long!.some(({ text }) => /^Custo.*\.\.\.$/.test(text))).toBe(true)
  expect(unit!.map(({ text }) => text).sort()).toEqual(['0 km/h', '100 km/h', '68', 'Speed', 'km/h'])
  for (const [index, texts] of [long!, unit!].entries()) {
    expect(collisions(texts)).toEqual([])
    expect(overRing(texts, cases[index]!)).toEqual([])
  }
})

test('a long name keeps off the ticks, and texts of two lines are placed as tall as they are drawn', async ({ page, scenario }) => {
  await scenario('family')
  const long = 'Average customer satisfaction'
  const ticks: Case[] = [220, 260, 280, 300].flatMap((side) =>
    ['2', '4'].map((splits): Case => ({ size: [side + 60, side], attributes: { 'split-number': splits, 'value-suffix': '%' }, name: long, value: 68 })),
  )
  const lines: Case[] = [
    { size: [162, 122], attributes: { max: '1200000', 'value-suffix': '\nkm/h' }, name: 'Speed', value: 640000 },
    { size: [162, 142], attributes: { 'value-suffix': '%' }, name: 'Customer\nsatisfaction', value: 68 },
    { size: [260, 240], attributes: { 'value-suffix': '%' }, name: 'Customer\nsatisfaction', value: 68 },
  ]
  const all = await drawn(page, [...ticks, ...lines])
  all.forEach((texts, index) => {
    const one = [...ticks, ...lines][index]!
    const written = texts.map(({ text }) => text)
    const where = `${one.name} at ${one.size[1]}px: ${written.join(' | ')}`
    expect(collisions(texts), where).toEqual([])
    expect(overRing(texts, one), where).toEqual([])
    // More labels than the two ends: the ticks are there too.
    const centre = texts.filter(({ text }) => text === '68%' || one.name!.includes(text))
    if (written.filter((text) => /^\d+%$/.test(text)).length > 3) expect(overRing(centre, one, 32), where).toEqual([])
    for (const { bottom } of texts) expect(bottom, where).toBeLessThanOrEqual(one.size[1] / 2)
  })
})

test('the texts of a gauge fit in the font of the page', async ({ page, scenario }) => {
  await scenario('family')
  // Wider than the browser's own sans-serif. ECharts does not write in it, the built-in engine does.
  await page.addStyleTag({ content: 'main { font-family: monospace }' })
  const cases: Case[] = [120, 160, 200, 260].flatMap((side) =>
    ['Customer satisfaction', 'Average customer satisfaction'].map((name): Case => ({ size: [side + 60, side], attributes: PERCENT, name, value: 68 })),
  )
  const all = await drawn(page, cases)
  all.forEach((texts, index) => {
    const where = `${cases[index]!.name} at ${cases[index]!.size[1]}px`
    expect(texts.length, where).toBeGreaterThan(0)
    expect(collisions(texts), where).toEqual([])
    expect(overRing(texts, cases[index]!), where).toEqual([])
  })
})

test('a value past the end of the scale keeps clear of the ring, also when it arrives later', async ({ page, scenario }) => {
  await scenario('family')
  const cases: Case[] = [
    { size: [220, 150], attributes: { max: '9' }, value: 12500, name: 'Orders' },
    { size: [220, 150], attributes: { max: '0' }, value: 12500, name: 'Orders' },
    { size: [220, 150], attributes: { max: '9' }, value: 5, later: 12500, name: 'Orders' },
  ]
  const all = await drawn(page, cases)
  all.forEach((texts, index) => {
    expect(texts.map(({ text }) => text)).toContain('12,500')
    expect(collisions(texts)).toEqual([])
    expect(overRing(texts, cases[index]!)).toEqual([])
  })
})
