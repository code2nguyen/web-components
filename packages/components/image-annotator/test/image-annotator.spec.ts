import { test, expect, accessible, props, watch, leavesAfterPress } from '../../../../tests/component-fixture'
import type { Locator, Page } from '@playwright/test'

type Shape = { id: string; type: string; x: number; y: number; w: number; h: number; text?: string; n?: number; color: string; stroke: number }
const annotator = (page: Page) => page.locator('c2-image-annotator')
const shapes = (locator: Locator) => locator.evaluate((element) => (element as HTMLElement & { shapes: Shape[] }).shapes)
const overlay = (locator: Locator) => locator.locator('svg.overlay')
const events = async (locator: Locator) => JSON.parse((await locator.getAttribute('data-events')) ?? '[]')
const tool = (locator: Locator, name: string) => locator.locator(`[data-tool="${name}"]`)

/** Renders an annotator on the 400 × 200 test image, shown at `width` pixels, and waits for it to load. */
async function open(page: Page, renderScenario: (html: string) => Promise<void>, attributes = '', width = 400) {
  await renderScenario(`<c2-image-annotator style="width: ${width}px" ${attributes}></c2-image-annotator>`)
  await annotator(page).evaluate((element) => ((element as HTMLElement & { src: string }).src = (window as unknown as { testImage(): string }).testImage()))
  await expect(overlay(annotator(page))).toBeVisible()
}

test('crossorigin initializes crossOrigin and property changes reach the image', async ({ page, renderScenario }) => {
  await open(page, renderScenario, 'crossorigin="anonymous"')
  const host = annotator(page)
  await expect(host).toHaveJSProperty('crossOrigin', 'anonymous')
  await expect(host.locator('img')).toHaveAttribute('crossorigin', 'anonymous')
  await props(host, { crossOrigin: 'use-credentials' })
  await expect(host.locator('img')).toHaveAttribute('crossorigin', 'use-credentials')
})

/** Drags across the stage between two points given in displayed pixels from its top left. */
async function drag(page: Page, from: [number, number], to: [number, number], shift = false) {
  const box = (await overlay(annotator(page)).boundingBox())!
  await page.mouse.move(box.x + from[0], box.y + from[1])
  await page.mouse.down()
  if (shift) await page.keyboard.down('Shift')
  await page.mouse.move(box.x + (from[0] + to[0]) / 2, box.y + (from[1] + to[1]) / 2, { steps: 3 })
  await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 3 })
  await page.mouse.up()
  if (shift) await page.keyboard.up('Shift')
}

test('draws a rectangle in image pixels at any display size, names everything, and passes axe', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '', 200)
  await watch(annotator(page), 'annotation-change')
  await expect(tool(annotator(page), 'arrow')).toHaveAttribute('selected', '')
  await tool(annotator(page), 'rect').click()
  // Shown at half size: 50 displayed pixels are 100 image pixels.
  await drag(page, [20, 20], [70, 60])
  const [rect] = await shapes(annotator(page))
  expect(rect).toMatchObject({ type: 'rect', x: 40, y: 40, w: 100, h: 80, color: '#e11d48', stroke: 4 })
  expect((await events(annotator(page)))[0].shapes).toHaveLength(1)
  await expect(annotator(page).locator('[role="status"]')).toHaveText('Rectangle added')
  await expect(annotator(page).locator('g.shape')).toHaveAttribute('aria-label', 'Rectangle 1 of 1')
  await expect(annotator(page)).toHaveHostAria('role', 'group')
  await expect(annotator(page).locator('[role="toolbar"]')).toHaveAttribute('aria-label', 'Annotation tools')
  await accessible(page)
})

