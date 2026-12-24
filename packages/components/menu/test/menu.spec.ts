import { checkOverlayControls } from '../../../../tests/overlay-controls'
import type { Page } from '@playwright/test'
import { test, expect, watch, accessible, slotPresenceMatrix } from '../../../../tests/component-fixture'

// Rows state their role and aria-* through ElementInternals, which getByRole cannot see, so they are found by value.
const row = (page: Page, value: string) => page.locator(`c2-menu-item[value="${value}"]`)

test('item description presence reconciles initially and after later mutations', async ({ page, renderScenario }) => {
  const description = page.locator('c2-menu-item').locator('.description')
  await slotPresenceMatrix(page, renderScenario, {
    markup: '<c2-menu-item value="save"><span slot="description" data-slot-presence-probe>Writes changes</span></c2-menu-item>',
    host: 'c2-menu-item',
    slot: 'description',
    assertPresent: async (present) => (present ? expect(description).toBeVisible() : expect(description).toBeHidden()),
  })
})

const trigger = '<button class="trigger" slot="trigger">Actions</button>'

test('initial trigger and item discovery do not schedule a second Lit update', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('c2-menu scheduled an update')) warnings.push(message.text())
  })
  await renderScenario(`<c2-menu>${trigger}<c2-menu-item>Open</c2-menu-item></c2-menu>`)
  await expect(page.getByRole('button', { name: 'Actions' })).toBeVisible()
  expect(warnings).toEqual([])
})

test('consumer-owned trigger, command, submenu, and adornment slots remain directly styleable', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-menu><button class="slot-probe" slot="trigger">Open</button><c2-menu-item><span class="slot-probe">Command</span><span class="slot-probe" slot="description">Description</span><span class="slot-probe" slot="prefix-icon">P</span><span class="slot-probe" slot="shortcut">⌘K</span><span class="slot-probe" slot="suffix-icon">S</span><c2-menu class="slot-probe" slot="submenu"></c2-menu></c2-menu-item></c2-menu>',
  )
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)')))
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(Array(7).fill('rgb(1, 2, 3)'))
})

const commands = `<c2-menu aria-label="File actions">
  ${trigger}
  <h3>File</h3>
  <c2-menu-item value="new">New file</c2-menu-item>
  <c2-menu-item value="open">Open</c2-menu-item>
  <c2-menu-item value="save" disabled>Save</c2-menu-item>
  <hr />
  <c2-menu-item value="delete" destructive>Delete</c2-menu-item>
</c2-menu>`

