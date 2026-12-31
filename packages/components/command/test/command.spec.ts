import type { Page } from '@playwright/test'
import { test, expect, watch, accessible, wheelOver } from '../../../../tests/component-fixture'

// Rows state their role and aria-* through ElementInternals, which getByRole cannot see, so they are found by value.
const row = (page: Page, value: string) => page.locator(`c2-command-item[value="${value}"]`)
const field = (page: Page) => page.getByRole('combobox', { name: 'Search commands' })
const activeValue = (page: Page) =>
  page.locator('c2-command').evaluate((element) => (element as HTMLElement & { activeItem?: { value: string } }).activeItem?.value)
const events = (page: Page) =>
  page.locator('c2-command').evaluate((element) => JSON.parse(element.getAttribute('data-events') ?? '[]').map((d: { value: string }) => d.value))

test('its built-in text follows the language of the page', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-command query="zzz"><c2-command-item value="a">Alpha</c2-command-item></c2-command></div>')
  const field = page.getByRole('combobox', { name: 'Chercher une commande' })
  await expect(field).toHaveAttribute('placeholder', 'Saisissez une commande ou cherchez…')
  await expect(page.locator('c2-command [role="listbox"]')).toHaveAttribute('aria-label', 'Chercher une commande')
  await expect(page.getByText('Aucun résultat.')).toBeVisible()
})

test('an empty placeholder shows none', async ({ page, renderScenario }) => {
  await renderScenario('<c2-command placeholder=""></c2-command>')
  await expect(page.getByRole('combobox', { name: 'Search commands' })).toHaveAttribute('placeholder', '')
})

const palette = `<c2-command>
  <c2-command-group heading="Suggestions">
    <c2-command-item value="calendar">Calendar</c2-command-item>
    <c2-command-item value="emoji" keywords="smiley, face">Search emoji</c2-command-item>
    <c2-command-item value="calculator" disabled>Calculator</c2-command-item>
  </c2-command-group>
  <c2-command-separator></c2-command-separator>
  <c2-command-group heading="Settings">
    <c2-command-item value="profile">Profile<span slot="shortcut">⌘P</span></c2-command-item>
    <c2-command-item value="billing">Billing</c2-command-item>
  </c2-command-group>
</c2-command>`

test('the first enabled row is highlighted and the field announces it', async ({ page, renderScenario }) => {
  await renderScenario(palette)
  await expect(row(page, 'calendar')).toHaveHostAria('role', 'option')
  await expect(row(page, 'calendar')).toHaveHostAria('aria-selected', 'true')
  await expect(row(page, 'emoji')).toHaveHostAria('aria-selected', 'false')
  await expect(row(page, 'calculator')).toHaveHostAria('aria-disabled', 'true')
  await expect(page.getByRole('listbox', { name: 'Search commands' })).toBeVisible()
  const pointsAtCalendar = () =>
    page.locator('c2-command').evaluate((host) => {
      const input = host.shadowRoot!.querySelector('input') as HTMLInputElement & { ariaActiveDescendantElement?: Element | null }
      return !('ariaActiveDescendantElement' in input) || input.ariaActiveDescendantElement === host.querySelector('[value="calendar"]')
    })
  expect(await pointsAtCalendar()).toBe(true)
})

test('typing filters rows by label and keywords and hides groups without a match', async ({ page, renderScenario }) => {
  await renderScenario(palette)
  await field(page).click()
  await page.keyboard.type('face')
  await expect(row(page, 'emoji')).toBeVisible()
  await expect(row(page, 'calendar')).toBeHidden()
  await expect(page.locator('c2-command-group[heading="Settings"]')).toBeHidden()
  await expect(page.locator('c2-command-separator')).toBeHidden()
  expect(await activeValue(page)).toBe('emoji')

  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('bil')
  await expect(row(page, 'billing')).toBeVisible()
  await expect(page.locator('c2-command-group[heading="Suggestions"]')).toBeHidden()
  await expect(page.locator('c2-command')).toHaveJSProperty('query', 'bil')
})

