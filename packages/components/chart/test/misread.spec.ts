import { test, expect } from './fixture'

/** Drawings that said something else than their data. */
interface Subject extends HTMLElement {
  data: unknown
  updateComplete: Promise<boolean>
  adapter: { valueAt(x: number, y: number): { x: number; y: number } | null }
}

test('the colour key of a heatmap has the colours of its cells', async ({ page, scenario }) => {
  await scenario('family')
  await page.evaluate(async () => {
    await import(/* @vite-ignore */ '/packages/components/chart/src/heatmap-chart.ts' as string)
    const chart = document.createElement('c2-heatmap-chart') as unknown as Subject
    chart.id = 'subject'
    for (const [name, value] of Object.entries({ 'x-field': 'x', 'y-field': 'y', 'value-field': 'v' })) chart.setAttribute(name, value)
    chart.style.setProperty('--c2-chart__scale-start--color', 'rgb(1, 2, 3)')
    chart.style.setProperty('--c2-chart__scale-end--color', 'rgb(250, 240, 230)')
    chart.data = [
      { x: 'a', y: 'p', v: 1 },
      { x: 'b', y: 'p', v: 9 },
    ]
    const main = document.querySelector('main')!
    main.replaceChildren(chart)
  })
  const chart = page.locator('#subject')
  await expect(chart).toHaveState('ready')
  const ends = () =>
    chart.locator('.scale-key__gradient').evaluate((element) => {
      const colours = getComputedStyle(element)
        .backgroundImage.match(/rgb\([^)]*\)/g)!
        .map((colour) => colour.match(/\d+/g)!.map(Number)[0]!)
      return [colours[0]! < 20, colours.at(-1)! > 220]
    })
  await expect.poll(ends).toEqual([true, true])
})

for (const [name, attributes, wanted] of [
  ['y-max', { 'y-max': '400' }, [0, 400]],
  ['y-max, horizontal', { 'y-max': '400', orientation: 'horizontal' }, [0, 400]],
  ['y-max, stacked', { 'y-max': '900', stack: 'normal' }, [0, 900]],
  ['y-min', { 'y-min': '-100' }, [-100, null]],
  ['both', { 'y-min': '100', 'y-max': '400' }, [100, 400]],
] as const)
  test(`bars start at zero with ${name} set, unless y-min says otherwise`, async ({ page, scenario }) => {
    await scenario('family')
    await page.evaluate((attributes) => {
      const chart = document.createElement('c2-bar-chart') as unknown as Subject
      chart.id = 'subject'
      for (const [name, value] of Object.entries({ 'label-field': 'k', animation: 'none', ...attributes })) chart.setAttribute(name, value)
      chart.data = [
        { k: 'a', v: 186, w: 80 },
        { k: 'b', v: 305, w: 200 },
      ]
      document.querySelector('main')!.replaceChildren(chart)
    }, attributes)
    const chart = page.locator('#subject')
    await expect(chart).toHaveState('ready')
    const horizontal = 'orientation' in attributes
    const ends = await chart.evaluate((element, horizontal) => {
      const { adapter } = element as unknown as Subject
      const { style } = element.shadowRoot!.querySelector<HTMLElement>('.u-over')!
      const [left, top, width, height] = [style.left, style.top, style.width, style.height].map(parseFloat)
      return horizontal
        ? [adapter.valueAt(left, top)!.y, adapter.valueAt(left + width, top)!.y]
        : [adapter.valueAt(left, top + height)!.y, adapter.valueAt(left, top)!.y]
    }, horizontal)
    expect(ends[0]).toBeCloseTo(wanted[0], 0)
    if (wanted[1] !== null) expect(ends[1]).toBeCloseTo(wanted[1], 0)
    else expect(ends[1]).toBeGreaterThan(305)
  })