test('the trigger opens the menu and a row reports its value and closes it', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  const host = page.locator('c2-menu')
  await watch(host, 'menu-select')

  await expect(page.getByRole('button', { name: 'Actions' })).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Actions' }).click()
  await expect(page.getByRole('menu', { name: 'File actions' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Actions' })).toHaveAttribute('aria-expanded', 'true')

  await expect(row(page, 'open')).toHaveHostAria('role', 'menuitem')
  await row(page, 'open').click()
  await expect(page.getByRole('menu', { name: 'File actions' })).not.toBeVisible()
  await expect(host).toHaveJSProperty('open', false)
  await expect(host).toHaveAttribute('data-events', '[{"value":"open","checked":false}]')
})

test('a second press on the trigger closes the open menu', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  const button = page.getByRole('button', { name: 'Actions' })
  await button.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await button.click()
  await expect(page.getByRole('menu')).not.toBeVisible()
  await expect(page.locator('c2-menu')).toHaveJSProperty('open', false)
})

test('placement and offsets are forwarded to the positioning overlay', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu placement="right-end" offset="20" cross-offset="-6" aria-label="Positioned">
    ${trigger}
    <c2-menu-item value="one">First row</c2-menu-item>
  </c2-menu>`)

  const positioning = await page.locator('c2-menu').evaluate((element) => {
    const overlay = element.shadowRoot?.querySelector('c2-overlay') as HTMLElement & {
      placement?: string
      offset?: number
      crossOffset?: number
    }
    return { placement: overlay.placement, offset: overlay.offset, crossOffset: overlay.crossOffset }
  })

  expect(positioning).toEqual({ placement: 'right-end', offset: 20, crossOffset: -6 })
})

test('a click outside dismisses the menu', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  await page.getByRole('button', { name: 'Actions' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(page.getByRole('menu')).not.toBeVisible()
  // The press landed on nothing focusable, so the trigger keeps the user's place.
  await expect(page.getByRole('button', { name: 'Actions' })).toBeFocused()
})

test('the keyboard opens, walks the enabled rows and activates one', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  const host = page.locator('c2-menu')
  await watch(host, 'menu-select')

  await page.getByRole('button', { name: 'Actions' }).press('ArrowDown')
  await expect(row(page, 'new')).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'open')).toBeFocused()

  // Save is disabled, so ArrowDown skips it and lands on the last row; ArrowDown again wraps to the first.
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'delete')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'new')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(row(page, 'delete')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(row(page, 'new')).toBeFocused()
  await page.keyboard.press('End')
  await expect(row(page, 'delete')).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(page.getByRole('menu')).not.toBeVisible()
  await expect(host).toHaveAttribute('data-events', '[{"value":"delete","checked":false}]')
})

test('ArrowUp opens the menu on the last row', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  await page.getByRole('button', { name: 'Actions' }).press('ArrowUp')
  await expect(row(page, 'delete')).toBeFocused()
})

test('a running c2-button trigger keeps the focus and opens the menu with no key', async ({ page, renderScenario }) => {
  await renderScenario('<c2-menu><c2-button slot="trigger">Export</c2-button><c2-menu-item value="csv">CSV</c2-menu-item></c2-menu>')
  const button = page.getByRole('button', { name: 'Export' })
  await button.focus()
  const running = (on: boolean) => page.locator('c2-button').evaluate((element, value) => ((element as HTMLElement & { running: boolean }).running = value), on)
  await running(true)
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  for (const key of ['Enter', 'Space', 'ArrowDown', 'ArrowUp']) {
    await page.keyboard.press(key)
    await expect(page.locator('c2-menu')).toHaveJSProperty('open', false)
  }
  await expect(button).toBeFocused()
  await running(false)
  await expect(button).toBeEnabled()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'csv')).toBeFocused()
})

test('Enter held on a row runs its action once, and does not open the menu again', async ({ page, renderScenario }) => {
  await renderScenario('<c2-menu><c2-button slot="trigger">Export</c2-button><c2-menu-item value="csv">CSV</c2-menu-item></c2-menu>')
  const host = page.locator('c2-menu')
  await watch(host, 'menu-select')
  const button = page.getByRole('button', { name: 'Export' })
  await button.press('Enter')
  await expect(row(page, 'csv')).toBeFocused()
  // A second `down` without an `up` is the key's auto-repeat.
  await page.keyboard.down('Enter')
  await expect(button).toBeFocused()
  for (let repeat = 0; repeat < 3; repeat++) {
    await page.keyboard.down('Enter')
    await expect(host).toHaveJSProperty('open', false)
  }
  await page.keyboard.up('Enter')
  await expect(host).toHaveAttribute('data-events', '[{"value":"csv","checked":false}]')
  await button.press('Enter')
  await expect(host).toHaveJSProperty('open', true)
})

test('a trigger of the app that is `running` but not disabled still opens the menu from the keyboard', async ({ page, renderScenario }) => {
  await renderScenario('<c2-menu><div id="job" slot="trigger" role="button" tabindex="0">Job</div><c2-menu-item value="pause">Pause</c2-menu-item></c2-menu>')
  await page.locator('#job').evaluate((element) => Object.assign(element, { running: true }))
  await page.locator('#job').press('Enter')
  await expect(row(page, 'pause')).toBeFocused()
})

test('a running c2-button inside a trigger’s own shadow root opens the menu with no key', async ({ page, renderScenario }) => {
  await renderScenario('<c2-menu><div id="wrapper" slot="trigger"></div><c2-menu-item value="csv">CSV</c2-menu-item></c2-menu>')
  await page.locator('#wrapper').evaluate((element) => (element.attachShadow({ mode: 'open' }).innerHTML = '<c2-button running>Export</c2-button>'))
  await page.getByRole('button', { name: 'Export' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('c2-menu')).toHaveJSProperty('open', false)
  await page.locator('c2-button').evaluate((element) => element.removeAttribute('running'))
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'csv')).toBeFocused()
})

test('Escape closes the menu and returns focus to the trigger', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  await page.getByRole('button', { name: 'Actions' }).press('Enter')
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Actions' })).toBeFocused()
})

test('Tab closes the menu instead of walking into it', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  await page.getByRole('button', { name: 'Actions' }).press('Enter')
  await expect(row(page, 'new')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('menu')).not.toBeVisible()
  await expect(page.getByRole('button', { name: 'Actions' })).toBeFocused()
})

test('typing a letter jumps to the matching row', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  await page.getByRole('button', { name: 'Actions' }).press('ArrowDown')
  await expect(row(page, 'new')).toBeFocused()
  await page.keyboard.press('d')
  await expect(row(page, 'delete')).toBeFocused()
})

test('typing a second letter narrows the match instead of starting over', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu aria-label="Sort">
    ${trigger}
    <c2-menu-item value="open">Open</c2-menu-item>
    <c2-menu-item value="order">Order by</c2-menu-item>
  </c2-menu>`)
  await page.getByRole('button', { name: 'Actions' }).press('ArrowDown')
  await expect(row(page, 'open')).toBeFocused()
  await page.keyboard.press('o')
  await expect(row(page, 'order')).toBeFocused()
  // Still inside the typeahead window, so the presses accumulate into "or" rather than cycling on "r".
  await page.keyboard.press('r')
  await expect(row(page, 'order')).toBeFocused()
})

