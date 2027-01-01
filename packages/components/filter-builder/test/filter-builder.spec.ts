import type { Page } from '@playwright/test'
import { test, expect } from './fixture'
import { accessible } from '../../../../tests/component-fixture'

const tree = (page: Page) => page.getByRole('status', { name: 'Tree' })
const chips = (page: Page) => page.locator('c2-filter-builder c2-chip.chip')
const item = (page: Page, text: string) => page.locator('c2-filter-builder c2-overlay c2-command-item', { hasText: text }).first()
const search = (page: Page) => page.locator('c2-filter-builder c2-overlay c2-command input')
const addButton = (page: Page) => page.getByRole('button', { name: 'Filter', exact: true })

async function resolvePeople(page: Page) {
  await expect.poll(() => page.evaluate(() => (window as unknown as { pendingQueries(): string[] }).pendingQueries().length)).toBeGreaterThan(0)
  await page.evaluate(() => (window as unknown as { resolvePeople(): void }).resolvePeople())
}

test('an empty bar shows only the add button', async ({ page, scenario }) => {
  await scenario()
  await expect(addButton(page)).toBeVisible()
  await expect(chips(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Clear' })).toHaveCount(0)
})

test('a given tree shows one chip per condition, read as a sentence', async ({ page, scenario }) => {
  await scenario('applied')
  await expect(chips(page)).toHaveCount(2)
  await expect(chips(page).nth(0)).toContainText('Status')
  await expect(chips(page).nth(0)).toContainText('is any of')
  await expect(chips(page).nth(0)).toContainText('In progress, In review')
  // The assignee's label comes from `resolveOptions`: the tree only holds `ana`.
  await expect(chips(page).nth(1)).toContainText('Ana Ng')
  await expect(page.getByRole('button', { name: 'Status: is any of', exact: true })).toHaveAttribute('aria-haspopup', 'listbox')
  await expect(page.getByRole('button', { name: 'Remove Status is any of In progress, In review' })).toBeVisible()
  await expect(tree(page)).toHaveText('')
})

test('more than two values collapse into a count, using the field summary when given', async ({ page, scenario }) => {
  await scenario('many-values')
  await expect(chips(page).first()).toContainText('3 selected')
})

test('picking a field opens its values; ticking values builds an is / is any of condition', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).click()
  await expect(search(page)).toBeFocused()
  await item(page, 'Status').click()
  await expect(chips(page)).toHaveCount(1)
  await expect(chips(page).first()).toHaveClass(/draft/)
  await expect(item(page, 'In progress')).toBeVisible()
  await expect(item(page, 'In progress')).toContainText('41')
  await item(page, 'In progress').click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"status","operator":"eq","value":"doing"}]}')
  await expect(chips(page).first()).toContainText('is')
  await expect(item(page, 'In progress')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.type('review')
  await page.keyboard.press('Enter')
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"status","operator":"in","value":["doing","review"]}]}')
  await expect(chips(page).first()).toContainText('is any of')
  await page.keyboard.press('Escape')
  await expect(page.locator('c2-filter-builder c2-overlay')).not.toHaveAttribute('open')
  await expect(page.getByRole('button', { name: 'Status is any of: In progress, In review' })).toBeFocused()
})

test('unticking every value and closing drops the condition', async ({ page, scenario }) => {
  await scenario('many-values')
  await page.getByRole('button', { name: /^Status is any of:/ }).click()
  for (const label of ['To do', 'In progress', 'In review']) await item(page, label).click()
  await page.keyboard.press('Escape')
  await expect(chips(page)).toHaveCount(0)
  await expect(tree(page)).toHaveText('{"op":"and","rules":[]}')
})

test('the field search also finds values and adds them in one step', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).click()
  await page.keyboard.type('in rev')
  await expect(item(page, 'In review')).toContainText('Status')
  await page.keyboard.press('Enter')
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"status","operator":"eq","value":"review"}]}')
  await expect(page.locator('c2-filter-builder c2-overlay')).not.toHaveAttribute('open')
})

test('a condition closed without a value is dropped and never reported', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).click()
  await item(page, 'Title').click()
  await expect(chips(page)).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(chips(page)).toHaveCount(0)
  await expect(tree(page)).toHaveText('')
  await expect(addButton(page)).toBeFocused()
})

