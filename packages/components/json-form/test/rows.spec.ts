import { readFileSync } from 'node:fs'
import { test, expect, props, accessible } from '../../../../tests/component-fixture'
import { validateSchema } from '../src/validate'

function example(name: 'Table' | 'Chart') {
  const gallery = readFileSync(new URL('../../../../apps/ui/src/content/gallery/json-form.mdx', import.meta.url), 'utf8')
  return gallery
    .split('label=' + name + '\n')[1]
    .split('```')[0]
    .trim()
}

test('Table edits typed cells, moves and copies independent rows, and observes bounds', async ({ page, renderScenario }) => {
  await renderScenario(example('Table'))
  const form = page.locator('c2-json-form')
  const rows = form.locator('c2-table [part~="row"]')
  const openActions = async (index: number) => form.getByRole('button', { name: 'Actions for row ' + index }).click()
  const command = async (index: number, name: string) => {
    await openActions(index)
    await form
      .locator('c2-menu')
      .nth(index - 1)
      .locator('c2-menu-item')
      .filter({ hasText: name })
      .click()
  }
  await expect(rows).toHaveCount(3)
  const cell = (index: number, col: number) => form.locator(`[slot="cell:${index}:v${col}"]`)
  const day = cell(0, 0).getByRole('textbox', { name: 'Day' })
  await expect(day).toHaveValue('Mon')
  await cell(0, 1).getByRole('spinbutton', { name: 'Placed' }).fill('18')
  await command(1, 'Duplicate')
  const copy = cell(1, 0).getByRole('textbox')
  await expect(copy).toBeFocused()
  await copy.fill('Thu')
  await command(2, 'Move up')
  await expect(day).toHaveValue('Thu')
  await openActions(1)
  await expect(form.locator('c2-menu').first().locator('[value=up]')).toHaveAttribute('disabled', '')
  await page.keyboard.press('Escape')
  await expect(form).toHaveJSProperty('value', {
    type: 'table',
    title: 'Orders',
    columns: ['Day', 'Placed', 'Filled'],
    value: [
      ['Thu', 18, 9],
      ['Mon', 18, 9],
      ['Tue', 21, 15],
      ['Wed', 17, 16],
    ],
  })
  for (let i = 0; i < 3; i++) await command(1, 'Remove')
  await expect(form.locator('c2-menu-item[value=remove]')).toHaveAttribute('disabled', '')
  await form.getByRole('button', { name: 'Add row' }).click()
  await expect(copy).toBeFocused()
  await expect(cell(1, 2).getByRole('spinbutton', { name: 'Filled' })).toHaveValue('0')
  await expect(form).toHaveJSProperty('errors', [{ path: '/value/1/0', keyword: 'minLength', params: { limit: 1 } }])
  await copy.fill('Fri')
  await expect(form).toHaveJSProperty('errors', [])
  await accessible(page)
  await form.evaluate((el) => (el.style.width = '320px'))
  await expect.poll(() => form.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('Chart keeps series and reference lines while changing individual counts', async ({ page, renderScenario }) => {
  await renderScenario(example('Chart'))
  const form = page.locator('c2-json-form')
  const original = JSON.parse((await form.getAttribute('value'))!)
  await expect(form.locator('.array-actions')).toHaveCount(0)
  const tue = form.getByRole('spinbutton', { name: 'Tue' }).nth(1)
  await tue.fill('23')
  original.value[1][1] = 23
  await expect(form).toHaveJSProperty('value', original)
  await accessible(page)
})

test('object rows keep defaults, limit copies, support empty lists and respect readOnly', async ({ page, renderScenario }) => {
  await renderScenario('<c2-json-form></c2-json-form>')
  const form = page.locator('c2-json-form')
  const items = { type: 'object', properties: { title: { type: 'string', default: 'Trade' } } }
  const trades = { type: 'array', maxItems: 1, items }
  await props(form, {
    schema: { type: 'object', properties: { trades } },
    uiSchema: { type: 'Control', scope: 'trades', options: { arrayLayout: 'rows' } },
    value: {},
  })
  const add = form.getByRole('button', { name: 'Add' })
  await add.click()
  await expect(form.getByRole('textbox')).toHaveValue('Trade')
  await expect(add).toBeDisabled()
  await expect(form.getByRole('button', { name: 'Duplicate' })).toBeDisabled()
  await form.getByRole('button', { name: 'Remove' }).click()
  await expect(form).toHaveJSProperty('value', { trades: [] })
  await expect(add).toBeFocused()
  await props(form, { schema: { type: 'object', properties: { trades: { ...trades, readOnly: true } } }, value: { trades: [{ title: 'LF' }] } })
  await expect(form.getByRole('textbox')).not.toBeEditable()
  await expect(form.getByRole('button', { name: 'Remove' })).toBeDisabled()
})

test('prefixItems validates by position and falls back to items for the tail', () => {
  const errors = validateSchema({ type: 'array', prefixItems: [{ type: 'string' }, { type: 'number' }], items: { type: 'boolean' } }, ['Mon', 'bad', true, 1])
  expect(errors.map((e) => e.path)).toEqual(['/1', '/3'])
})

test('filling the last tuple cell first validates the empty leading cells', async ({ page, renderScenario }) => {
  await renderScenario(example('Table'))
  const form = page.locator('c2-json-form')
  await props(form, { value: { value: [[]] } })
  await form.getByRole('spinbutton', { name: 'Filled' }).fill('4')
  await expect(form).toHaveJSProperty('errors', [
    { path: '/value/0/0', keyword: 'type', params: { type: 'string' } },
    { path: '/value/0/1', keyword: 'type', params: { type: 'integer' } },
  ])
  await form.getByRole('textbox', { name: 'Day' }).fill('Fri')
  await form.getByRole('spinbutton', { name: 'Placed' }).fill('7')
  await expect(form).toHaveJSProperty('errors', [])
  await expect(form).toHaveJSProperty('value', { value: [['Fri', 7, 4]] })
})

test('Table supports keyboard editing, drag reordering and mobile cards without replacing the input', async ({ page, renderScenario }) => {
  await renderScenario(example('Table'))
  const form = page.locator('c2-json-form')
  const day = form.getByRole('textbox', { name: 'Day' }).first()
  const placed = form.getByRole('spinbutton', { name: 'Placed' }).first()
  await day.focus()
  await day.press('Enter')
  await expect(placed).toBeFocused()
  await placed.press('Shift+Enter')
  await expect(day).toBeFocused()
  await day.press('Tab')
  await expect(placed).toBeFocused()
  await placed.fill('44')
  const handles = form.locator('.row-handle')
  await handles.first().dragTo(handles.last())
  await expect(day).toHaveValue('Tue')
  await expect(form.getByRole('spinbutton', { name: 'Placed' }).last()).toHaveValue('44')
  await day.focus()
  await form.evaluate((el) => (el.style.width = '340px'))
  await expect(form.getByRole('columnheader')).toHaveCount(0)
  await expect(day).toBeFocused()
  await expect(day).toBeVisible()
  await expect(form.getByRole('button', { name: 'Actions for row 1' })).toBeVisible()
  await accessible(page)
})

test('object tables respect defaults, readonly fields, row bounds, and fall back for nested fields', async ({ page, renderScenario }) => {
  await renderScenario('<c2-json-form></c2-json-form>')
  const form = page.locator('c2-json-form')
  const properties = { name: { type: 'string', default: 'Bond' }, id: { type: 'integer', default: 1, readOnly: true } }
  const orders = { type: 'array', maxItems: 1, items: { type: 'object', properties } }
  await props(form, {
    schema: { type: 'object', properties: { orders } },
    uiSchema: { type: 'Control', scope: 'orders', options: { arrayLayout: 'table' } },
    value: {},
  })
  const add = form.getByRole('button', { name: 'Add row' })
  await add.click()
  await expect(add).toBeDisabled()
  await expect(form.getByRole('textbox')).toHaveValue('Bond')
  await expect(form.getByRole('spinbutton')).not.toBeEditable()
  await expect(form).toHaveJSProperty('value', { orders: [{ name: 'Bond', id: 1 }] })
  await props(form, { readonly: true })
  await expect(form.getByRole('textbox')).not.toBeEditable()
  await expect(form.locator('c2-menu')).toHaveCount(0)
  await props(form, {
    schema: {
      type: 'object',
      properties: { orders: { ...orders, items: { type: 'object', properties: { ...properties, nested: { type: 'object', properties } } } } },
    },
  })
  await expect(form.locator('c2-table')).toHaveCount(0)
  await expect(form.locator('.array-item')).toHaveCount(1)
})