test('a disabled row reports nothing and leaves the menu open', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  const host = page.locator('c2-menu')
  await watch(host, 'menu-select')
  await page.getByRole('button', { name: 'Actions' }).click()
  await row(page, 'save').click({ force: true })
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(host).toHaveAttribute('data-events', '[]')
  await expect(row(page, 'save')).toHaveHostAria('aria-disabled', 'true')
})

test('separators and headings stay out of the menu semantics', async ({ page, renderScenario }) => {
  await renderScenario(commands)
  await page.getByRole('button', { name: 'Actions' }).click()
  const rows = page.locator('c2-menu-item')
  await expect(rows).toHaveCount(4)
  for (const item of await rows.all()) await expect(item).toHaveHostAria('role', 'menuitem')
  await expect(page.locator('c2-menu h3')).toHaveAttribute('role', 'presentation')
  await expect(page.getByRole('separator')).toHaveCount(1)
  await accessible(page)
})

const checkables = `<c2-menu aria-label="View" keep-open>
  ${trigger}
  <c2-menu-item type="checkbox" value="sidebar" checked>Sidebar</c2-menu-item>
  <c2-menu-item type="checkbox" value="terminal">Terminal</c2-menu-item>
  <hr />
  <c2-menu-item type="radio" name="density" value="comfortable" checked>Comfortable</c2-menu-item>
  <c2-menu-item type="radio" name="density" value="compact">Compact</c2-menu-item>
</c2-menu>`

test('checkbox rows toggle and keep-open leaves the menu up', async ({ page, renderScenario }) => {
  await renderScenario(checkables)
  const host = page.locator('c2-menu')
  await watch(host, 'menu-select')
  await page.getByRole('button', { name: 'Actions' }).click()

  const sidebar = row(page, 'sidebar')
  const terminal = row(page, 'terminal')
  await expect(sidebar).toHaveHostAria('role', 'menuitemcheckbox')
  await expect(terminal).toHaveHostAria('role', 'menuitemcheckbox')
  await expect(sidebar).toHaveHostAria('aria-checked', 'true')
  await expect(terminal).toHaveHostAria('aria-checked', 'false')

  await terminal.click()
  await expect(terminal).toHaveHostAria('aria-checked', 'true')
  await sidebar.click()
  await expect(sidebar).toHaveHostAria('aria-checked', 'false')
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(host).toHaveAttribute('data-events', '[{"value":"terminal","checked":true},{"value":"sidebar","checked":false}]')
  await accessible(page)
})

test('picking a radio row unchecks the rest of its group', async ({ page, renderScenario }) => {
  await renderScenario(checkables)
  await page.getByRole('button', { name: 'Actions' }).click()
  const comfortable = row(page, 'comfortable')
  const compact = row(page, 'compact')

  await expect(comfortable).toHaveHostAria('role', 'menuitemradio')
  await expect(compact).toHaveHostAria('role', 'menuitemradio')
  await compact.click()
  await expect(compact).toHaveHostAria('aria-checked', 'true')
  await expect(comfortable).toHaveHostAria('aria-checked', 'false')

  // Picking the row again keeps it checked rather than clearing the group.
  await compact.click()
  await expect(compact).toHaveHostAria('aria-checked', 'true')
})

const submenu = `<c2-menu aria-label="Share">
  ${trigger}
  <c2-menu-item value="copy-link">Copy link</c2-menu-item>
  <c2-menu-item value="invite">
    Invite people
    <c2-menu slot="submenu" aria-label="Invite">
      <c2-menu-item value="email">By email</c2-menu-item>
      <c2-menu-item value="slack">By Slack</c2-menu-item>
    </c2-menu>
  </c2-menu-item>
</c2-menu>`

test('hovering a row with a submenu opens it, and picking a nested row closes both menus', async ({ page, renderScenario }) => {
  await renderScenario(submenu)
  const host = page.locator('c2-menu[aria-label="Share"]')
  await watch(host, 'menu-select')
  await page.getByRole('button', { name: 'Actions' }).click()

  const parentRow = row(page, 'invite')
  await expect(parentRow).toHaveHostAria('aria-haspopup', 'menu')
  await expect(parentRow).toHaveHostAria('aria-expanded', 'false')

  await parentRow.hover()
  await expect(page.getByRole('menu', { name: 'Invite' })).toBeVisible()
  await expect(parentRow).toHaveHostAria('aria-expanded', 'true')
  await accessible(page)

  await row(page, 'slack').click()
  await expect(page.getByRole('menu', { name: 'Invite' })).not.toBeVisible()
  await expect(page.getByRole('menu', { name: 'Share' })).not.toBeVisible()
  await expect(host).toHaveAttribute('data-events', '[{"value":"slack","checked":false}]')
})