test('a text condition commits as you type and closes on Enter', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).click()
  await item(page, 'Title').click()
  await expect(page.locator('c2-filter-builder c2-overlay c2-text-field input')).toBeFocused()
  await page.keyboard.type('sort')
  await page.keyboard.press('Enter')
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"title","operator":"contains","value":"sort"}]}')
  await expect(chips(page).first()).toContainText('Title')
  await expect(chips(page).first()).toContainText('contains')
  await expect(chips(page).first()).toContainText('sort')
})

test('a number condition shows its unit', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).click()
  await item(page, 'Estimate').click()
  await page.keyboard.type('5')
  await page.keyboard.press('Enter')
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"estimate","operator":"eq","value":5}]}')
  await expect(chips(page).first()).toContainText('5 pts')
})

test('a boolean field is added complete, with no value step', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).click()
  await item(page, 'Blocked').click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"blocked","operator":"is_true"}]}')
  await expect(chips(page).first()).toContainText('is true')
  await expect(chips(page).first().locator('c2-chip-part[name="value"]')).toHaveCount(0)
})

test('changing the operator keeps the value, and a valueless operator drops it', async ({ page, scenario }) => {
  await scenario('applied')
  await page.getByRole('button', { name: 'Status: is any of', exact: true }).click()
  const list = page.locator('c2-filter-builder c2-overlay c2-list')
  await expect(list).toBeVisible()
  await list.locator('c2-list-item[value="neq"]').click()
  await expect(tree(page)).toContainText('{"field":"status","operator":"not_in","value":["doing","review"]}')
  await page.getByRole('button', { name: 'Status: is none of', exact: true }).click()
  await list.locator('c2-list-item[value="empty"]').click()
  await expect(tree(page)).toContainText('{"field":"status","operator":"empty"}')
  await expect(chips(page).first().locator('c2-chip-part[name="value"]')).toHaveCount(0)
})

test('a relative date picks a preset or a custom amount and unit', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).click()
  await item(page, 'Due').click()
  await page.keyboard.press('Escape')
  await addButton(page).click()
  await item(page, 'Due').click()
  await page.locator('c2-filter-builder c2-overlay c2-date-input input').fill('2026-10-31')
  await page.keyboard.press('Enter')
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"due","operator":"eq","value":"2026-10-31"}]}')
  await page.getByRole('button', { name: 'Due: is', exact: true }).click()
  await page.locator('c2-filter-builder c2-overlay c2-list-item', { hasText: 'in the last' }).click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"due","operator":"last","value":{"amount":7,"unit":"day"}}]}')
  await page.locator('c2-filter-builder c2-overlay c2-chip', { hasText: '30 days' }).click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"due","operator":"last","value":{"amount":30,"unit":"day"}}]}')
  await page.locator('c2-filter-builder c2-overlay c2-list-item', { hasText: 'weeks' }).click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"due","operator":"last","value":{"amount":30,"unit":"week"}}]}')
  await expect(chips(page).first()).toContainText('in the last')
  await expect(chips(page).first()).toContainText('30 weeks')
})

test('async options load on open and again for each query, and the pick is labelled', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).click()
  await item(page, 'Assignee').click()
  await expect(page.locator('c2-filter-builder c2-overlay')).toContainText('Loading…')
  await resolvePeople(page)
  await expect(item(page, 'Ben Kowalski')).toBeVisible()
  await page.keyboard.type('car')
  await resolvePeople(page)
  await expect(item(page, 'Ben Kowalski')).toHaveCount(0)
  await item(page, 'Carla Ruiz').click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"assignee","operator":"eq","value":"carla"}]}')
  await page.keyboard.press('Escape')
  await expect(chips(page).first()).toContainText('Carla Ruiz')
  await expect(chips(page).first().locator('c2-avatar')).toHaveCount(1)
})

test('Clear empties the tree; Backspace on a chip removes it and keeps focus in the bar', async ({ page, scenario }) => {
  await scenario('applied')
  await page.getByRole('button', { name: 'Status: is any of', exact: true }).focus()
  await page.keyboard.press('Backspace')
  await expect(chips(page)).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Assignee: is', exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(chips(page)).toHaveCount(0)
  await expect(tree(page)).toHaveText('{"op":"and","rules":[]}')
  await expect(addButton(page)).toBeFocused()
})