test('arrows snap with Shift; numbers count up; text is typed in place and an empty text is dropped', async ({ page, renderScenario }) => {
  await open(page, renderScenario)
  await drag(page, [100, 100], [200, 110], true)
  const [arrow] = await shapes(annotator(page))
  expect(arrow.type).toBe('arrow')
  expect(Math.round(arrow.h)).toBe(0)
  await tool(annotator(page), 'number').click()
  await overlay(annotator(page)).click({ position: { x: 50, y: 50 } })
  await overlay(annotator(page)).click({ position: { x: 80, y: 50 } })
  expect((await shapes(annotator(page))).filter((shape) => shape.type === 'number').map((shape) => shape.n)).toEqual([1, 2])
  await tool(annotator(page), 'text').click()
  await overlay(annotator(page)).click({ position: { x: 20, y: 150 } })
  await expect(annotator(page).locator('.text-editor')).toBeFocused()
  await page.keyboard.type('Wrong total')
  await page.keyboard.press('Enter')
  const text = (await shapes(annotator(page))).find((shape) => shape.type === 'text')!
  expect(text).toMatchObject({ text: 'Wrong total', x: 20, y: 150 })
  await expect(annotator(page).locator('text.label')).toHaveText('Wrong total')
  await overlay(annotator(page)).click({ position: { x: 300, y: 150 } })
  await page.keyboard.press('Escape')
  expect((await shapes(annotator(page))).filter((shape) => shape.type === 'text')).toHaveLength(1)
})

test('select moves and resizes a shape, Delete removes it, and undo and redo walk back and forth', async ({ page, renderScenario }) => {
  await open(page, renderScenario, `tool="select" shapes='[{"id":"a","type":"rect","x":50,"y":50,"w":100,"h":50,"color":"#e11d48","stroke":4}]'`)
  await drag(page, [100, 75], [130, 95])
  expect((await shapes(annotator(page)))[0]).toMatchObject({ x: 80, y: 70, w: 100, h: 50 })
  // The bottom-right handle.
  await drag(page, [180, 120], [220, 140])
  expect((await shapes(annotator(page)))[0]).toMatchObject({ x: 80, y: 70, w: 140, h: 70 })
  await page.keyboard.press('Delete')
  expect(await shapes(annotator(page))).toHaveLength(0)
  await page.keyboard.press('Control+z')
  expect((await shapes(annotator(page)))[0]).toMatchObject({ w: 140 })
  await annotator(page).locator('c2-icon-button[aria-label="Undo"]').click()
  expect((await shapes(annotator(page)))[0]).toMatchObject({ x: 80, w: 100 })
  await annotator(page).locator('c2-icon-button[aria-label="Undo"]').click()
  expect((await shapes(annotator(page)))[0]).toMatchObject({ x: 50 })
  await page.keyboard.press('Control+Shift+z')
  expect((await shapes(annotator(page)))[0]).toMatchObject({ x: 80, w: 100 })
})