test('hovering another row closes an open submenu', async ({ page, renderScenario }) => {
  await renderScenario(submenu)
  await page.getByRole('button', { name: 'Actions' }).click()
  await row(page, 'invite').hover()
  await expect(page.getByRole('menu', { name: 'Invite' })).toBeVisible()
  await row(page, 'copy-link').hover()
  await expect(page.getByRole('menu', { name: 'Invite' })).not.toBeVisible()
  await expect(row(page, 'invite')).toHaveHostAria('aria-expanded', 'false')
})

test('ArrowRight enters a submenu and ArrowLeft returns to its row', async ({ page, renderScenario }) => {
  await renderScenario(submenu)
  await page.getByRole('button', { name: 'Actions' }).press('ArrowDown')
  await expect(row(page, 'copy-link')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'invite')).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await expect(row(page, 'email')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'slack')).toBeFocused()

  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('menu', { name: 'Invite' })).not.toBeVisible()
  await expect(row(page, 'invite')).toBeFocused()
  await expect(page.getByRole('menu', { name: 'Share' })).toBeVisible()
})

test('right to left, ArrowLeft enters a submenu that opens on the left and ArrowRight returns', async ({ page, renderScenario }) => {
  await renderScenario(`<div dir="rtl" style="padding-inline: 320px">${submenu}</div>`)
  await page.getByRole('button', { name: 'Actions' }).press('ArrowDown')
  await expect(row(page, 'copy-link')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'invite')).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('menu', { name: 'Invite' })).not.toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(row(page, 'email')).toBeFocused()
  const rowBox = await row(page, 'invite').boundingBox()
  const submenuBox = await page.getByRole('menu', { name: 'Invite' }).boundingBox()
  expect(submenuBox!.x + submenuBox!.width).toBeLessThanOrEqual(rowBox!.x + 1)

  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('menu', { name: 'Invite' })).not.toBeVisible()
  await expect(row(page, 'invite')).toBeFocused()
})

test('an element elsewhere on the page can be the anchor', async ({ page, renderScenario }) => {
  await renderScenario(`<button class="trigger" id="remote">Open</button>
    <c2-menu anchor="remote" aria-label="Remote">
      <c2-menu-item value="one">One</c2-menu-item>
      <c2-menu-item value="two">Two</c2-menu-item>
    </c2-menu>`)
  const menu = page.getByRole('menu', { name: 'Remote' })
  await expect(menu).not.toBeVisible()

  await page.locator('c2-menu').evaluate(async (element) => {
    const menu = element as unknown as { show: () => void; updateComplete: Promise<boolean> }
    menu.show()
    await menu.updateComplete
  })
  await expect(menu).toBeVisible()

  const anchor = await page.locator('#remote').boundingBox()
  const surface = await menu.boundingBox()
  if (!anchor || !surface) throw new Error('Expected both the anchor and the surface to be laid out')
  expect(surface.y).toBeGreaterThan(anchor.y)
})

