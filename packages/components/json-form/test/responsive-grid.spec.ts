import { readFileSync } from 'node:fs'
import type { Locator } from '@playwright/test'
import { test, expect, accessible, props } from '../../../../tests/component-fixture'

// Exercise the copyable examples themselves, including the message fields omitted from the layout.
function example(name: 'Trade' | 'LF') {
  const gallery = readFileSync(new URL('../../../../apps/ui/src/content/gallery/json-form.mdx', import.meta.url), 'utf8')
  return gallery
    .split('label=' + name + '\n')[1]
    .split('```')[0]
    .trim()
}

async function resize(form: Locator, width: number) {
  await form.evaluate((node, pixels) => {
    node.style.width = pixels + 'px'
  }, width)
}

async function tracks(grid: Locator, count: number) {
  await expect.poll(() => grid.evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(count)
}

test('Trade reflows without replacing focused fields, losing edits or firing input on resize', async ({ page, renderScenario }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await renderScenario(example('Trade'))
  const form = page.locator('c2-json-form')
  const grid = form.locator('.grid')
  const title = page.getByRole('textbox', { name: 'Title' })
  const size = form.locator('[data-json-path="/size"]')
  const heading = form.locator('[data-json-path="/title"]')
  await resize(form, 640)
  await tracks(grid, 4)
  expect((await heading.boundingBox())!.width).toBe(314)
  expect((await size.boundingBox())!.width).toBe(151)
  await title.fill('Edited')
  await form.evaluate((node) => {
    for (const type of ['input', 'change']) node.addEventListener(type, () => node.setAttribute('data-edited', 'true'))
  })
  for (const [width, count] of [
    [639, 2],
    [400, 2],
    [399, 1],
    [320, 1],
    [700, 4],
  ]) {
    await resize(form, width)
    await tracks(grid, count)
    await expect(title).toBeFocused()
    await expect(title).toHaveValue('Edited')
    await expect(form).not.toHaveAttribute('data-edited', 'true')
    expect(await grid.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  }
  await title.press('Tab')
  await expect(page.getByRole('textbox', { name: 'Size' })).toBeFocused()
  expect(await form.evaluate((node) => (node as HTMLInputElement).value)).toMatchObject({
    type: 'trade',
    title: 'Edited',
    desk: 'Treasury',
    reference: 'A-20481',
  })
  expect(errors).toEqual([])
})

test('LF uses its own thresholds and preserves nested link data and validation', async ({ page, renderScenario }) => {
  await renderScenario(example('LF'))
  const form = page.locator('c2-json-form')
  const grid = form.locator('.grid')
  for (const [width, count] of [
    [560, 3],
    [559, 2],
    [380, 2],
    [379, 1],
  ]) {
    await resize(form, width)
    await tracks(grid, count)
    // WebKit can round a span across three fractional tracks down by 1/64 CSS pixel.
    expect((await form.locator('c2-details').boundingBox())!.width).toBeCloseTo(width, 1)
  }
  const title = page.getByRole('textbox', { name: 'Title' })
  await title.fill('')
  await title.blur()
  const field = form.locator('[data-json-path="/title"]')
  await expect(field).toHaveAttribute('error-text', 'Fill in this field.')
  await resize(form, 580)
  await tracks(grid, 3)
  await expect(field).toHaveAttribute('error-text', 'Fill in this field.')
  await title.fill('Updated')
  await expect(field).toHaveAttribute('error-text', '')
  expect(await form.evaluate((node) => (node as HTMLInputElement).value)).toMatchObject({
    type: 'LF',
    side: 'Treasury buys',
    link: { label: 'desk’s 5M · 14:49' },
  })
  await accessible(page)
})

test('nested grids measure their own width, clamp spans and clean up when returning to a fixed grid', async ({ page, renderScenario }) => {
  await renderScenario('<c2-json-form></c2-json-form>')
  const form = page.locator('c2-json-form')
  const schema = { type: 'object', properties: { a: { type: 'string' }, b: { type: 'string' }, c: { type: 'string' } } }
  const elements = ['a', 'b', 'c'].map((scope) => ({ type: 'Control', scope }))
  const nested = { type: 'GridLayout', options: { columns: { medium: 2, large: 3 }, span: { large: 2 } }, elements: elements.slice(0, 2) }
  await props(form, { schema, uiSchema: { type: 'GridLayout', options: { columns: { medium: 2, large: 4 } }, elements: [nested, elements[2]] } })
  await resize(form, 720)
  const grids = form.locator('.grid')
  await tracks(grids.first(), 4)
  await tracks(grids.last(), 1)
  await resize(form, 900)
  await tracks(grids.last(), 2)
  await props(form, { uiSchema: { type: 'GridLayout', options: { columns: { medium: 3, large: 6 }, minColumnWidth: 200 }, elements } })
  await resize(form, 640)
  await tracks(grids, 3)
  await resize(form, 630)
  await tracks(grids, 2)
  await props(form, { uiSchema: { type: 'GridLayout', options: { columns: 3 }, elements } })
  await tracks(grids, 3)
  await resize(form, 460)
  await expect
    .poll(() =>
      form
        .locator('c2-form-field')
        .first()
        .evaluate((node) => node.getBoundingClientRect().width),
    )
    .toBeCloseTo(460, 1)
})

test('compact spacing is opt-in and individual fields can override it', async ({ page, renderScenario }) => {
  await renderScenario(example('Trade'))
  const form = page.locator('c2-json-form')
  const title = form.locator('[data-json-path="/title"]')
  const time = form.locator('[data-json-path="/time"]')
  const desk = form.locator('[data-json-path="/desk"]')
  await resize(form, 700)
  await tracks(form.locator('.grid'), 4)
  for (const field of [title, time, desk]) await expect(field).toHaveCSS('height', '52px')
  await page.addStyleTag({ content: 'c2-json-form::part(field-title){--c2-text-field--min-height:40px} c2-json-form{--c2-json-form__grid--column-gap:18px}' })
  await expect(form.locator('.grid')).toHaveCSS('column-gap', '18px')
  await expect(title).toHaveCSS('height', '60px')
  await form.evaluate((node) => node.classList.remove('c2-json-form-compact'))
  await expect(form.locator('.grid')).toHaveCSS('row-gap', '16px')
  await expect(time).toHaveCSS('height', '62px')
})

test('conditional fields reflow in document order and reconnect at the new width', async ({ page, renderScenario }) => {
  await renderScenario('<c2-json-form class="c2-json-form-compact"></c2-json-form>')
  const form = page.locator('c2-json-form')
  await props(form, {
    schema: { type: 'object', properties: { extra: { type: 'boolean' }, note: { type: 'string' }, reference: { type: 'string' } } },
    value: { extra: true, reference: 'A-20481' },
    uiSchema: {
      type: 'GridLayout',
      options: { columns: { medium: 2 } },
      elements: [
        { type: 'Control', scope: 'extra' },
        { type: 'Control', scope: 'note', rule: { effect: 'SHOW', condition: { scope: 'extra', schema: { const: true } } } },
        { type: 'Control', scope: 'reference' },
      ],
    },
  })
  const grid = form.locator('.grid')
  const reference = form.locator('[data-json-path="/reference"]')
  await resize(form, 500)
  await tracks(grid, 2)
  const before = await reference.boundingBox()
  await page.getByRole('checkbox').click()
  await expect(form.locator('[data-json-path="/note"]')).toHaveCount(0)
  expect((await reference.boundingBox())!.y).toBeLessThan(before!.y)
  await form.evaluate((node) => {
    const parent = node.parentElement!
    node.remove()
    node.style.width = '310px'
    parent.append(node)
  })
  await tracks(grid, 1)
  await resize(form, 550)
  await tracks(grid, 2)
  await expect(page.getByRole('textbox', { name: 'Reference' })).toHaveValue('A-20481')
})

test.describe('compact touch controls', () => {
  test.use({ hasTouch: true })
  test('retain a 44px target and no horizontal page overflow', async ({ page, renderScenario }) => {
    await renderScenario(example('Trade'))
    const form = page.locator('c2-json-form')
    await resize(form, 330)
    await expect(form.locator('.grid')).toHaveAttribute('data-size', 'small')
    for (const tag of ['c2-text-field', 'c2-select', 'c2-time-input']) {
      const field = form.locator(tag).first()
      expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    expect(await form.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  })
})