test('bars start at zero again once y-min is removed, and on a right axis too', async ({ page, scenario }) => {
  await scenario('family')
  const lows = await page.evaluate(async () => {
    const chart = document.createElement('c2-bar-chart') as unknown as Subject & {
      buildContext(): unknown
      buildOptions(context: unknown): { scales: Record<string, Scale> }
    }
    type Scale = { range(self: unknown, min: number, max: number, key: string): [number, number] }
    for (const [name, value] of Object.entries({ 'label-field': 'k', animation: 'none', 'y-min': '100', 'y-max': '400' })) chart.setAttribute(name, value)
    Object.assign(chart, { series: [{ field: 'v' }, { field: 'w', axis: 'right' }] })
    chart.data = [
      { k: 'a', v: 186, w: 1000 },
      { k: 'b', v: 305, w: 1100 },
    ]
    document.querySelector('main')!.replaceChildren(chart)
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    const low = () => {
      const { y, y2 } = chart.buildOptions(chart.buildContext()).scales
      return [y!.range(undefined, 186, 305, 'y')[0], y2!.range(undefined, 1000, 1100, 'y2')[0]]
    }
    chart.removeAttribute('y-max')
    await chart.updateComplete
    // One bound and no values, then one bound and every value below it.
    const { y } = chart.buildOptions(chart.buildContext()).scales
    const upright = [y!.range(undefined, null as unknown as number, null as unknown as number, 'y'), y!.range(undefined, 10, 20, 'y')]
    chart.setAttribute('y-max', '400')
    chart.removeAttribute('y-min')
    await chart.updateComplete
    const one = low()
    chart.removeAttribute('y-max')
    await chart.updateComplete
    // With its only series hidden, the right axis has no values and must not invent a scale.
    const hidden = chart.buildOptions(chart.buildContext()).scales.y2!.range(undefined, null as unknown as number, null as unknown as number, 'y2')
    return [one, low(), hidden, ...upright]
  })
  expect(lows).toEqual([
    [0, 0],
    [0, 0],
    [null, null],
    [null, null],
    [100, 200],
  ])
})

test('a map keeps its proportions in any box', async ({ page, scenario }) => {
  await scenario('family')
  const shapes = await page.evaluate(async () => {
    await import(/* @vite-ignore */ '/packages/components/chart/src/map-chart.ts' as string)
    const main = document.querySelector('main')!
    const shapes: number[] = []
    for (const [width, height] of [
      [600, 200],
      [300, 400],
    ]) {
      const chart = document.createElement('c2-map-chart') as unknown as Subject & { adapter: { convertToPixel(finder: unknown, place: number[]): number[] } }
      for (const [name, value] of Object.entries({ 'region-field': 'c', 'value-field': 'v', animation: 'none' })) chart.setAttribute(name, value)
      for (const [name, size] of Object.entries({ width, height })) {
        chart.style.setProperty(`--c2-chart--${name}`, `${size}px`)
        chart.style.setProperty(name, `${size}px`, 'important')
      }
      chart.data = [{ c: 'FRA', v: 1 }]
      main.replaceChildren(chart)
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      const [a, b] = [chart.adapter.convertToPixel({ geoIndex: 0 }, [0, 0]), chart.adapter.convertToPixel({ geoIndex: 0 }, [100, 100])]
      if (Math.round(chart.getBoundingClientRect().height) !== height) throw new Error('the box has another size')
      shapes.push(Math.abs((b[0]! - a[0]!) / (b[1]! - a[1]!)))
    }
    return shapes
  })
  for (const shape of shapes) expect(shape).toBeCloseTo(1, 2)
})

test('a gauge marks its value by the end of its arc, or by a mark as long as its ring is thick at any size', async ({ page, scenario }) => {
  await scenario('family')
  const marks = await page.evaluate(async () => {
    const chart = document.createElement('c2-gauge-chart') as unknown as Subject & { progress: string }
    for (const [name, value] of Object.entries({ 'label-field': 'm', animation: 'none', progress: 'none', marks: 'none', legend: 'none' }))
      chart.setAttribute(name, value)
    // The mark measured is the one of the second series: every one of them follows a resize.
    chart.style.setProperty('--c2-chart__series-1--color', 'rgb(0, 0, 255)')
    chart.style.setProperty('--c2-chart__series-2--color', 'rgb(255, 0, 0)')
    Object.assign(chart, { series: [{ field: 'w' }, { field: 'v' }] })
    chart.data = [{ m: 'Score', v: 50, w: 10 }]
    const size = async (height: number) => {
      chart.style.setProperty('--c2-chart--height', `${height}px`)
      chart.style.setProperty('height', `${height}px`, 'important')
      await new Promise((resolve) => setTimeout(resolve, 400))
    }
    /** The mark, in CSS pixels: how long it is and how far its middle is from the middle of the gauge. */
    const red = () => {
      const canvas = chart.shadowRoot!.querySelector('canvas')!
      const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      const rows: number[] = []
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const at = (y * width + x) * 4
          if (data[at]! > 200 && data[at + 1]! < 60 && data[at + 2]! < 60 && data[at + 3]! > 200) {
            rows.push(y)
            break
          }
        }
      const ratio = canvas.width / canvas.clientWidth
      const box = { width: width / ratio, height: height / ratio }
      return {
        length: rows.length / ratio,
        middle: box.height / 2 - (rows[0]! + rows.at(-1)! + 1) / 2 / ratio,
        ring: (Math.min(box.width, box.height) / 2) * 0.75 - 6,
      }
    }
    document.querySelector('main')!.replaceChildren(chart)
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    const found = []
    for (const height of [180, 320, 640]) {
      const resized = size(height)
      // Every frame of the resize counts: the gauge is never drawn at its new size with the mark in its old place.
      for (let frame = 0; frame < 12; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        found.push(red())
      }
      await resized
      found.push(red())
    }
    return found
  })
  for (const { length, middle, ring } of marks) {
    expect(length).toBeGreaterThanOrEqual(12)
    expect(length).toBeLessThanOrEqual(16)
    expect(Math.abs(middle - ring)).toBeLessThanOrEqual(1)
  }
})