test('a button named by anchor reports the popup and its open state', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button id="row-7">Actions</c2-button>
    <div id="cell">Cell</div>
    <c2-menu anchor="row-7" aria-label="Row"><c2-menu-item value="edit">Edit</c2-menu-item></c2-menu>
    <c2-menu anchor="cell" aria-label="Cell"><c2-menu-item value="copy">Copy</c2-menu-item></c2-menu>`)
  const button = page.getByRole('button', { name: 'Actions' })
  // Nothing is written on the page's button on upgrade (a framework hydrating it would see a mismatch).
  await expect.poll(() => page.locator('c2-menu[aria-label="Row"]').evaluate((el) => (el as HTMLElement & { hasUpdated: boolean }).hasUpdated)).toBe(true)
  await expect(button).not.toHaveAttribute('aria-haspopup')

  await page.locator('c2-menu[aria-label="Row"]').evaluate((element) => (element as unknown as { show: () => void }).show())
  await expect(page.getByRole('menu', { name: 'Row' })).toBeVisible()
  await expect(button).toHaveAttribute('aria-haspopup', 'menu')
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(button).toHaveAttribute('aria-expanded', 'false')

  // An anchor that is only where the menu is placed is not a button, and gets no popup state.
  expect(await page.locator('#cell').evaluate((el) => el.getAttributeNames())).toEqual(['id'])

  // Pointing the menu elsewhere takes the popup state off the former anchor.
  await page.locator('c2-menu[aria-label="Row"]').evaluate((element) => ((element as unknown as { anchor: string }).anchor = 'cell'))
  await expect(button).not.toHaveAttribute('aria-haspopup')
  await expect(button).not.toHaveAttribute('aria-expanded')
})

test('an anchor with a button inside is not a trigger, and a removed menu takes back the popup state', async ({ page, renderScenario }) => {
  await renderScenario(`<x-field id="field"></x-field><button id="actions">Actions</button>
    <c2-menu anchor="field" aria-label="Suggestions"><c2-menu-item value="a">A</c2-menu-item></c2-menu>
    <c2-menu anchor="actions" aria-label="Actions menu"><c2-menu-item value="b">B</c2-menu-item></c2-menu>`)
  // A field-like element whose shadow root holds a clear button, defined after the menus resolved their anchors.
  await page.evaluate(() => {
    customElements.define(
      'x-field',
      class extends HTMLElement {
        constructor() {
          super()
          this.attachShadow({ mode: 'open' }).innerHTML = '<input aria-label="Query"><button>Clear</button>'
        }
      },
    )
  })
  await page.locator('c2-menu[aria-label="Suggestions"]').evaluate((element) => (element as unknown as { show: () => void }).show())
  await expect(page.getByRole('menu', { name: 'Suggestions' })).toBeVisible()
  const clear = page.getByRole('button', { name: 'Clear' })
  expect(await clear.evaluate((el) => el.getAttributeNames())).toEqual([])

  // A role="button" element is the button itself, not the control inside it.
  await page.evaluate(() => {
    const card = document.createElement('x-card')
    card.id = 'card'
    card.setAttribute('role', 'button')
    card.setAttribute('aria-label', 'Card')
    card.attachShadow({ mode: 'open' }).innerHTML = '<button>Dismiss</button>'
    document.querySelector('main')!.prepend(card)
    const menu = document.querySelector('c2-menu[aria-label="Suggestions"]') as HTMLElement & { anchor: string; close(): void; show(): void }
    menu.close()
    menu.anchor = 'card'
    menu.show()
  })
  await expect(page.getByRole('button', { name: 'Card' })).toHaveAttribute('aria-haspopup', 'menu')
  expect(await page.getByRole('button', { name: 'Dismiss' }).evaluate((el) => el.getAttributeNames())).toEqual([])

  const actions = page.getByRole('button', { name: 'Actions', exact: true })
  await page.locator('c2-menu[aria-label="Actions menu"]').evaluate((element) => (element as unknown as { show: () => void }).show())
  await expect(actions).toHaveAttribute('aria-haspopup', 'menu')
  // Removing `anchor` takes the state off the former anchor too.
  await page.locator('c2-menu[aria-label="Actions menu"]').evaluate((el) => el.removeAttribute('anchor'))
  await expect(actions).not.toHaveAttribute('aria-haspopup')
  await page.locator('c2-menu[aria-label="Actions menu"]').evaluate((el) => {
    el.setAttribute('anchor', 'actions')
    ;(el as unknown as { show: () => void }).show()
  })
  await expect(actions).toHaveAttribute('aria-haspopup', 'menu')
  await page.locator('c2-menu[aria-label="Actions menu"]').evaluate((el) => el.remove())
  await expect(actions).not.toHaveAttribute('aria-haspopup')
  await expect(actions).not.toHaveAttribute('aria-expanded')
})

test('a menu that lets go of its trigger puts back the popup state the author wrote', async ({ page, renderScenario }) => {
  await renderScenario(`<button id="more" aria-haspopup="true">More</button>
    <c2-menu anchor="more" aria-label="More"><c2-menu-item value="a">A</c2-menu-item></c2-menu>`)
  const more = page.getByRole('button', { name: 'More' })
  await page.locator('c2-menu').evaluate((element) => (element as unknown as { show: () => void }).show())
  await expect(more).toHaveAttribute('aria-haspopup', 'menu')
  await page.locator('c2-menu').evaluate((el) => el.remove())
  await expect(more).toHaveAttribute('aria-haspopup', 'true')
  await expect(more).not.toHaveAttribute('aria-expanded')
})

test('an anchor whose app binds aria-expanded is left collapsed, not with the value it had while open', async ({ page, renderScenario }) => {
  await renderScenario(`<button id="caret" aria-haspopup="menu" aria-expanded="false">Bulk</button>
    <c2-menu anchor="caret" aria-label="Bulk"><c2-menu-item value="a">A</c2-menu-item></c2-menu>`)
  const caret = page.getByRole('button', { name: 'Bulk' })
  // The app writes its own state as it opens the menu, before the menu's toggle.
  await page.locator('c2-menu').evaluate((element) => {
    document.getElementById('caret')!.setAttribute('aria-expanded', 'true')
    ;(element as unknown as { show: () => void }).show()
  })
  await expect(page.getByRole('menu', { name: 'Bulk' })).toBeVisible()
  await page.locator('c2-menu').evaluate((el) => el.remove())
  await expect(caret).toHaveAttribute('aria-expanded', 'false')
  await expect(caret).toHaveAttribute('aria-haspopup', 'menu')
})

test('a link row navigates and still reports its value', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu aria-label="Help">
    ${trigger}
    <c2-menu-item value="docs" href="#docs">Documentation</c2-menu-item>
  </c2-menu>`)
  const host = page.locator('c2-menu')
  await watch(host, 'menu-select')
  await page.getByRole('button', { name: 'Actions' }).press('ArrowDown')
  await expect(row(page, 'docs')).toBeFocused()
  await expect(row(page, 'docs')).toHaveHostAria('role', 'menuitem')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#docs$/)
  await expect(host).toHaveAttribute('data-events', '[{"value":"docs","checked":false}]')
})