test('from the keyboard: Enter adds a shape in the middle, Tab reaches it, arrows nudge it and Delete removes it', async ({ page, renderScenario }) => {
  await open(page, renderScenario)
  await tool(annotator(page), 'ellipse').click()
  await annotator(page).locator('.stage').focus()
  await page.keyboard.press('Enter')
  const [ellipse] = await shapes(annotator(page))
  expect(ellipse).toMatchObject({ type: 'ellipse', w: 40, h: 20 })
  await tool(annotator(page), 'select').click()
  await annotator(page).locator('.stage').focus()
  await page.keyboard.press('Tab')
  await expect(annotator(page).locator('g.shape')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  expect((await shapes(annotator(page)))[0]).toMatchObject({ x: ellipse.x + 1, y: ellipse.y + 10 })
  await page.keyboard.press('Delete')
  expect(await shapes(annotator(page))).toHaveLength(0)
  await expect(annotator(page).locator('[role="status"]')).toHaveText('Ellipse deleted')
})

test('the export flattens the shapes at full size: redaction is solid, blur is pixelated, strokes are drawn', async ({ page, renderScenario }) => {
  await open(
    page,
    renderScenario,
    `shapes='[{"id":"r","type":"redact","x":0,"y":20,"w":200,"h":30,"color":"#e11d48","stroke":4},{"id":"b","type":"blur","x":200,"y":100,"w":100,"h":100,"color":"#e11d48","stroke":4},{"id":"l","type":"line","x":10,"y":150,"w":150,"h":0,"color":"#16a34a","stroke":6}]'`,
    200,
  )
  const pixels = await annotator(page).evaluate(async (element) => {
    const canvas = await (element as HTMLElement & { toCanvas(): Promise<HTMLCanvasElement> }).toCanvas()
    const context = canvas.getContext('2d')!
    const at = (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data.slice(0, 3)]
    return { size: [canvas.width, canvas.height], redacted: at(60, 35), outside: at(60, 100), line: at(80, 150), blur: at(250, 150) }
  })
  expect(pixels.size).toEqual([400, 200])
  expect(pixels.redacted).toEqual([0, 0, 0])
  expect(pixels.outside).toEqual([255, 255, 255])
  expect(pixels.line).toEqual([22, 163, 74])
  // The blue half is still blue under the pixelation (no edge nearby).
  expect(pixels.blur).toEqual([51, 102, 204])
  const url = await annotator(page).evaluate((element) => (element as HTMLElement & { toDataURL(): Promise<string> }).toDataURL())
  expect(url.startsWith('data:image/png;base64,')).toBe(true)
})

test('a cross-origin image without CORS cannot be exported, and says why', async ({ page, renderScenario }) => {
  const port = Number(process.env.C2N_TEST_PORT) || 4175
  await renderScenario(`<c2-image-annotator src="http://localhost:${port}/packages/components/chat-message/emotion.png"></c2-image-annotator>`)
  await expect(overlay(annotator(page))).toBeVisible()
  await watch(annotator(page), 'annotator-error')
  const message = await annotator(page).evaluate((element) =>
    (element as HTMLElement & { toBlob(): Promise<Blob> })
      .toBlob()
      .then(() => 'exported')
      .catch((error: Error) => error.name),
  )
  expect(message).toBe('SecurityError')
  await expect.poll(async () => (await events(annotator(page))).length).toBe(1)
})

test('readonly shows the shapes with no toolbar or editing; its text follows the language', async ({ page, renderScenario }) => {
  await open(page, renderScenario, `readonly shapes='[{"id":"n","type":"number","x":50,"y":50,"w":0,"h":0,"n":1,"color":"#e11d48","stroke":4}]'`)
  await expect(annotator(page).locator('[role="toolbar"]')).toHaveCount(0)
  await expect(annotator(page).locator('g.shape text')).toHaveText('1')
  await drag(page, [10, 10], [60, 60])
  expect(await shapes(annotator(page))).toHaveLength(1)

  await renderScenario(`<div lang="fr"><c2-image-annotator></c2-image-annotator></div>`)
  await expect(annotator(page).locator('[role="toolbar"]')).toHaveAttribute('aria-label', "Outils d'annotation")
  await expect(tool(annotator(page), 'redact')).toHaveAttribute('aria-label', 'Masquer')
  await props(annotator(page), { readOnly: true })
  await expect(annotator(page)).toHaveHostAria('aria-label', 'Image annotée')
})

test('regressions: clicking away keeps typed text, a text is one undo step, a blur never uncovers a redaction', async ({ page, renderScenario }) => {
  await open(page, renderScenario)
  await tool(annotator(page), 'text').click()
  await overlay(annotator(page)).click({ position: { x: 20, y: 150 } })
  await page.keyboard.type('Wrong total')
  // Finish by clicking elsewhere on the image.
  await overlay(annotator(page)).click({ position: { x: 300, y: 50 } })
  const texts = () => shapes(annotator(page)).then((list) => list.filter((shape) => shape.type === 'text').map((shape) => shape.text))
  await expect.poll(texts).toContain('Wrong total')
  // The click also placed a new text box; Escape drops it without a trace.
  await page.keyboard.press('Escape')
  await expect.poll(texts).toEqual(['Wrong total'])
  await page.keyboard.press('Control+z')
  expect(await shapes(annotator(page))).toEqual([])

  // A blur drawn after a redaction, over it: the redacted pixels stay black.
  await props(annotator(page), {
    shapes: [
      { id: 'r', type: 'redact', x: 0, y: 20, w: 200, h: 30, color: '#000000', stroke: 4 },
      { id: 'b', type: 'blur', x: 0, y: 0, w: 220, h: 80, color: '#e11d48', stroke: 4 },
    ],
  })
  const pixel = await annotator(page).evaluate(async (element) => {
    const canvas = await (element as HTMLElement & { toCanvas(): Promise<HTMLCanvasElement> }).toCanvas()
    return [...canvas.getContext('2d')!.getImageData(60, 35, 1, 1).data.slice(0, 3)]
  })
  expect(pixel).toEqual([0, 0, 0])
  await expect(annotator(page).locator('g.shape').last()).toHaveAttribute('data-id', 'r')
})

test('toolbar buttons and groups have parts and leave no space when hidden', async ({ page, renderScenario }) => {
  // Wide enough for the toolbar to stay on one line, so the distances below are horizontal.
  await open(page, renderScenario, '', 800)
  const element = annotator(page)
  const toolbar = element.getByRole('toolbar')
  const arrow = tool(element, 'arrow')
  const blur = tool(element, 'blur')
  const redact = tool(element, 'redact')
  const colors = element.getByRole('radiogroup', { name: 'Colour' })
  const strokes = element.getByRole('radiogroup', { name: 'Stroke width' })
  const undo = element.getByRole('button', { name: 'Undo' })
  for (const control of [arrow, blur, redact, colors, strokes, undo]) await expect(control).toBeVisible()
  const arrowX = (await arrow.boundingBox())!.x
  const colorsX = (await colors.boundingBox())!.x

  await page.addStyleTag({ content: 'c2-image-annotator::part(blur-button), c2-image-annotator::part(redact-button) { display: none }' })
  await expect(blur).toBeHidden()
  await expect(redact).toBeHidden()
  await expect(arrow).toBeVisible()
  expect((await arrow.boundingBox())!.x).toBeCloseTo(arrowX, 1)
  // The swatches move left by the two 32px buttons and their 2px gaps: no column is kept.
  await expect.poll(async () => (await colors.boundingBox())!.x).toBeCloseTo(colorsX - 68, 1)

  await page.addStyleTag({
    content: ['tool-button', 'colors', 'strokes', 'separator', 'undo-button', 'redo-button']
      .map((part) => `c2-image-annotator::part(${part}) { display: none }`)
      .join('\n'),
  })
  for (const control of [arrow, colors, strokes, undo]) await expect(control).toBeHidden()
  await expect(toolbar.locator('.separator').first()).toBeHidden()
  // Nothing but the toolbar's own padding and border is left.
  await expect.poll(async () => (await toolbar.boundingBox())!.height).toBeLessThanOrEqual(12)
})

/** The black part of an image, in shares of its size. */
const blackPart = (page: Page, source: string) =>
  page.evaluate(async (src) => {
    const image = new Image()
    image.src = src
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    const at = { x: [] as number[], y: [] as number[] }
    // Below the line of black text of the test image.
    for (let y = Math.ceil(image.height * 0.4); y < image.height; y++)
      for (let x = 0; x < image.width; x++) {
        const index = (y * image.width + x) * 4
        if (data[index] + data[index + 1] + data[index + 2] < 30 && data[index + 3] === 255) {
          at.x.push(x / image.width)
          at.y.push(y / image.height)
        }
      }
    const range = (list: number[]) => [list.reduce((a, b) => Math.min(a, b), 1), list.reduce((a, b) => Math.max(a, b), 0)]
    return [...range(at.x), ...range(at.y)]
  }, source)

for (const [name, style] of [
  ['in a box wider than the image', ''],
  ['stretched to its box', 'c2-image-annotator::part(image) { width: 100% }'],
  ['kept low', 'c2-image-annotator::part(image) { max-height: 120px }'],
]) {
  test(`a redaction is saved where it shows: ${name}`, async ({ page, renderScenario }) => {
    await open(page, renderScenario, '', 700)
    if (style) await page.addStyleTag({ content: style })
    const host = annotator(page)
    const image = (await host.locator('img').boundingBox())!
    await tool(host, 'redact').click()
    // Drawn over the picture, from its middle to three quarters of it.
    await page.mouse.move(image.x + image.width * 0.5, image.y + image.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(image.x + image.width * 0.75, image.y + image.height * 0.75, { steps: 4 })
    await page.mouse.up()
    await expect(host.locator('g.shape')).toHaveCount(1)

    const saved = await blackPart(page, await host.evaluate((element) => (element as HTMLElement & { toDataURL(): Promise<string> }).toDataURL()))
    ;[0.5, 0.75, 0.5, 0.75].forEach((share, index) => expect(Math.abs(saved[index] - share)).toBeLessThan(0.02))
    const mark = (await host.locator('g.shape > :first-child').boundingBox())!
    expect(Math.abs(mark.x - (image.x + image.width * 0.5))).toBeLessThan(2)
    expect(Math.abs(mark.width - image.width * 0.25)).toBeLessThan(2)
  })
}

test('an image narrower than its box stands in the middle, and its card beside the mark', async ({ page, renderScenario }) => {
  await renderScenario('<c2-image-annotator style="width: 700px" readonly selectable active="a"><span slot="detail">Wrong total</span></c2-image-annotator>')
  const host = annotator(page)
  await host.evaluate((element) => ((element as HTMLElement & { src: string }).src = (window as unknown as { testImage(): string }).testImage()))
  await props(host, { shapes: [{ id: 'a', type: 'rect', x: 40, y: 40, w: 100, h: 60, color: '#e11d48', stroke: 4 }] })
  const box = (await host.boundingBox())!
  const image = (await host.locator('img').boundingBox())!
  expect(Math.abs(image.x - box.x - (box.x + box.width - image.x - image.width))).toBeLessThan(2)
  const detail = host.locator('.detail')
  await expect(detail).toBeVisible()
  // 8px (the default offset) from the right edge of the mark.
  expect(Math.abs((await detail.boundingBox())!.x - (image.x + 140 + 8))).toBeLessThan(2)
})

test('beside an image narrower than its box, a press clears the choice and a drag starts at the edge', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '', 700)
  const host = annotator(page)
  const image = (await host.locator('img').boundingBox())!
  // A bar over the left edge of the picture, begun in the empty part of the stage.
  await tool(host, 'redact').click()
  await page.mouse.move(image.x - 40, image.y + 20)
  await page.mouse.down()
  await page.mouse.move(image.x + 100, image.y + 60, { steps: 4 })
  await page.mouse.up()
  await expect.poll(() => shapes(host)).toMatchObject([{ type: 'redact', x: 0, y: 20, w: 100, h: 40 }])
  await tool(host, 'number').click()
  await page.mouse.click(image.x - 40, image.y + 100)
  expect(await shapes(host)).toHaveLength(1)
  // A click whose hand shakes, all of it beside the picture, leaves nothing behind.
  await tool(host, 'arrow').click()
  await page.mouse.move(image.x - 40, image.y + 100)
  await page.mouse.down()
  await page.mouse.move(image.x - 44, image.y + 100, { steps: 2 })
  await page.mouse.up()
  expect(await shapes(host)).toHaveLength(1)
  await tool(host, 'select').click()
  await page.mouse.click(image.x + 50, image.y + 40)
  await expect(host).toHaveJSProperty('active', (await shapes(host))[0].id)
  await page.mouse.click(image.x - 40, image.y + 100)
  await expect(host).toHaveJSProperty('active', null)
})

