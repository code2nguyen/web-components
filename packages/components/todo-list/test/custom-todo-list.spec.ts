import type { Locator } from '@playwright/test'
import { accessible, props } from '../../../../tests/component-fixture'
import type { CustomTodoList } from '../src/custom-todo-list'
import { test as base, expect } from './fixture'

/** The scenarios of `c2-todo-list`, drawn by a `c2-custom-todo-list`. */
const test = base.extend({ custom: true })

/** A custom property as the list's container resolves it. */
const cssVar = (list: Locator, name: string) =>
  list.locator('.container').evaluate((element, name) => getComputedStyle(element).getPropertyValue(name).trim(), name)

test('a background sets the text colour and the pens it offers', async ({ page, scenario }) => {
  await scenario()
  const list = page.locator('c2-custom-todo-list')

  await list.getByRole('button', { name: 'Customize look' }).click()
  await expect(list.getByRole('region', { name: 'Customize the list' })).toBeVisible()
  // The panel floats over the tasks, which stay to show the changes.
  await expect(list.locator('.tasks')).toBeVisible()
  await list.getByRole('radio', { name: 'Night' }).click()
  await expect(list.locator('.container')).toHaveCSS('background-color', 'rgb(26, 26, 31)')
  await expect(list.locator('.heading')).toHaveCSS('color', 'rgb(241, 240, 238)')
  // Night takes the classic palette's dark pens and accent. The panel has no pen field: the palette owns the accent.
  await expect.poll(() => cssVar(list, '--c2-todo-list__pen-green--color')).toBe('#2dd4bf')
  await expect(list.getByRole('radiogroup', { name: 'Pen' })).toHaveCount(0)
  await expect(list.locator('.ring [part="indicator"]')).toHaveCSS('stroke', 'rgb(103, 171, 255)')

  await list.getByRole('radio', { name: 'Cross' }).click()
  await list.getByRole('radio', { name: 'Bar' }).click()
  await expect(list.locator('.bar')).toBeVisible()
  await list.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(list.getByRole('button', { name: 'Customize look' })).toBeFocused()
  await expect(list.locator('[data-reorder-key="a"] .mark path')).toHaveAttribute('d', /^M6\.5 6\.8/)
  await expect.poll(() => list.evaluate((element: CustomTodoList) => element.look)).toEqual({ background: 6, doneMark: 'cross', progress: 'bar' })

  await list.getByRole('button', { name: 'Customize look' }).click()
  await list.getByRole('button', { name: 'Reset' }).click()
  await expect(list.locator('.container')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(list.locator('.ring')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list.locator('.tasks')).toBeVisible()
})

test('a palette recolours the highlighters and pens, in a light or dark variant', async ({ page, scenario }) => {
  await scenario()
  const list = page.locator('c2-custom-todo-list')
  const passport = list.locator('[data-reorder-key="c"] .task')
  const before = await passport.evaluate((element) => getComputedStyle(element).backgroundColor)

  await list.getByRole('button', { name: 'Customize look' }).click()
  // A dropdown: the trigger shows the current palette, its list floats over the panel.
  const trigger = list.getByRole('button', { name: 'Palette' })
  await expect(trigger).toHaveAccessibleDescription('From the theme')
  const palettes = list.getByRole('listbox', { name: 'Palette' })
  await expect(palettes).toHaveCount(0)
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(palettes.getByRole('option')).toHaveText(['Classic', 'Soft', 'Earth', 'Ocean'])
  await expect(palettes.getByRole('option', { name: 'Classic' })).toBeFocused()
  await accessible(page)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(palettes.getByRole('option', { name: 'Earth' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(palettes).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAccessibleDescription('Earth')

  // Escape or a click elsewhere closes the list and leaves the panel open.
  await trigger.click()
  await expect(palettes.getByRole('option', { name: 'Earth' })).toHaveAttribute('aria-selected', 'true')
  await expect(palettes.getByRole('option', { name: 'Earth' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(palettes).toHaveCount(0)
  await trigger.click()
  await list.locator('.panel-title').click()
  await expect(palettes).toHaveCount(0)
  await expect(list.getByRole('region', { name: 'Customize the list' })).toBeVisible()
  // Earth's violet pen, light variant, on the default white background.
  await expect.poll(() => cssVar(list, '--c2-todo-list__pen-violet--color')).toBe('#664673')

  await list.getByRole('radio', { name: 'Night' }).click()
  await expect.poll(() => cssVar(list, '--c2-todo-list__pen-violet--color')).toBe('#d1b7dc')
  await expect.poll(() => list.evaluate((element: CustomTodoList) => element.look)).toEqual({ palette: 3, background: 6 })

  await list.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(passport).not.toHaveCSS('background-color', before)
  // The palette's accent is what changes most: Earth's dark sienna on the ticks, the progress and the Add button.
  await expect(list.locator('.add-button')).toHaveCSS('background-color', 'rgb(235, 169, 147)')
  await expect(list.locator('.add-button')).toHaveCSS('color', 'rgb(11, 18, 32)')
  await expect(list.locator('[data-reorder-key="f"] .label')).toHaveCSS('color', 'rgb(209, 183, 220)')
  // The per-task submenu offers the palette's colours.
  await list.getByRole('button', { name: 'Actions for Dentist appointment' }).click()
  await list.getByRole('menuitem', { name: 'Text colour' }).hover()
  await expect(list.getByRole('menuitemradio', { name: 'Violet ink text' })).toHaveCSS('background-color', 'rgb(209, 183, 220)')
})

test('choosing a palette recolours the progress, even over a pen stored earlier', async ({ page, scenario }) => {
  await scenario()
  await page.evaluate(() => localStorage.setItem('c2-todo-list:spec', JSON.stringify({ look: { pen: 'green' } })))
  await scenario('persist')
  const list = page.locator('c2-custom-todo-list')
  const ring = list.locator('.ring [part="indicator"]')
  await expect(ring).toHaveCSS('stroke', 'rgb(15, 118, 110)')

  await list.getByRole('button', { name: 'Customize look' }).click()
  await list.getByRole('button', { name: 'Palette' }).click()
  await list.getByRole('option', { name: 'Earth' }).click()
  await list.getByRole('button', { name: 'Close', exact: true }).click()
  // Earth's sienna accent, light variant.
  await expect(ring).toHaveCSS('stroke', 'rgb(154, 74, 38)')
  await expect.poll(() => list.evaluate((element: CustomTodoList) => element.look)).toEqual({ palette: 3 })

  await list.evaluate((element: CustomTodoList) => (element.look = { palette: 'earth', progress: 'bar' }))
  await expect(list.locator('c2-progress.bar')).toHaveCSS('--c2-progress__indicator--background-color', '#9a4a26')
})

test('a palette on the default background follows a dark theme', async ({ page, scenario }) => {
  await scenario()
  const list = page.locator('c2-custom-todo-list')
  await list.evaluate((element: CustomTodoList) => {
    element.style.setProperty('--c2-todo-list__container--background-color', '#18181b')
    element.style.setProperty('--c2-todo-list__container--color', '#f4f4f5')
    element.look = { palette: 'ocean' }
  })
  await expect(list.locator('[data-reorder-key="f"] .label')).toHaveCSS('color', 'rgb(189, 181, 255)')
})

test('custom backgrounds and palettes fill the panel and are stored by position', async ({ page, scenario }) => {
  await scenario()
  const list = page.locator('c2-custom-todo-list')
  await props(list, {
    backgrounds: [
      { name: 'Cream', value: 'rgb(255, 250, 235)', color: 'rgb(40, 30, 20)' },
      { name: 'Ink', value: '#101828', color: 'rgb(240, 240, 250)' },
    ],
    palettes: [
      { name: 'Brand', accent: 'rgb(79, 70, 229)', pens: ['rgb(20, 20, 120)'], dark: { accent: 'rgb(165, 180, 252)', pens: ['rgb(200, 210, 255)'] } },
      { name: 'Forest', accent: 'rgb(21, 128, 61)' },
    ],
  })
  await list.getByRole('button', { name: 'Customize look' }).click()
  const backgrounds = list.getByRole('radiogroup', { name: 'Background' }).getByRole('radio')
  await expect(backgrounds).toHaveCount(3)
  await list.getByRole('radio', { name: 'Cream' }).click()
  await expect.poll(() => cssVar(list, '--c2-todo-list__container--background-color')).toBe('rgb(255, 250, 235)')
  await expect.poll(() => cssVar(list, '--c2-todo-list__accent--color')).toBe('rgb(79, 70, 229)')

  const trigger = list.getByRole('button', { name: 'Palette' })
  await expect(trigger).toHaveAccessibleDescription('Brand')
  await trigger.click()
  await expect(list.getByRole('listbox', { name: 'Palette' }).getByRole('option')).toHaveText(['Brand', 'Forest'])
  await list.getByRole('option', { name: 'Forest' }).click()
  await expect.poll(() => cssVar(list, '--c2-todo-list__accent--color')).toBe('rgb(21, 128, 61)')
  await expect.poll(() => list.evaluate((element: CustomTodoList) => element.look)).toEqual({ background: 1, palette: 2 })

  // A dark background takes the palette's dark variant, worked out from the background's colour.
  await trigger.click()
  await list.getByRole('option', { name: 'Brand' }).click()
  await list.getByRole('radio', { name: 'Ink' }).click()
  await expect.poll(() => cssVar(list, '--c2-todo-list__accent--color')).toBe('rgb(165, 180, 252)')
  await list.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(list.locator('[data-reorder-key="b"] .label')).toHaveCSS('color', 'rgb(240, 240, 250)')
})

test('remembers the look and the tasks in localStorage', async ({ page, scenario }) => {
  await scenario('persist')
  const list = page.locator('c2-custom-todo-list')

  await list.getByRole('button', { name: 'Customize look' }).click()
  await list.getByRole('radio', { name: 'Sand' }).click()
  await list.getByRole('radio', { name: 'Hero' }).click()
  await list.getByRole('button', { name: 'Close', exact: true }).click()
  await list.getByRole('checkbox', { name: 'Renew passport' }).click()

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('c2-todo-list:spec') ?? 'null'))
  expect(stored.look).toEqual({ background: 5, progress: 'hero' })
  expect(stored.tasks.find((task: { id: string }) => task.id === 'c').done).toBe(true)

  await scenario('persist')
  await expect(list.locator('.container')).toHaveCSS('background-color', 'rgb(248, 241, 228)')
  await expect(list.locator('.progress-hero')).toBeVisible()
  await expect(list.getByRole('checkbox', { name: 'Renew passport' })).toHaveAttribute('aria-checked', 'true')

  await list.getByRole('button', { name: 'Customize look' }).click()
  await list.getByRole('button', { name: 'Reset' }).click()
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('c2-todo-list:spec') ?? 'null')))).toEqual(['tasks'])
})

test('changes the list icon from the customize panel, and remembers it', async ({ page, scenario }) => {
  await scenario('persist')
  const list = page.locator('c2-custom-todo-list')
  const ring = list.locator('.ring-value')
  await expect(ring.locator('c2-task-icon-calendar')).toBeAttached()

  await list.getByRole('button', { name: 'Customize look' }).click()
  const panel = list.getByRole('region', { name: 'Customize the list' })
  const toggle = panel.getByRole('button', { name: 'Icon', exact: true })
  await expect(toggle).toHaveAccessibleDescription('Schedule · from the heading')
  await toggle.click()
  // The named list icons, after Automatic (the heading's suggestion) and Empty.
  const tiles = list.locator('.list-icon-option')
  await expect(tiles).toHaveCount(22)
  await expect(tiles.nth(0)).toHaveText('Automatic')
  await expect(tiles.nth(1)).toHaveText('Empty')
  await expect(tiles.nth(2)).toHaveText('Work')
  await expect(tiles.nth(0)).toBeFocused()
  await accessible(page)
  // Four to a row: down goes from Automatic to Groceries.
  await page.keyboard.press('ArrowDown')
  await expect(list.getByRole('button', { name: 'Groceries' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAccessibleDescription('Groceries')
  await expect(list).toHaveAttribute('data-events', 'look-change')

  // Escape closes the dropdown without changing anything, and leaves the panel open.
  await toggle.click()
  await expect(list.getByRole('button', { name: 'Groceries' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(list.locator('.panel-icons')).toHaveCount(0)
  await expect(list.getByRole('region', { name: 'Customize the list' })).toBeVisible()
  await expect(list).toHaveAttribute('data-events', 'look-change')

  await list.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(ring.locator('c2-task-icon-cart')).toBeAttached()
  await scenario('persist')
  await expect(ring.locator('c2-task-icon-cart')).toBeAttached()
  expect(await list.evaluate((element: CustomTodoList) => element.look.icon)).toBe('groceries')

  await list.getByRole('button', { name: 'Customize look' }).click()
  await toggle.click()
  await list.getByRole('button', { name: 'Empty' }).click()
  await expect(toggle).toHaveAccessibleDescription('Empty')
  await toggle.click()
  await list.getByRole('button', { name: 'Automatic' }).click()
  await expect(toggle).toHaveAccessibleDescription('Schedule · from the heading')
})

test('ignores a stored look that is no longer valid', async ({ page, scenario }) => {
  await scenario()
  await page.evaluate(() =>
    localStorage.setItem('c2-todo-list:spec', JSON.stringify({ look: { background: 'neon', pen: 'green', progress: 42, icon: 'nope' } })),
  )
  await scenario('persist')
  const list = page.locator('c2-custom-todo-list')

  await expect.poll(() => list.evaluate((element: CustomTodoList) => element.look)).toEqual({ pen: 'green' })
  await expect(list.locator('.task')).toHaveCount(6)
})

test('the customize panel floats in the window, whole, over a list too short to hold it', async ({ page, scenario }) => {
  await page.setViewportSize({ width: 420, height: 520 })
  await scenario()
  const list = page.locator('c2-custom-todo-list')
  // A card with a fixed height that scrolls, as on a board.
  await list.evaluate((element: HTMLElement) => Object.assign(element.style, { display: 'block', height: '220px', overflow: 'auto' }))
  await list.getByRole('button', { name: 'Customize look' }).click()
  const panel = list.getByRole('region', { name: 'Customize the list' })
  await expect(panel).toBeVisible()
  expect(await panel.evaluate((element) => element.matches(':popover-open'))).toBe(true)
  const box = (await panel.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(520)
  await expect(panel.getByRole('button', { name: 'Close', exact: true })).toBeInViewport({ ratio: 1 })

  // A press elsewhere closes it; Close returns to the palette button.
  await page.mouse.click(5, 515)
  await expect(panel).toHaveCount(0)
  await list.getByRole('button', { name: 'Customize look' }).click()
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(panel).toHaveCount(0)
  await expect(list.getByRole('button', { name: 'Customize look' })).toBeFocused()
})

test('actions-placement puts the actions slot before or after the customize button', async ({ page, scenario }) => {
  const order = () =>
    page
      .locator('c2-custom-todo-list .actions')
      .evaluate((actions) => [...actions.children].map((child) => (child.localName === 'slot' ? 'slot' : child.className)))

  await scenario('actions-start')
  await expect(page.locator('#extra')).toBeVisible()
  expect(await order()).toEqual(['slot', 'customize'])
  const start = await page.locator('#extra').boundingBox()
  const button = await page.locator('c2-custom-todo-list .customize').boundingBox()
  expect(start!.x).toBeLessThan(button!.x)

  await scenario('actions-end')
  expect(await order()).toEqual(['customize', 'slot'])
  const end = await page.locator('#extra').boundingBox()
  const after = await page.locator('c2-custom-todo-list .customize').boundingBox()
  expect(end!.x).toBeGreaterThan(after!.x)
})

for (const look of [
  'classic-sand',
  'soft-paper',
  'soft-default',
  'earth-mint',
  'ocean-sky',
  'earth-blush',
  'soft-night',
  'ocean-night',
  'earth-night',
] as const) {
  test(`has no detectable accessibility violations with the ${look} palette and background`, async ({ page }) => {
    await page.goto(`/packages/components/todo-list/test/scenarios.html?scenario=default&custom&look=${look}`)
    await expect(page.locator('main')).toHaveAttribute('data-ready', 'true')
    await accessible(page)
  })
}

for (const look of ['paper', 'night', 'mint', 'sky'] as const) {
  test(`has no detectable accessibility violations on the ${look} background`, async ({ page }) => {
    await page.goto(`/packages/components/todo-list/test/scenarios.html?scenario=default&custom&look=${look}`)
    await expect(page.locator('main')).toHaveAttribute('data-ready', 'true')
    await accessible(page)
  })
}

for (const name of ['default', 'editable', 'untitled'] as const) {
  test(`has no detectable accessibility violations: ${name}`, async ({ page, scenario }) => {
    await scenario(name)
    await accessible(page)
  })
}

test('has no detectable accessibility violations with the panel open', async ({ page, scenario }) => {
  await scenario()
  const list = page.locator('c2-custom-todo-list')
  await list.getByRole('button', { name: 'Customize look' }).click()
  await list.getByRole('radio', { name: 'Blush' }).click()
  await accessible(page)
})

test('is a c2-todo-list: tasks are checked, edited from their menu and reordered, with the same events', async ({ page, scenario }) => {
  await scenario()
  const list = page.locator('c2-custom-todo-list')
  await list.getByRole('checkbox', { name: 'Renew passport' }).click()
  await expect(list.locator('.meta')).toHaveText('3 of 6 done')
  await list.getByRole('button', { name: 'Actions for Dentist appointment' }).click()
  await list.getByRole('menuitem', { name: 'Highlight' }).hover()
  await list.getByRole('menuitemradio', { name: 'Pink highlighter' }).click()
  await expect(list).toHaveAttribute('data-events', 'task-toggle tasks-change task-change tasks-change')

  // The palette button closes an open menu, also from the keyboard.
  await expect(list.getByRole('menu').first()).toBeVisible()
  await list.getByRole('button', { name: 'Customize look' }).press('Enter')
  await expect(list.getByRole('region', { name: 'Customize the list' })).toBeVisible()
  await expect(list.getByRole('menu')).toHaveCount(0)
})

test('taken out with its panel open and put back, it is closed, opens again and still closes on a press elsewhere', async ({ page, scenario }) => {
  await scenario()
  const list = page.locator('c2-custom-todo-list')
  const panel = list.getByRole('region', { name: 'Customize the list' })
  const button = list.getByRole('button', { name: 'Customize look' })
  await button.click()
  await expect(panel).toBeVisible()
  await list.evaluate((element) => {
    const parent = element.parentElement!
    element.remove()
    parent.append(element)
  })
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(panel).toHaveCount(0)
  await button.click()
  await expect(panel).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(panel).toHaveCount(0)
})

test('readonly keeps the tasks and lets the viewer restyle the list', async ({ page, scenario }) => {
  await scenario('readonly')
  const list = page.locator('c2-custom-todo-list')
  await expect(list.getByRole('checkbox', { name: 'Renew passport' })).toBeDisabled()
  await list.getByRole('button', { name: 'Customize look' }).click()
  await list.getByRole('radio', { name: 'Compact' }).click()
  await expect.poll(() => list.evaluate((element: CustomTodoList) => element.look)).toEqual({ density: 'compact' })
  await expect.poll(() => cssVar(list, '--c2-todo-list__mark--size')).toBe('24px')
})

test('shows the panel in the nearest lang and follows a lang change', async ({ page, scenario }) => {
  await scenario('lang')
  const list = page.locator('c2-custom-todo-list')
  const lang = page.locator('div[lang]')
  // The list's own text, and the panel's.
  await expect(list.locator('.meta')).toHaveText('2 sur 6 terminées · 1 urgente')
  await list.getByRole('button', { name: 'Personnaliser l’apparence' }).click()
  await expect(list.getByRole('region', { name: 'Personnaliser la liste' })).toBeVisible()
  await expect(list.getByRole('radio', { name: 'Menthe' })).toBeVisible()
  await expect(list.getByRole('button', { name: 'Icône', exact: true })).toHaveAccessibleDescription('Agenda · d’après le titre')
  await page.keyboard.press('Escape')

  await lang.evaluate((element) => element.setAttribute('lang', 'vi'))
  await expect(list.getByRole('button', { name: 'Tùy chỉnh giao diện' })).toBeVisible()
  // A language the library does not ship falls back to English.
  await lang.evaluate((element) => element.setAttribute('lang', 'de'))
  await expect(list.getByRole('button', { name: 'Customize look' })).toBeVisible()
})