test('a c2-button trigger carries the popup semantics on the control inside it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu aria-label="Row actions">
    <c2-button slot="trigger">Actions</c2-button>
    <c2-menu-item value="edit">Edit</c2-menu-item>
    <c2-menu-item value="remove" destructive>Remove</c2-menu-item>
  </c2-menu>`)
  const button = page.getByRole('button', { name: 'Actions' })
  await expect(button).toHaveAttribute('aria-haspopup', 'menu')
  await expect(button).toHaveAttribute('aria-expanded', 'false')

  await button.click()
  await expect(page.getByRole('menu', { name: 'Row actions' })).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await accessible(page)

  await row(page, 'remove').click()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(button).toBeFocused()
})

test('disabled never opens', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu aria-label="Off" disabled>
    ${trigger}
    <c2-menu-item value="one">One</c2-menu-item>
  </c2-menu>`)
  await page.getByRole('button', { name: 'Actions' }).click({ force: true })
  await expect(page.getByRole('menu')).not.toBeVisible()
  await expect(page.locator('c2-menu')).toHaveJSProperty('open', false)
})

test('menu items state their semantics without writing host attributes, so server-rendered markup hydrates unchanged', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu aria-label="Mixed" keep-open>
    ${trigger}
    <c2-menu-item value="copy">Copy</c2-menu-item>
    <c2-menu-item value="off" disabled>Off</c2-menu-item>
    <c2-menu-item type="checkbox" value="wrap">Wrap lines</c2-menu-item>
    <c2-menu-item value="more">
      More
      <c2-menu slot="submenu" aria-label="More">
        <c2-menu-item value="nested">Nested</c2-menu-item>
      </c2-menu>
    </c2-menu-item>
  </c2-menu>`)
  // Every attribute on each row must be one the markup above already carried.
  const written = () =>
    page
      .locator('c2-menu-item')
      .evaluateAll((items) => items.flatMap((item) => item.getAttributeNames().filter((name) => name === 'role' || name.startsWith('aria-'))))
  expect(await written()).toEqual([])

  await expect(row(page, 'copy')).toHaveHostAria('role', 'menuitem')
  await expect(row(page, 'copy')).toHaveHostAria('aria-checked', null)
  await expect(row(page, 'off')).toHaveHostAria('aria-disabled', 'true')
  await expect(row(page, 'wrap')).toHaveHostAria('role', 'menuitemcheckbox')
  await expect(row(page, 'wrap')).toHaveHostAria('aria-checked', 'false')
  await expect(row(page, 'more')).toHaveHostAria('aria-haspopup', 'menu')
  await expect(row(page, 'more')).toHaveHostAria('aria-expanded', 'false')

  await page.getByRole('button', { name: 'Actions' }).click()
  await row(page, 'wrap').click()
  await expect(row(page, 'wrap')).toHaveHostAria('aria-checked', 'true')
  await row(page, 'more').hover()
  await expect(page.getByRole('menu', { name: 'More' })).toBeVisible()
  await expect(row(page, 'more')).toHaveHostAria('aria-expanded', 'true')
  await expect(row(page, 'nested')).toHaveHostAria('role', 'menuitem')
  expect(await written()).toEqual([])
  await accessible(page)
})

// The menu settles its trigger, its rows and its submenus while the page upgrades, which is before React (or any
// framework) hydrates: an attribute written then is one the server never rendered. So `has-trigger` is a custom
// state, a submenu's `right-start` default is applied without writing `placement`, and `reserveIndicator` is not
// reflected onto the rows.
test('upgrading writes no attribute on the menus or their rows', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu aria-label="Share">
    ${trigger}
    <c2-menu-item type="checkbox" value="pin">Pin</c2-menu-item>
    <c2-menu-item value="invite">
      Invite people
      <c2-menu slot="submenu" aria-label="Invite"><c2-menu-item value="email">By email</c2-menu-item></c2-menu>
    </c2-menu-item>
  </c2-menu>
  <c2-menu aria-label="Detached" anchor="elsewhere"><c2-menu-item value="x">X</c2-menu-item></c2-menu>`)
  const root = page.locator('c2-menu[aria-label="Share"]')
  const nested = page.locator('c2-menu[aria-label="Invite"]')
  const detached = page.locator('c2-menu[aria-label="Detached"]')
  await expect.poll(() => root.evaluate((el) => el.matches(':state(has-trigger)'))).toBe(true)
  await expect(root).toHaveCSS('display', 'inline-flex')
  expect(await nested.evaluate((el) => el.matches(':state(has-trigger)'))).toBe(false)
  await expect(nested).toHaveCSS('display', 'contents')
  await expect(detached).toHaveCSS('display', 'contents')
  await expect.poll(() => row(page, 'invite').evaluate((el) => (el as HTMLElement & { reserveIndicator: boolean }).reserveIndicator)).toBe(true)

  const unauthored = await page.locator('c2-menu, c2-menu-item').evaluateAll((els) =>
    els.flatMap((el) =>
      el
        .getAttributeNames()
        .filter((name) => !['aria-label', 'slot', 'value', 'type', 'anchor', 'tabindex'].includes(name))
        .map((name) => `${el.localName}[${name}]`),
    ),
  )
  expect(unauthored).toEqual([])
  const placement = await nested.evaluate((el) => el.shadowRoot!.querySelector<HTMLElement & { placement?: string }>('c2-overlay')!.placement)
  expect(placement).toBe('right-start')
})