test('a nested group and an unknown field show as plain, removable chips', async ({ page, scenario }) => {
  await scenario('group')
  await expect(chips(page).nth(1)).toContainText('2 conditions')
  await expect(chips(page).nth(1)).toContainText('any')
  await page.getByRole('button', { name: 'Remove 2 conditions any' }).click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"status","operator":"eq","value":"todo"}]}')
  await scenario('unknown')
  await expect(chips(page).first()).toContainText('priority')
  await expect(chips(page).first().locator('c2-chip-part[interactive]')).toHaveCount(0)
})

test('disabled blocks adding, editing and removing', async ({ page, scenario }) => {
  await scenario('disabled')
  await expect(addButton(page)).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Status: is any of', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: /^Remove Status/ })).toBeDisabled()
})

test('labels translate the interface text', async ({ page, scenario }) => {
  await scenario('labels')
  await expect(page.getByRole('button', { name: 'Filtrer', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Filtrer', exact: true }).click()
  await item(page, 'Status').click()
  await item(page, 'Done').click()
  await expect(chips(page).first()).toContainText('est')
  await expect(page.getByRole('button', { name: 'Effacer' })).toBeVisible()
})

test('renderValue replaces the value part of the chip', async ({ page, scenario }) => {
  await scenario('render-value')
  await expect(chips(page).first().locator('.custom-value')).toHaveText('IN PROGRESS + IN REVIEW')
})

test('a narrow bar becomes a Filters button with a sheet of editable conditions', async ({ page, scenario }) => {
  await scenario('compact')
  const filters = page.getByRole('button', { name: 'Filters 2' })
  await expect(filters).toBeVisible()
  await expect(addButton(page)).toHaveCount(0)
  await filters.click()
  const sheet = page.locator('c2-filter-builder c2-sheet')
  await expect(sheet).toHaveAttribute('open')
  await sheet.locator('c2-list-item', { hasText: 'Status' }).click()
  await sheet.locator('c2-command-item', { hasText: 'Done' }).click()
  await expect(tree(page)).toContainText('{"field":"status","operator":"in","value":["doing","review","done"]}')
  await sheet.getByRole('button', { name: 'Status' }).click()
  await sheet.getByRole('button', { name: 'Done' }).click()
  await expect(sheet).not.toHaveAttribute('open')
  await expect(filters).toBeFocused()
})

for (const state of ['default', 'applied', 'compact']) {
  test(`${state} has no axe violations`, async ({ page, scenario }) => {
    await scenario(state)
    // After the popover's fade-in: axe measures the colour it sees, mid-fade a lighter one.
    await accessible(page)
  })
}

test('the open field picker has no axe violations', async ({ page, scenario }) => {
  await scenario('applied')
  await addButton(page).click()
  await expect(search(page)).toBeFocused()
  // After the popover's fade-in: axe measures the colour it sees, mid-fade a lighter one.
  await accessible(page)
})

test('the whole flow works from the keyboard and focus returns to the chip', async ({ page, scenario }) => {
  await scenario()
  await addButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(search(page)).toBeFocused()
  await page.keyboard.type('esti')
  await page.keyboard.press('Enter')
  await expect(page.locator('c2-filter-builder c2-overlay c2-number-input input')).toBeFocused()
  await page.keyboard.type('3')
  await page.keyboard.press('Enter')
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"field":"estimate","operator":"eq","value":3}]}')
  await expect(page.getByRole('button', { name: 'Estimate is: 3 pts', exact: true })).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('button', { name: 'Estimate: is', exact: true })).toBeFocused()
})

test('chips sit on one row and the editor opens under the part that was clicked', async ({ page, scenario }) => {
  await scenario('applied')
  const [first, second] = await Promise.all([chips(page).nth(0).boundingBox(), chips(page).nth(1).boundingBox()])
  expect(Math.abs(first!.y - second!.y)).toBeLessThan(1)
  const value = page.getByRole('button', { name: /^Status is any of:/ })
  await value.click()
  const popover = page.locator('c2-filter-builder [part="popover"]')
  await expect(popover).toBeVisible()
  const [anchor, box] = await Promise.all([value.boundingBox(), popover.boundingBox()])
  expect(box!.y).toBeGreaterThanOrEqual(anchor!.y + anchor!.height)
  expect(Math.abs(box!.x - anchor!.x)).toBeLessThan(2)
})

// ---- tree layout (`groups`) ------------------------------------------------------------------------------------------

const row = (page: Page, path: string) => page.locator(`c2-filter-builder .row[data-path="${path}"]`)
const handle = (page: Page, name: string) => page.getByRole('button', { name: `Move ${name}`, exact: true })