test('a gauge with its arc draws no pointer', async ({ page, scenario }) => {
  await scenario('gauge')
  const shown = await page.locator('c2-gauge-chart').evaluate((element) => {
    const gauge = element as unknown as {
      pointer: string
      buildContext(): unknown
      seriesOption(index: number, context: unknown): { pointer: { show: boolean } }
    }
    gauge.pointer = 'show'
    return gauge.seriesOption(0, gauge.buildContext()).pointer.show
  })
  expect(shown).toBe(false)
})

test('a map zoomed in a tall box fills the box', async ({ page, scenario }) => {
  await scenario('family')
  const drawn = await page.evaluate(async () => {
    await import(/* @vite-ignore */ '/packages/components/chart/src/map-chart.ts' as string)
    const chart = document.createElement('c2-map-chart') as unknown as Subject & { zoomIn(): void }
    for (const [name, value] of Object.entries({ 'region-field': 'c', 'value-field': 'v', animation: 'none', roam: 'zoom', legend: 'none' }))
      chart.setAttribute(name, value)
    for (const [name, size] of Object.entries({ width: 300, height: 400 })) {
      chart.style.setProperty(`--c2-chart--${name}`, `${size}px`)
      chart.style.setProperty(name, `${size}px`, 'important')
    }
    // Every country in one strong colour.
    chart.style.setProperty('--c2-chart__region--background-color', 'rgb(255, 0, 0)')
    chart.data = [{ c: 'FRA', v: 1 }]
    document.querySelector('main')!.replaceChildren(chart)
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    /** Rows of the canvas with something of the map on them, in percent. */
    const rows = () => {
      const canvas = chart.shadowRoot!.querySelector('canvas')!
      const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let count = 0
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const at = (y * width + x) * 4
          if (data[at + 3]! > 200 && data[at]! + data[at + 1]! + data[at + 2]! < 720) {
            count++
            break
          }
        }
      return Math.round((100 * count) / height)
    }
    const settle = () => new Promise((resolve) => setTimeout(resolve, 600))
    await settle()
    const before = rows()
    for (let step = 0; step < 3; step++) {
      chart.zoomIn()
      await settle()
    }
    return { before, after: rows() }
  })
  expect(drawn.before).toBeLessThan(60)
  expect(drawn.after).toBeGreaterThan(90)
})

test('a map is dragged from anywhere in its box', async ({ page, scenario }) => {
  await scenario('family')
  await page.evaluate(async () => {
    await import(/* @vite-ignore */ '/packages/components/chart/src/map-chart.ts' as string)
    const chart = document.createElement('c2-map-chart') as unknown as Subject
    chart.id = 'subject'
    for (const [name, value] of Object.entries({ 'region-field': 'c', 'value-field': 'v', animation: 'none', roam: 'pan', legend: 'none' }))
      chart.setAttribute(name, value)
    for (const [name, size] of Object.entries({ width: 700, height: 200 })) {
      chart.style.setProperty(`--c2-chart--${name}`, `${size}px`)
      chart.style.setProperty(name, `${size}px`, 'important')
    }
    chart.data = [{ c: 'FRA', v: 1 }]
    document.querySelector('main')!.replaceChildren(chart)
  })
  const chart = page.locator('#subject')
  await expect(chart).toHaveState('ready')
  const place = () =>
    chart.evaluate((element) => {
      const { adapter } = element as unknown as { adapter: { convertToPixel(finder: unknown, place: number[]): number[] } }
      return Math.round(adapter.convertToPixel({ geoIndex: 0 }, [0, 0])[0]!)
    })
  const before = await place()
  const box = (await chart.boundingBox())!
  // The map is about 400px wide: this is the empty band at its left.
  await page.mouse.move(box.x + 40, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 100, box.y + 100, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => (await place()) - before).toBeGreaterThan(40)
})