const swatch = (value: string, label: string, checked = false) =>
  `<c2-menu-item type="radio" name="color" value="${value}" label="${label}"${checked ? ' checked' : ''}><span slot="prefix-icon" class="dot"></span></c2-menu-item>`

const withRows = `<c2-menu aria-label="Box">
  ${trigger}
  <h6>Colour</h6>
  <c2-menu-row aria-label="Colour">${swatch('red', 'Red', true)}${swatch('green', 'Green')}${swatch('blue', 'Blue')}</c2-menu-row>
  <h6>Size</h6>
  <c2-menu-row aria-label="Size">${swatch('s', 'Small').replaceAll('color', 'size')}${swatch('l', 'Large').replaceAll('color', 'size')}</c2-menu-row>
  <hr />
  <c2-menu-item value="delete">Delete</c2-menu-item>
</c2-menu>`

test('a c2-menu-row lays its choices side by side, named by their label, ringed when checked', async ({ page, renderScenario }) => {
  await renderScenario(withRows)
  await page.getByRole('button', { name: 'Actions' }).click()
  const colours = page.locator('c2-menu-row').first()
  await expect(colours).toBeVisible()
  await expect(colours).toHaveHostAria('role', 'group')
  await expect(colours).toHaveAttribute('aria-label', 'Colour')

  const [red, green] = [await row(page, 'red').boundingBox(), await row(page, 'green').boundingBox()]
  expect(Math.abs(red!.y - green!.y)).toBeLessThan(1)
  expect(green!.x).toBeGreaterThan(red!.x + red!.width - 1)

  await expect(row(page, 'green')).toHaveHostAria('label', 'Green')
  await expect(row(page, 'green')).toHaveHostAria('role', 'menuitemradio')
  // The label is the name, not text on screen; the checked choice has a ring, not a tick.
  await expect(row(page, 'green').locator('.text')).toHaveCSS('clip-path', 'inset(50%)')
  await expect(row(page, 'red').locator('.indicator')).toHaveCount(0)
  await expect(row(page, 'red').locator('.c2-menu-item')).not.toHaveCSS('outline-style', 'none')
  // Radio choices in a row do not push the labels of the plain rows along.
  await expect(row(page, 'delete').locator('.indicator')).toHaveCount(0)
})