test('without groups, the tree module is never loaded', async ({ page, scenario }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await scenario('group')
  await addButton(page).click()
  await item(page, 'Title').click()
  await page.keyboard.type('x')
  await page.keyboard.press('Enter')
  await expect(tree(page)).toContainText('"field":"title"')
  expect(requests.filter((url) => url.includes('filter-tree'))).toEqual([])
  await expect(page.locator('c2-filter-builder [part="tree"]')).toHaveCount(0)
})

test('groups lay a tree out as nested groups, read as a sentence', async ({ page, scenario }) => {
  await scenario('tree-group')
  await expect(page.locator('c2-filter-builder .group')).toHaveCount(2)
  await expect(page.getByRole('group', { name: 'any of the following' })).toBeVisible()
  await expect(row(page, '1.0').locator('c2-chip')).toContainText('Estimate')
  await expect(page.locator('c2-filter-builder [part="sentence"]')).toHaveText('Status is To do and (Estimate > 5 pts or Blocked is true)')
  await expect(page.locator('c2-filter-builder [part="then"]')).toBeHidden()
  const sentence = await page.evaluate(() => document.querySelector('c2-filter-builder')!.describe())
  expect(sentence).toBe('Status is To do and (Estimate > 5 pts or Blocked is true)')
})

test('a group switches between all and any, and can be negated', async ({ page, scenario }) => {
  await scenario('tree-group')
  await page.getByRole('button', { name: 'any of the following', exact: true }).click()
  await expect(tree(page)).toHaveText(
    '{"op":"and","rules":[{"field":"status","operator":"eq","value":"todo"},{"op":"and","rules":[{"field":"estimate","operator":"gt","value":5},{"field":"blocked","operator":"is_true"}]}]}',
  )
  await expect(page.getByRole('button', { name: 'all of the following', exact: true }).nth(1)).toBeFocused()
  await page.locator('c2-filter-builder .group:not(.is-root) c2-chip.not').getByRole('button').click()
  await expect(tree(page)).toContainText(
    '{"op":"and","rules":[{"field":"estimate","operator":"gt","value":5},{"field":"blocked","operator":"is_true"}],"not":true}',
  )
  await expect(page.locator('c2-filter-builder [part="sentence"]')).toHaveText('Status is To do and not (Estimate > 5 pts and Blocked is true)')
  await page.locator('c2-filter-builder .group.is-root > .group-head c2-chip.not').getByRole('button').click()
  await expect(tree(page)).toContainText('"not":true}],"not":true}')
})

test('a condition is added inside the group whose button was used', async ({ page, scenario }) => {
  await scenario('tree-group')
  await page.locator('c2-filter-builder .group:not(.is-root) .add-rule').click()
  await expect(search(page)).toBeFocused()
  await item(page, 'Title').click()
  await expect(page.locator('c2-filter-builder c2-overlay c2-text-field input')).toBeFocused()
  await page.keyboard.type('sort')
  await page.keyboard.press('Enter')
  await expect(tree(page)).toContainText('{"field":"blocked","operator":"is_true"},{"field":"title","operator":"contains","value":"sort"}]}')
  await expect(page.getByRole('button', { name: 'Title contains: sort', exact: true })).toBeFocused()
})

test('a new group stays on screen but out of the tree until it has a condition', async ({ page, scenario }) => {
  await scenario('tree')
  await page.getByRole('button', { name: 'Group', exact: true }).click()
  await expect(page.locator('c2-filter-builder .group')).toHaveCount(2)
  const add = page.locator('c2-filter-builder .group:not(.is-root) .add-rule')
  await expect(add).toBeFocused()
  await expect(tree(page)).toHaveText('')
  await page.keyboard.press('Enter')
  await item(page, 'Blocked').click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[{"op":"and","rules":[{"field":"blocked","operator":"is_true"}]}]}')
  await page.getByRole('button', { name: 'Remove group all of the following' }).click()
  await expect(tree(page)).toHaveText('{"op":"and","rules":[]}')
  await expect(page.locator('c2-filter-builder .group')).toHaveCount(1)
  await expect(page.locator('c2-filter-builder .is-root .add-rule')).toBeFocused()
})