test('search and fallback values include a label forwarded through a wrapper slot', async ({ page, renderScenario }) => {
  await renderScenario('<app-command-label>Open settings</app-command-label>')
  await page.evaluate(() => {
    customElements.define(
      'app-command-label',
      class extends HTMLElement {
        constructor() {
          super()
          this.attachShadow({ mode: 'open' }).innerHTML = '<c2-command><c2-command-item><slot></slot></c2-command-item></c2-command>'
        }
      },
    )
  })
  const item = page.locator('c2-command-item')
  await expect(item).toBeVisible()
  await expect(item).toHaveJSProperty('label', 'Open settings')
  await watch(page.locator('c2-command'), 'command-select')
  await field(page).fill('missing')
  await expect(item).toBeHidden()
  await field(page).fill('settings')
  await expect(item).toBeVisible()
  await field(page).press('Enter')
  expect(await events(page)).toEqual(['Open settings'])
})

test('every query word must match, and nothing matching shows the empty slot', async ({ page, renderScenario }) => {
  await renderScenario(palette)
  await field(page).fill('search emo')
  await expect(row(page, 'emoji')).toBeVisible()
  await field(page).fill('search billing')
  await expect(page.getByText('No results found.')).toBeVisible()
  await expect(page.locator('c2-command-item:visible')).toHaveCount(0)
  await field(page).fill('')
  await expect(page.getByText('No results found.')).toBeHidden()
  await expect(page.locator('c2-command-item:visible')).toHaveCount(5)
})

test('arrow keys skip disabled rows, stop at the ends, and Enter fires command-select', async ({ page, renderScenario }) => {
  await renderScenario(palette)
  await watch(page.locator('c2-command'), 'command-select')
  await field(page).click()
  await page.keyboard.press('ArrowUp')
  expect(await activeValue(page)).toBe('calendar')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  expect(await activeValue(page)).toBe('profile')
  await expect(row(page, 'profile')).toHaveHostAria('aria-selected', 'true')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  expect(await activeValue(page)).toBe('billing')
  await page.keyboard.press('Enter')
  expect(await events(page)).toEqual(['billing'])
  await expect(field(page)).toBeFocused()
})

test('loop wraps the highlight around the ends', async ({ page, renderScenario }) => {
  await renderScenario(palette.replace('<c2-command>', '<c2-command loop>'))
  await field(page).click()
  await page.keyboard.press('ArrowUp')
  expect(await activeValue(page)).toBe('billing')
  await page.keyboard.press('ArrowDown')
  expect(await activeValue(page)).toBe('calendar')
})

test('hovering highlights a row and a click activates it without leaving the field', async ({ page, renderScenario }) => {
  await renderScenario(palette)
  await watch(page.locator('c2-command'), 'command-select')
  await field(page).click()
  await row(page, 'profile').hover()
  expect(await activeValue(page)).toBe('profile')
  await row(page, 'profile').click()
  await row(page, 'calculator').click()
  expect(await events(page)).toEqual(['profile'])
  await expect(field(page)).toBeFocused()
})