test('the arrow keys move along a row with Left and Right, and between lines with Up and Down', async ({ page, renderScenario }) => {
  await renderScenario(withRows)
  const host = page.locator('c2-menu')
  await watch(host, 'menu-select')
  await page.getByRole('button', { name: 'Actions' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'red')).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await expect(row(page, 'green')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(row(page, 'blue')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 's')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'delete')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(row(page, 's')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(row(page, 'red')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(row(page, 'red')).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(host).toHaveAttribute('data-events', '[{"value":"green","checked":true}]')
  await expect(row(page, 'green')).toHaveJSProperty('checked', true)
  await expect(row(page, 'red')).toHaveJSProperty('checked', false)
})

test('in a menu that is one row, ArrowUp and ArrowDown step through its choices', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-menu aria-label="Colour">${trigger}<c2-menu-row aria-label="Colour">${swatch('red', 'Red')}${swatch('green', 'Green')}${swatch('blue', 'Blue')}</c2-menu-row></c2-menu>`,
  )
  await page.getByRole('button', { name: 'Actions' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'red')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'green')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(row(page, 'blue')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(row(page, 'green')).toBeFocused()
})

test('a choice row is drawn and announced as a radio without writing type or checked', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu>${trigger}<c2-menu-item value="a">A</c2-menu-item><c2-menu-item value="b">B</c2-menu-item></c2-menu>`)
  await page.locator('c2-menu-item').evaluateAll(async (items) => {
    items.forEach((item, index) => ((item as HTMLElement & { choice: { checked: boolean } }).choice = { checked: index === 1 }))
    await Promise.all(items.map((item) => (item as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete))
  })
  await expect(row(page, 'a')).toHaveHostAria('role', 'menuitemradio')
  await expect(row(page, 'a')).toHaveHostAria('aria-checked', 'false')
  await expect(row(page, 'b')).toHaveHostAria('aria-checked', 'true')
  await watch(page.locator('c2-menu'), 'menu-select')
  await page.getByRole('button', { name: 'Actions' }).click()
  await row(page, 'a').click()
  expect(JSON.parse((await page.locator('c2-menu').getAttribute('data-events'))!)).toEqual([{ value: 'a', checked: true }])
  // The pick does not stick on its own: whoever set `choice` decides.
  await expect(row(page, 'a')).toHaveHostAria('aria-checked', 'false')
  for (const value of ['a', 'b'])
    expect(await row(page, value).evaluate((element) => [element.hasAttribute('type'), element.hasAttribute('checked')])).toEqual([false, false])
})

test('a menu moved right after it opens stays closed: the open toggle event still queued is stale by then', async ({ page, renderScenario }) => {
  await renderScenario(`<section></section><c2-menu aria-label="Share">${trigger}<c2-menu-item value="a">A</c2-menu-item></c2-menu>`)
  const button = page.getByRole('button', { name: 'Actions' })
  // Opened and moved in one task: the popover's `toggle` event (newState "open") is delivered after the move.
  await page.locator('c2-menu').evaluate(async (menu) => {
    const overlay = menu.shadowRoot!.querySelector('c2-overlay')!
    const toggled = new Promise((resolve) => overlay.addEventListener('toggle', resolve, { once: true }))
    ;(menu as HTMLElement & { show(): void }).show()
    await (menu as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete
    menu.ownerDocument.querySelector('section')!.append(menu)
    await toggled
  })
  await expect(page.getByRole('menu', { name: 'Share' })).not.toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await button.click()
  await expect(page.getByRole('menu', { name: 'Share' })).toBeVisible()
})

test('a menu moved while open comes back closed, and its trigger opens it on the first press', async ({ page, renderScenario }) => {
  await renderScenario(`<section></section><c2-menu aria-label="Share">${trigger}<c2-menu-item value="a">A</c2-menu-item></c2-menu>`)
  const button = page.getByRole('button', { name: 'Actions' })
  await button.click()
  await expect(page.getByRole('menu', { name: 'Share' })).toBeVisible()
  await page.locator('c2-menu').evaluate((el) => el.ownerDocument.querySelector('section')!.append(el))
  await expect(page.getByRole('menu', { name: 'Share' })).not.toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await button.click()
  await expect(page.getByRole('menu', { name: 'Share' })).toBeVisible()
})

test('the indicator column is hidden through ::part(indicator) and reserves no space', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-menu aria-label="View">
  ${trigger}
  <c2-menu-item type="checkbox" value="sidebar" checked>Sidebar</c2-menu-item>
  <c2-menu-item value="reset">Reset</c2-menu-item>
</c2-menu>`)
  await page.getByRole('button', { name: 'Actions' }).click()
  // A popup is measured once its opening animation has run: wait until the box stops moving.
  {
    let last = ''
    await expect
      .poll(
        async () => {
          const box = JSON.stringify(await row(page, 'sidebar').locator('.indicator').boundingBox())
          const still = box === last
          last = box
          return still
        },
        { intervals: [100] },
      )
      .toBe(true)
  }
  for (const value of ['sidebar', 'reset']) {
    const indicator = row(page, value).locator('.indicator')
    const content = row(page, value).locator('.content')
    // The checked row draws its mark; the plain row keeps the column the menu reserved.
    await expect(indicator).toBeVisible()
    const start = (await indicator.boundingBox())!.x
    expect((await content.boundingBox())!.x).toBeGreaterThan(start)

    await page.addStyleTag({ content: `c2-menu-item[value="${value}"]::part(indicator) { display: none }` })
    await expect(indicator).toBeHidden()
    // The label starts where the indicator did: neither its column nor its gap is left.
    await expect.poll(async () => (await content.boundingBox())!.x).toBeCloseTo(start, 1)
  }
})

test('overlay controls emit one toggle per transition', async ({ page, renderScenario }) => {
  await renderScenario('<c2-menu><button slot="trigger">Menu</button><c2-menu-item>Item</c2-menu-item></c2-menu>')
  await checkOverlayControls(page.locator('c2-menu'))
})