test('the card of a shape takes the room beside a narrow image, and stays in the box', async ({ page, renderScenario }) => {
  await renderScenario('<c2-image-annotator style="width: 700px" readonly selectable active="a"><span slot="detail">Wrong total</span></c2-image-annotator>')
  await page.addStyleTag({ content: 'c2-image-annotator::part(image) { width: 160px }' })
  const host = annotator(page)
  await host.evaluate((element) => ((element as HTMLElement & { src: string }).src = (window as unknown as { testImage(): string }).testImage()))
  // 60px of the 160 are free on its right, and 270 more beside the image.
  await props(host, { shapes: [{ id: 'a', type: 'rect', x: 100, y: 40, w: 150, h: 60, color: '#e11d48', stroke: 4 }] })
  await expect(host.locator('.detail')).toHaveCSS('width', '260px')
  await host.evaluate((element) => (element.style.width = '300px'))
  const [box, card] = [(await host.boundingBox())!, (await host.locator('.detail').boundingBox())!]
  expect(card.x + card.width).toBeLessThanOrEqual(box.x + box.width + 1)
})

test('a mark that leaves a narrow image is cut at its edge, as in the saved picture; a finger scrolls over a read-only one', async ({
  page,
  renderScenario,
}) => {
  await open(page, renderScenario, '', 700)
  const host = annotator(page)
  await props(host, { shapes: [{ id: 'a', type: 'redact', x: 350, y: 120, w: 150, h: 40, color: '#000000', stroke: 4 }] })
  await expect(host.locator('g.shape')).toHaveCount(1)
  const image = (await host.locator('img').boundingBox())!
  const shot = async (x: number) => {
    const picture = (await page.screenshot({ clip: { x: image.x + x, y: image.y + 130, width: 20, height: 20 } })).toString('base64')
    return blackPart(page, `data:image/png;base64,${picture}`)
  }
  expect((await shot(370))[1]).toBeGreaterThan(0.9)
  // Nothing black in the margin.
  expect((await shot(430))[1]).toBe(0)
  await expect(host.locator('.stage')).toHaveCSS('touch-action', 'none')
  await props(host, { readOnly: true })
  await expect(host.locator('.stage')).toHaveCSS('touch-action', 'auto')
})