test('an href row navigates unless command-select is cancelled', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-command><c2-command-item value="docs" href="#docs">Docs</c2-command-item><c2-command-item value="api" href="#api">API</c2-command-item></c2-command>`,
  )
  await page
    .locator('c2-command')
    .evaluate((element) => element.addEventListener('command-select', (event) => (event as CustomEvent).detail.value === 'api' && event.preventDefault()))
  await field(page).click()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#docs$/)
  await row(page, 'api').click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#docs$/)
})

test('manual-filter shows every row whatever the query', async ({ page, renderScenario }) => {
  await renderScenario(palette.replace('<c2-command>', '<c2-command manual-filter>'))
  await field(page).fill('zzz')
  await expect(page.locator('c2-command-item:visible')).toHaveCount(5)
})

test('rows added later are filtered and can be highlighted', async ({ page, renderScenario }) => {
  await renderScenario(palette)
  await field(page).fill('rep')
  await expect(page.getByText('No results found.')).toBeVisible()
  await page
    .locator('c2-command-group[heading="Settings"]')
    .evaluate((group) => group.insertAdjacentHTML('beforeend', '<c2-command-item value="reports">Reports</c2-command-item>'))
  await expect(row(page, 'reports')).toBeVisible()
  await expect(page.getByText('No results found.')).toBeHidden()
  await expect.poll(() => activeValue(page)).toBe('reports')
})

const longPalette = (style: string) =>
  `<c2-command style="${style}">${Array.from({ length: 40 }, (_, i) => `<c2-command-item value="row-${i}">Row ${i}</c2-command-item>`).join('')}<span slot="footer">Footer hint</span></c2-command>`

const geometry = (page: Page) =>
  page.locator('c2-command').evaluate((host) => {
    const list = host.shadowRoot!.querySelector('.list') as HTMLElement
    const footer = host.shadowRoot!.querySelector('.footer') as HTMLElement
    const hostBox = host.getBoundingClientRect()
    return {
      host: hostBox.height,
      // Content height: the list is content-box, so its max-height excludes the padding.
      list: list.clientHeight - parseFloat(getComputedStyle(list).paddingTop) - parseFloat(getComputedStyle(list).paddingBottom),
      listScrolls: list.scrollHeight > list.clientHeight,
      footerInside: footer.getBoundingClientRect().bottom <= hostBox.bottom + 0.5,
    }
  })

test('the list keeps its own 320px cap when the palette is not capped', async ({ page, renderScenario }) => {
  await renderScenario(longPalette(''))
  const box = await geometry(page)
  expect(box.list).toBe(320)
  expect(box.listScrolls).toBe(true)
  expect(box.footerInside).toBe(true)
})

test('--c2-command--max-height caps the palette and only the list scrolls', async ({ page, renderScenario }) => {
  await renderScenario(longPalette('--c2-command--max-height: 240px'))
  const box = await geometry(page)
  expect(box.host).toBeLessThanOrEqual(240)
  expect(box.list).toBeLessThan(240)
  expect(box.listScrolls).toBe(true)
  expect(box.footerInside).toBe(true)
  await expect(page.getByText('Footer hint')).toBeInViewport()
})

test('with the list cap lifted, the list fills the height the palette cap leaves', async ({ page, renderScenario }) => {
  await renderScenario(longPalette('--c2-command--max-height: 520px; --c2-command__list--max-height: none'))
  const box = await geometry(page)
  expect(box.host).toBe(520)
  expect(box.list).toBeGreaterThan(320)
  expect(box.listScrolls).toBe(true)
  expect(box.footerInside).toBe(true)
})

test('has no accessibility violations, full and filtered', async ({ page, renderScenario }) => {
  await renderScenario(palette.replace('</c2-command>', '<span slot="footer">↑↓ to navigate</span></c2-command>'))
  await accessible(page)
  await field(page).fill('zzz')
  await accessible(page)
})

const displayedValues = (page: Page) =>
  page.locator('c2-command').evaluate((host) => (host as HTMLElementTagNameMap['c2-command']).visibleItems.map((item) => item.value))
const authoredValues = (page: Page) =>
  page.locator('c2-command').evaluate((host) => (host as HTMLElementTagNameMap['c2-command']).items.map((item) => item.value))

// Read physical positions too: the keyboard order must agree with the rendered slots.
const verticalValues = (page: Page) =>
  page
    .locator('c2-command-item:visible')
    .evaluateAll((items) => items.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((item) => item.getAttribute('value')))

test('fuzzy search ranks rows and groups, keeps named slots, and navigates in displayed order', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-command search-mode="fuzzy" loop>
    <c2-command-group heading="Other"><c2-command-item value="reset">Reset profile</c2-command-item><c2-command-item value="open">Open Settings</c2-command-item><span slot="heading">Other commands</span></c2-command-group>
    <c2-command-separator></c2-command-separator>
    <c2-command-group heading="Preferred"><c2-command-item value="settings">Settings</c2-command-item><c2-command-item value="set" disabled>Set</c2-command-item><c2-command-item value="settings-2">Settings</c2-command-item></c2-command-group>
    <c2-command-group heading="Unrelated"><c2-command-item value="coffee">Café</c2-command-item></c2-command-group>
    <span slot="suffix">esc</span><span slot="footer">Keyboard hints</span>
  </c2-command>`)
  const original = ['reset', 'open', 'settings', 'set', 'settings-2', 'coffee']
  await watch(page.locator('c2-command'), 'command-select')
  await field(page).fill('set')
  const ranked = ['set', 'settings', 'settings-2', 'open', 'reset']
  await expect.poll(() => displayedValues(page)).toEqual(ranked)
  await expect.poll(() => verticalValues(page)).toEqual(ranked)
  expect(await authoredValues(page)).toEqual(original)
  await expect(page.getByText('Other commands')).toBeVisible()
  await expect(page.getByText('Keyboard hints')).toBeVisible()
  await expect(page.getByText('esc')).toBeVisible()
  await expect(page.locator('c2-command-group[heading="Unrelated"]')).toBeHidden()
  await expect.poll(() => activeValue(page)).toBe('settings')
  await accessible(page)
  await field(page).press('ArrowDown')
  expect(await activeValue(page)).toBe('settings-2')
  await field(page).press('ArrowDown')
  await field(page).press('Enter')
  expect(await events(page)).toEqual(['open'])
  await field(page).fill('cafe')
  await expect(row(page, 'coffee')).toBeVisible()
  await field(page).fill('')
  await expect.poll(() => displayedValues(page)).toEqual(original)
  await expect.poll(() => verticalValues(page)).toEqual(original)
})