test('the arrow keys on a handle move a condition into, within and out of a group', async ({ page, scenario }) => {
  await scenario('tree-group')
  await handle(page, 'Status is To do').focus()
  await page.keyboard.press('ArrowDown')
  await expect(tree(page)).toHaveText(
    '{"op":"and","rules":[{"op":"or","rules":[{"field":"status","operator":"eq","value":"todo"},{"field":"estimate","operator":"gt","value":5},{"field":"blocked","operator":"is_true"}]}]}',
  )
  await expect(handle(page, 'Status is To do')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, '0.1').locator('c2-chip')).toContainText('Status')
  await expect(handle(page, 'Status is To do')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(tree(page)).toHaveText(
    '{"op":"and","rules":[{"op":"or","rules":[{"field":"estimate","operator":"gt","value":5},{"field":"blocked","operator":"is_true"}]},{"field":"status","operator":"eq","value":"todo"}]}',
  )
  await expect(handle(page, 'Status is To do')).toBeFocused()
  // At the edge of the root there is nowhere to go.
  await page.keyboard.press('ArrowDown')
  await expect(row(page, '1').locator('c2-chip')).toContainText('Status')
})

test('dragging a row drops it before or after another, or at the end of a group', async ({ page, scenario }) => {
  await scenario('tree-group')
  // Drop on the lower half of the Blocked row: after it, inside the group.
  const target = row(page, '1.1')
  const box = (await target.boundingBox())!
  await row(page, '0').dragTo(target, { targetPosition: { x: 10, y: box.height - 4 } })
  await expect(tree(page)).toHaveText(
    '{"op":"and","rules":[{"op":"or","rules":[{"field":"estimate","operator":"gt","value":5},{"field":"blocked","operator":"is_true"},{"field":"status","operator":"eq","value":"todo"}]}]}',
  )
  await row(page, '0.0').dragTo(page.locator('c2-filter-builder .is-root > .group-actions'))
  await expect(tree(page)).toHaveText(
    '{"op":"and","rules":[{"op":"or","rules":[{"field":"blocked","operator":"is_true"},{"field":"status","operator":"eq","value":"todo"}]},{"field":"estimate","operator":"gt","value":5}]}',
  )
  // A group cannot be dropped inside itself.
  await row(page, '0').dragTo(page.locator('c2-filter-builder .group:not(.is-root) > .group-actions'))
  await expect(tree(page)).toContainText('{"op":"and","rules":[{"op":"or"')
  await expect(page.locator('c2-filter-builder [data-drop]')).toHaveCount(0)
})

test('the then slot adds an action zone after the tree', async ({ page, scenario }) => {
  await scenario('tree-then')
  const then = page.locator('c2-filter-builder [part="then"]')
  await expect(then).toBeVisible()
  await expect(then).toContainText('Then')
  await expect(page.getByRole('button', { name: 'Notify the team' })).toBeVisible()
})

test('labels translate the tree layout', async ({ page, scenario }) => {
  await scenario('tree-group')
  await page.evaluate(() => {
    document.querySelector('c2-filter-builder')!.labels = {
      or: 'ou',
      and: 'et',
      all: 'toutes',
      any: "l'une",
      ofTheFollowing: 'des conditions',
      addGroup: 'Groupe',
    }
  })
  await expect(page.getByRole('button', { name: 'Groupe' }).first()).toBeVisible()
  await expect(page.getByRole('group', { name: "l'une des conditions" })).toBeVisible()
  await expect(page.locator('c2-filter-builder [part="sentence"]')).toContainText('et (Estimate > 5 pts ou Blocked is true)')
})

for (const state of ['tree-group', 'tree-then']) {
  test(`${state} has no axe violations`, async ({ page, scenario }) => {
    await scenario(state)
    // After the popover's fade-in: axe measures the colour it sees, mid-fade a lighter one.
    await accessible(page)
  })
}

// ---- built-in decorations hide through their parts ---------------------------------------------------------------

const part = (page: Page, name: string) => page.locator(`c2-filter-builder [part~="${name}"]`)
const boxOf = async (page: Page, selector: string) => (await page.locator(`c2-filter-builder ${selector}`).first().boundingBox())!