test('a resize and a Shift drag stop at the edge of a narrow image', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '', 700)
  const host = annotator(page)
  await tool(host, 'rect').click()
  await drag(page, [350, 10], [390, 190], true)
  await expect.poll(() => shapes(host)).toMatchObject([{ x: 350, y: 10, w: 50, h: 50 }])
  await tool(host, 'select').click()
  // By the half of the handle that stands beside the image.
  await drag(page, [403, 62], [470, 90])
  await expect.poll(() => shapes(host)).toMatchObject([{ x: 350, y: 10, w: 50, h: 80 }])
})

test('it works inside an element of the page with any class or data, and a scroll over a review keeps the choice', async ({ page, renderScenario }) => {
  await renderScenario('<div class="text-editor" data-id="note" data-handle="1"><c2-image-annotator style="width: 400px"></c2-image-annotator></div>')
  const host = annotator(page)
  await host.evaluate((element) => ((element as HTMLElement & { src: string }).src = (window as unknown as { testImage(): string }).testImage()))
  await expect(overlay(host)).toBeVisible()
  await tool(host, 'rect').click()
  await drag(page, [20, 20], [120, 80])
  await expect.poll(() => shapes(host)).toHaveLength(1)
  const [{ id }] = await shapes(host)
  await props(host, { readOnly: true, selectable: true, active: id })
  // The press of a finger that goes on to scroll: the browser takes it away, and there is no click.
  await host.locator('.stage').evaluate((stage) => {
    const init = { bubbles: true, composed: true, pointerType: 'touch', pointerId: 7 }
    stage.dispatchEvent(new PointerEvent('pointerdown', init))
    stage.dispatchEvent(new PointerEvent('pointercancel', init))
  })
  await expect(host).toHaveJSProperty('active', id)
  await overlay(host).click({ position: { x: 300, y: 150 } })
  await expect(host).toHaveJSProperty('active', null)
  await overlay(host).click({ position: { x: 60, y: 50 } })
  await expect(host).toHaveJSProperty('active', id)
})