test('custom scores override search mode, ignore invalid scores, and can be refreshed without losing the highlight', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-command query="find">
    <c2-command-item value="first">First</c2-command-item><c2-command-item value="second">Second</c2-command-item><c2-command-item value="zero">Zero</c2-command-item><c2-command-item value="invalid">Invalid</c2-command-item><c2-command-item value="negative">Negative</c2-command-item>
  </c2-command>`)
  const host = page.locator('c2-command')
  await host.evaluate((element) => {
    const command = element as HTMLElementTagNameMap['c2-command']
    command.items[0].data = 1
    command.items[1].data = 2
    command.items[2].data = 0
    command.items[3].data = Infinity
    command.items[4].data = -1
    command.scoreItem = ({ query, item }) => (query === 'find' ? Number(item.data) : 0)
  })
  await expect.poll(() => displayedValues(page)).toEqual(['second', 'first'])
  await expect.poll(() => verticalValues(page)).toEqual(['second', 'first'])
  await expect.poll(() => activeValue(page)).toBe('second')
  await host.evaluate((element) => {
    const command = element as HTMLElementTagNameMap['c2-command']
    command.items[0].data = 3
    command.refresh()
  })
  await expect.poll(() => displayedValues(page)).toEqual(['first', 'second'])
  expect(await activeValue(page)).toBe('second')
  await host.evaluate((element) => {
    const command = element as HTMLElementTagNameMap['c2-command']
    command.manualFilter = true
    command.scoreItem = () => {
      throw new Error('manual filter must bypass scoring')
    }
  })
  await expect.poll(() => displayedValues(page)).toEqual(['first', 'second', 'zero', 'invalid', 'negative'])
  await expect.poll(() => verticalValues(page)).toEqual(['first', 'second', 'zero', 'invalid', 'negative'])
})

test('ranked results track new, edited and removed rows', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-command search-mode="fuzzy" query="set"><c2-command-group heading="Commands"><c2-command-item value="reset">Reset profile</c2-command-item><c2-command-item value="other">Other</c2-command-item></c2-command-group></c2-command>`,
  )
  const group = page.locator('c2-command-group')
  await group.evaluate((element) => element.insertAdjacentHTML('beforeend', '<c2-command-item value="set">Set</c2-command-item>'))
  await expect.poll(() => displayedValues(page)).toEqual(['set', 'reset'])
  await expect.poll(() => verticalValues(page)).toEqual(['set', 'reset'])
  await row(page, 'other').evaluate((item) => {
    item.textContent = 'Settings'
  })
  await expect.poll(() => displayedValues(page)).toEqual(['set', 'other', 'reset'])
  await row(page, 'set').evaluate((item) => item.remove())
  await expect.poll(() => displayedValues(page)).toEqual(['other', 'reset'])
  await expect.poll(() => verticalValues(page)).toEqual(['other', 'reset'])
})

test('the wheel over it moves the page while it has nothing to scroll', async ({ page, renderScenario }) => {
  await renderScenario(palette)
  expect(await wheelOver(page, page.locator('c2-command .list'))).toBeGreaterThan(0)
})