test('the plus icon and the option check marks hide through their parts and leave no space', async ({ page, scenario }) => {
  await scenario('applied')
  await expect(part(page, 'add-icon')).toBeVisible()
  const addWidth = (await boxOf(page, '[part="add-button"]')).width
  await chips(page).first().locator('c2-chip-part.value').click()
  await expect(item(page, 'In progress')).toBeVisible()
  await expect(part(page, 'option-check')).toHaveCount(4)
  // Every option keeps the check's column, drawn or not.
  const labelLeft = async (text: string) => Math.round((await item(page, text).locator('.option').boundingBox())!.x - (await item(page, text).boundingBox())!.x)
  const selected = await labelLeft('In progress')
  expect(Math.abs((await labelLeft('Done')) - selected)).toBeLessThanOrEqual(1)

  await page.addStyleTag({ content: 'c2-filter-builder::part(add-icon), c2-filter-builder::part(option-check) { display: none }' })
  await expect(part(page, 'add-icon')).toBeHidden()
  await expect(part(page, 'option-check').first()).toBeHidden()
  // The 16px icon and the button's 4px gap.
  await expect.poll(async () => Math.round(addWidth - (await boxOf(page, '[part="add-button"]')).width)).toBe(20)
  // The 16px check and the item's gap: more than the check alone.
  expect(selected - (await labelLeft('In progress'))).toBeGreaterThan(16)
  expect(Math.abs((await labelLeft('Done')) - (await labelLeft('In progress')))).toBeLessThanOrEqual(1)
})

test('compact: the funnel, the back chevron and the row remove buttons hide through their parts', async ({ page, scenario }) => {
  await scenario('compact')
  await expect(part(page, 'filters-icon')).toBeVisible()
  const filtersWidth = (await boxOf(page, '[part="filters-button"]')).width
  await page.addStyleTag({ content: 'c2-filter-builder::part(filters-icon) { display: none }' })
  await expect(part(page, 'filters-icon')).toBeHidden()
  await expect.poll(async () => Math.round(filtersWidth - (await boxOf(page, '[part="filters-button"]')).width)).toBe(20)

  await page.getByRole('button', { name: 'Filters 2' }).click()
  const sheet = page.locator('c2-filter-builder c2-sheet')
  await expect(sheet).toHaveAttribute('open')
  await expect(part(page, 'sheet-remove-button')).toHaveCount(2)
  await expect(part(page, 'sheet-remove-button').first()).toBeVisible()
  // Free space at the end of a row, after its text column.
  const tail = () =>
    sheet
      .locator('c2-list-item')
      .first()
      .evaluate((element) => {
        const row = element.getBoundingClientRect()
        const slot = element.shadowRoot!.querySelector<HTMLSlotElement>('slot[name="description"]')!
        const column = (slot.parentElement ?? slot).getBoundingClientRect()
        return Math.round(row.right - column.right)
      })
  const withButton = await tail()
  await page.addStyleTag({ content: 'c2-filter-builder::part(sheet-remove-button) { display: none }' })
  await expect(part(page, 'sheet-remove-button').first()).toBeHidden()
  // The button's width and the gap before it are given back to the text.
  expect(withButton - (await tail())).toBeGreaterThan(28)

  await sheet.locator('c2-list-item', { hasText: 'Status' }).click()
  await expect(part(page, 'sheet-back-icon')).toBeVisible()
  const backWidth = (await boxOf(page, '[part="sheet-back-button"]')).width
  await page.addStyleTag({ content: 'c2-filter-builder::part(sheet-back-icon) { display: none }' })
  await expect(part(page, 'sheet-back-icon')).toBeHidden()
  await expect.poll(async () => backWidth - (await boxOf(page, '[part="sheet-back-button"]')).width).toBeGreaterThan(16)
})