test('a line drawn with Shift straight down or to the left keeps its length', async ({ page, renderScenario }) => {
  await open(page, renderScenario)
  const host = annotator(page)
  await tool(host, 'arrow').click()
  await drag(page, [300, 40], [302, 160], true)
  await drag(page, [300, 100], [100, 102], true)
  await expect.poll(() => shapes(host)).toHaveLength(2)
  const [down, left] = await shapes(host)
  expect([down.w, Math.round(down.h)]).toEqual([0, 120])
  expect([Math.round(left.w), Math.abs(left.h)]).toEqual([-200, 0])
})

test('a press that slips off a shape in a review still chooses it', async ({ page, renderScenario }) => {
  await open(page, renderScenario, 'readonly selectable')
  const host = annotator(page)
  await props(host, { shapes: [{ id: 'pin', type: 'number', x: 200, y: 100, w: 0, h: 0, n: 1, color: '#e11d48', stroke: 4 }] })
  await watch(host, 'shape-select')
  const box = (await overlay(host).boundingBox())!
  await page.mouse.move(box.x + 200, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 280, box.y + 150, { steps: 3 })
  await page.mouse.up()
  await expect(host).toHaveJSProperty('active', 'pin')
  expect(await events(host)).toHaveLength(1)
})

test('Tab and Shift+Tab leave the picture after a click on it', async ({ page, renderScenario, tab }) => {
  await open(page, renderScenario)
  await tool(annotator(page), 'select').click()
  await leavesAfterPress(annotator(page).locator('.stage'), overlay(annotator(page)), tab)
})