test('a map tells what part of the world it shows, in a box wider or taller than the map', async ({ page, scenario }) => {
  await scenario('family')
  const bounds = await page.evaluate(async () => {
    await import(/* @vite-ignore */ '/packages/components/chart/src/map-chart.ts' as string)
    const found: number[][] = []
    for (const [width, height, steps] of [
      [700, 200, 1],
      [300, 400, 2],
      [400, 200, 5],
    ] as const) {
      const chart = document.createElement('c2-map-chart') as unknown as Subject & { zoomIn(): void }
      for (const [name, value] of Object.entries({ 'region-field': 'c', 'value-field': 'v', animation: 'none', roam: 'zoom', legend: 'none' }))
        chart.setAttribute(name, value)
      for (const [name, size] of Object.entries({ width, height })) {
        chart.style.setProperty(`--c2-chart--${name}`, `${size}px`)
        chart.style.setProperty(name, `${size}px`, 'important')
      }
      chart.data = [{ c: 'FRA', v: 1 }]
      document.querySelector('main')!.replaceChildren(chart)
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      let last: number[] = []
      chart.addEventListener('view-change', (event) => (last = (event as CustomEvent<{ bounds: number[] }>).detail.bounds))
      for (let step = 0; step < steps; step++) {
        chart.zoomIn()
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
      found.push(last)
    }
    return found
  })
  const [wide, tall, close] = bounds
  // Every longitude is on the map in a wide box, and every latitude in a tall one.
  expect([wide![0], wide![2]]).toEqual([-180, 180])
  expect(wide![1]).toBeGreaterThan(-90)
  expect([tall![1], tall![3]]).toEqual([-90, 90])
  expect(tall![2]! - tall![0]!).toBeGreaterThan(60)
  // Zoomed far in, a small box around the middle of the map.
  expect(close![0]).toBeLessThan(0)
  expect(close![2]).toBeGreaterThan(0)
  expect(close![2]! - close![0]!).toBeLessThan(90)
})

test('the part of the world a map shows never leaves the map, whatever its projection', async ({ page, scenario }) => {
  await scenario('family')
  const bounds = await page.evaluate(async () => {
    const { visibleDegrees } = (await import(/* @vite-ignore */ '/packages/components/chart/src/map-projection.ts' as string)) as {
      visibleDegrees(name: string, box: number[]): number[] | null
    }
    // Far larger than any map, which d3 draws around (480, 250).
    const all = [-1000, -1500, 2000, 2000]
    const world = Object.fromEntries(
      ['equal-earth', 'natural-earth', 'equirectangular', 'mercator', 'albers-usa'].map((name) => [name, visibleDegrees(name, all)]),
    )
    // The insets as d3 places them, with the sliver of the other states' plane around them.
    const inset = ([left, top, right, bottom]: number[]) =>
      visibleDegrees('albers-usa', [480 + left! * 1070, 250 + top! * 1070, 480 + right! * 1070, 250 + bottom! * 1070])
    return {
      world,
      alaska: inset([-0.425, 0.12, -0.214, 0.234]),
      hawaii: inset([-0.214, 0.166, -0.115, 0.234]),
      southwest: visibleDegrees('albers-usa', [80, 315, 400, 482]),
      nothing: visibleDegrees('equal-earth', [5000, 5000, 6000, 6000]),
    }
  })
  for (const name of ['equal-earth', 'natural-earth', 'equirectangular']) expect(bounds.world[name], name).toEqual([-180, -90, 180, 90])
  expect(bounds.world.mercator).toEqual([-180, -85.05, 180, 85.05])
  // The states but Alaska and Hawaii, which are in insets.
  const [west, south, east, north] = bounds.world['albers-usa']!
  expect(west).toBeLessThan(-124)
  expect(south).toBeLessThan(26)
  expect(east).toBeGreaterThan(-68)
  expect(east).toBeLessThanOrEqual(-60)
  expect(north).toBeGreaterThan(48)
  expect(north).toBeLessThanOrEqual(52)
  expect(bounds.alaska![1]).toBeGreaterThan(45)
  expect(bounds.alaska![3]).toBeGreaterThan(65)
  // Mostly the south-west, with a part of both insets.
  expect(bounds.southwest![0]).toBeGreaterThan(-125)
  expect(bounds.southwest![2]).toBeLessThan(-100)
  expect(bounds.hawaii![2]).toBeLessThan(-150)
  expect(bounds.hawaii![3]).toBeLessThan(26)
  expect(bounds.nothing).toBeNull()
})