test('groups: the grip, the remove-group button and the add buttons hide through their parts and leave no space', async ({ page, scenario }) => {
  await scenario('tree-group')
  await expect(part(page, 'handle')).toHaveCount(4)
  await expect(part(page, 'remove-group-button')).toBeVisible()
  await expect(part(page, 'add-condition-button')).toHaveCount(2)
  await expect(part(page, 'add-group-button')).toHaveCount(2)
  // How far after its connector word a row's content starts.
  const lead = (path: string) =>
    row(page, path).evaluate((element) => {
      const content = element.lastElementChild!.getBoundingClientRect()
      return Math.round(content.left - element.querySelector(':scope > .joiner')!.getBoundingClientRect().right)
    })
  const before = { chip: await lead('0'), group: await lead('1') }
  expect(before.chip).toBeGreaterThan(20)
  const groupWidth = (await boxOf(page, '.group:not(.is-root)')).width
  const rootHeight = (await boxOf(page, '.group.is-root')).height

  await page.addStyleTag({
    content: `c2-filter-builder::part(handle), c2-filter-builder::part(remove-group-button), c2-filter-builder::part(add-icon) { display: none }`,
  })
  await expect(part(page, 'handle').first()).toBeHidden()
  await expect(part(page, 'remove-group-button')).toBeHidden()
  await expect(part(page, 'add-icon').first()).toBeHidden()
  // One 6px gap after the connector word: the handle's column and its gap are gone, for a chip and a nested group.
  expect({ chip: await lead('0'), group: await lead('1') }).toEqual({ chip: 6, group: 6 })
  // The nested group still fills the row, wider by what the handle took.
  expect(Math.round((await boxOf(page, '.group:not(.is-root)')).width - groupWidth)).toBe(before.group - 6)

  await page.addStyleTag({ content: 'c2-filter-builder::part(group-actions) { display: none }' })
  await expect(part(page, 'group-actions').first()).toBeHidden()
  // Each group ends at its last row.
  const end = await page.locator('c2-filter-builder .group.is-root').evaluate((element) => {
    const rules = element.querySelector(':scope > .rules')!.getBoundingClientRect()
    return Math.round(element.getBoundingClientRect().bottom - rules.bottom)
  })
  expect(end).toBe(0)
  expect((await boxOf(page, '.group.is-root')).height).toBeLessThan(rootHeight)
})

test('opening an editor far down a page leaves the page where it is', async ({ page, scenario }) => {
  await scenario('applied')
  await page.addStyleTag({ content: 'body { padding-block: 3000px }' })
  await addButton(page).scrollIntoViewIfNeeded()
  const top = await page.evaluate(() => scrollY)
  expect(top).toBeGreaterThan(1000)
  // The field picker, then the values of a condition: each takes the focus when it opens.
  await addButton(page).click()
  await expect(search(page)).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(top)
  await page.keyboard.press('Escape')
  await expect(addButton(page)).toBeFocused()
  await page.getByRole('button', { name: 'Status is any of: In progress, In review' }).click()
  await expect(search(page)).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(top)
})

test('the add and clear buttons stay readable under the pointer', async ({ page, scenario }) => {
  await scenario('applied')
  const host = page.locator('c2-filter-builder')
  for (const name of ['add', 'clear']) {
    const button = host.locator(`.${name} button`)
    await button.hover()
    await expect(button).toHaveCSS('color', 'rgb(24, 24, 27)')
    // A light wash, not the full colour of a main button.
    const alpha = () =>
      button.evaluate((element) => {
        const canvas = new OffscreenCanvas(1, 1).getContext('2d')!
        canvas.fillStyle = getComputedStyle(element).backgroundColor
        canvas.fillRect(0, 0, 1, 1)
        return canvas.getImageData(0, 0, 1, 1).data[3] / 255
      })
    await expect.poll(alpha).toBeGreaterThan(0.05)
    await expect.poll(alpha).toBeLessThan(0.2)
  }
})

test('on a phone the value of a nested condition can be read, and a long one cuts the field first', async ({ page, scenario }) => {
  await scenario('tree-group')
  const host = page.locator('c2-filter-builder')
  await host.evaluate((element) => ((element as HTMLElement).style.width = '326px'))
  const value = host.locator('.group .group c2-chip-part.value').first()
  const whole = (part: typeof value) => part.locator('.label').evaluate((label) => label.scrollWidth <= label.clientWidth)
  await expect(value).toHaveText(/5/)
  await expect.poll(() => whole(value)).toBe(true)
  const inside = () =>
    value.evaluate((part) => part.getBoundingClientRect().right <= part.closest('c2-chip')!.shadowRoot!.querySelector('.remove')!.getBoundingClientRect().left)
  await expect.poll(inside).toBe(true)
  await host.evaluate((element) => ((element as HTMLElement).style.width = '270px'))
  await expect.poll(() => whole(host.locator('.group .group c2-chip-part.field').first())).toBe(false)
  await expect.poll(() => whole(value)).toBe(true)
})

test('a tree of groups in a grid on a phone is as wide as the page', async ({ page, scenario }) => {
  await scenario('tree-group')
  await page.locator('main').evaluate((main) => {
    main.style.cssText = 'display: grid; width: 326px; padding: 0'
    const section = document.createElement('section')
    section.append(main.querySelector('c2-filter-builder')!)
    section.querySelector<HTMLElement>('c2-filter-builder')!.style.width = ''
    main.prepend(section)
  })
  await expect.poll(() => page.locator('c2-filter-builder').evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(326)
})
