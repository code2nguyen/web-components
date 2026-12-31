import { test, expect, accessible, props, watch } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

// Monday 9 November 2026, 14:12 in Paris.
const NOW = '2026-11-09T13:12:00Z'
const ZONE = 'Europe/Paris'
const menu = (page: Page, selector = 'c2-quick-time-menu') => page.locator(selector)
const trigger = (page: Page) => menu(page).locator('.trigger')
const rows = (page: Page) => menu(page).locator('[role="menuitemradio"], [role="menuitem"]')
const events = async (page: Page, selector = 'c2-quick-time-menu') => JSON.parse((await menu(page, selector).getAttribute('data-events')) ?? '[]')

const resolve = (page: Page, at: string, now = NOW, extra: Record<string, string> = {}) =>
  page.evaluate(
    ({ at, now, zone, extra }) =>
      (window as unknown as { quickTime: { resolveQuickTime: (at: string, options: object) => string } }).quickTime.resolveQuickTime(at, {
        now,
        timeZone: zone,
        locale: 'en-GB',
        ...extra,
      }),
    { at, now, zone: ZONE, extra },
  )

test('expressions resolve to wall-clock times in the zone, and those that do not apply resolve to nothing', async ({ page, renderScenario }) => {
  await renderScenario('')
  const cases: Record<string, string> = {
    'later today': '2026-11-09T17:00',
    'this evening': '2026-11-09T18:00',
    'end of day': '2026-11-09T18:00',
    tomorrow: '2026-11-10T09:00',
    'tomorrow 5:30pm': '2026-11-10T17:30',
    'this weekend': '2026-11-14T09:00',
    'next week': '2026-11-16T09:00',
    '+30m': '2026-11-09T14:42',
    '+1h30m': '2026-11-09T15:42',
    '+2d': '2026-11-11T14:12',
    'monday 16:00': '2026-11-09T16:00',
    'monday 09:00': '2026-11-16T09:00',
    'next monday 16:00': '2026-11-16T16:00',
    'saturday 10:00': '2026-11-14T10:00',
    'Fri at 08:15': '2026-11-13T08:15',
    'today 9am': '',
    'next blursday': '',
    'tomorrow 25:00': '',
    '': '',
  }
  for (const [at, expected] of Object.entries(cases)) expect(await resolve(page, at), at).toBe(expected)
  // `morning` moves the default time of day.
  expect(await resolve(page, 'tomorrow', NOW, { morning: '07:30' })).toBe('2026-11-10T07:30')
  // In the evening, Later today and This evening no longer apply; on a weekend, This weekend does not.
  expect(await resolve(page, 'later today', '2026-11-09T17:30:00Z')).toBe('')
  expect(await resolve(page, 'this evening', '2026-11-09T16:20:00Z')).toBe('')
  expect(await resolve(page, 'this weekend', '2026-11-14T09:00:00Z')).toBe('')
  // A week that starts on Sunday (en-US) or Saturday (ar-EG) still has Next week on its first working day, Monday.
  expect(await resolve(page, 'next week', NOW, { locale: 'en-US' })).toBe('2026-11-16T09:00')
  expect(await resolve(page, 'next week', '2026-11-14T09:00:00Z', { locale: 'en-US' })).toBe('2026-11-16T09:00')
  // A function of the current instant.
  const viaFunction = await page.evaluate(
    ({ now, zone }) =>
      (window as unknown as { quickTime: { resolveQuickTime: (at: (now: Date) => Date, options: object) => string } }).quickTime.resolveQuickTime(
        (current) => new Date(current.getTime() + 3_600_000),
        { now, timeZone: zone },
      ),
    { now: NOW, zone: ZONE },
  )
  expect(viaFunction).toBe('2026-11-09T15:12')
})

test('the menu lists each preset with the time it resolves to; a pick sets the value, fires the events and shows the time', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(`<c2-quick-time-menu label="Snooze until" now="${NOW}" time-zone="${ZONE}"></c2-quick-time-menu>`)
  await watch(menu(page), 'time-select')
  await expect(trigger(page)).toHaveText('Snooze until')
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'false')
  await trigger(page).click()
  await expect(trigger(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(rows(page)).toHaveText([
    /Later today\s*17:00/,
    /This evening\s*18:00/,
    /Tomorrow\s*Tue 09:00/,
    /This weekend\s*Sat 09:00/,
    /Next week\s*Mon 16 Nov, 09:00/,
    /Pick a date and time…/,
  ])
  await expect(rows(page).first()).toBeFocused()
  await expect(rows(page).nth(2)).toHaveAttribute('aria-label', /^Tomorrow, Tuesday,? 10 November 2026 at 09:00$/)
  await accessible(page)

  await rows(page).nth(2).click()
  await expect(rows(page)).toHaveCount(0)
  expect(await menu(page).evaluate((element) => (element as HTMLElement & { value: string }).value)).toBe('2026-11-10T09:00')
  expect(await events(page)).toEqual([{ value: '2026-11-10T09:00', preset: 'tomorrow' }])
  await expect(trigger(page)).toHaveText('Tue 09:00')
  await expect(trigger(page)).toHaveAttribute('aria-label', /^Snooze until: Tuesday,? 10 November 2026 at 09:00$/)
  await expect(trigger(page)).toBeFocused()
  expect(await menu(page).evaluate((element) => (element as HTMLElement & { valueAsDate: Date }).valueAsDate.toISOString())).toBe('2026-11-10T08:00:00.000Z')

  // Reopened, the chosen row is checked and focused.
  await trigger(page).click()
  await expect(rows(page).nth(2)).toHaveAttribute('aria-checked', 'true')
  await expect(rows(page).nth(0)).toHaveAttribute('aria-checked', 'false')
  await expect(rows(page).nth(2)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger(page)).toBeFocused()

  // The clear button sits beside the trigger.
  await menu(page).getByRole('button', { name: 'Clear time' }).click()
  expect(await menu(page).evaluate((element) => (element as HTMLElement & { value: string }).value)).toBe('')
  await expect(trigger(page)).toHaveText('Snooze until')
  await expect(menu(page).getByRole('button', { name: 'Clear time' })).toHaveCount(0)
})

test('the keyboard opens the menu, moves through the rows and picks; typeahead jumps by first letter', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-quick-time-menu now="${NOW}" time-zone="${ZONE}"></c2-quick-time-menu>`)
  await page.keyboard.press('Tab')
  await expect(trigger(page)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(rows(page).first()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(rows(page).nth(1)).toBeFocused()
  await page.keyboard.press('End')
  await expect(rows(page).last()).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(rows(page).first()).toBeFocused()
  await page.keyboard.press('n')
  await expect(rows(page).nth(4)).toBeFocused()
  await page.keyboard.press('t')
  await expect(rows(page).nth(1)).toBeFocused()
  await page.keyboard.press('t')
  await expect(rows(page).nth(2)).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await menu(page).evaluate((element) => (element as HTMLElement & { value: string }).value)).toBe('2026-11-10T09:00')
  await expect(trigger(page)).toBeFocused()
  // ArrowUp opens on the last row.
  await page.keyboard.press('ArrowUp')
  await expect(rows(page).last()).toBeFocused()
})

test('"Pick a date and time…" swaps the list for a date and time panel; Back returns, Set picks', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-quick-time-menu now="${NOW}" time-zone="${ZONE}"></c2-quick-time-menu>`)
  await watch(menu(page), 'time-select')
  await trigger(page).click()
  await rows(page).last().click()
  const panel = menu(page).getByRole('group', { name: 'Pick a date and time' })
  await expect(panel).toBeVisible()
  await expect(panel.locator('.hint')).toHaveText(/^Tuesday,? 10 November 2026 at 09:00$/)
  await panel.getByRole('button', { name: 'Back' }).click()
  await expect(rows(page).last()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel).toBeVisible()
  await menu(page)
    .locator('c2-date-time-picker')
    .evaluate((picker) => {
      ;(picker as HTMLElement & { value: string }).value = '2026-11-12T08:30'
      picker.dispatchEvent(new Event('change'))
    })
  await expect(panel.locator('.hint')).toHaveText(/^Thursday,? 12 November 2026 at 08:30$/)
  await accessible(page)
  await panel.getByRole('button', { name: 'Set' }).click()
  await expect(panel).toHaveCount(0)
  expect(await events(page)).toEqual([{ value: '2026-11-12T08:30', preset: null }])
  await expect(trigger(page)).toHaveText('Thu 08:30')
})

test('presets of its own as JSON expressions, hidden outside min and max; inline draws the list in place', async ({ page, renderScenario }) => {
  const presets = JSON.stringify([
    { id: 'soon', label: 'In 20 minutes', at: '+20m' },
    { id: 'hour', label: 'In 1 hour', at: '+1h' },
    { id: 'tomorrow', label: 'Tomorrow', at: 'tomorrow' },
    { id: 'friday', label: 'Friday', at: 'friday 09:00' },
  ])
  await renderScenario(
    `<c2-quick-time-menu inline label="Remind me" now="${NOW}" time-zone="${ZONE}" max="2026-11-11T00:00" presets='${presets}'></c2-quick-time-menu>`,
  )
  await watch(menu(page), 'time-select')
  await expect(menu(page).locator('.trigger')).toHaveCount(0)
  await expect(menu(page).getByRole('menu', { name: 'Remind me' })).toBeVisible()
  await expect(rows(page)).toHaveText([/In 20 minutes\s*14:32/, /In 1 hour\s*15:12/, /Tomorrow\s*Tue 09:00/, /Pick a date and time…/])
  await rows(page).nth(1).click()
  await expect(rows(page).nth(1)).toHaveAttribute('aria-checked', 'true')
  await expect(rows(page).nth(1)).toBeFocused()
  expect(await events(page)).toEqual([{ value: '2026-11-09T15:12', preset: 'hour' }])
  await accessible(page)
})

test('a form control: submitted under its name, required until a time is chosen, reset to its first value', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-quick-time-menu name="snooze" required now="${NOW}" time-zone="${ZONE}"></c2-quick-time-menu><c2-quick-time-menu name="other" value="2026-11-20T10:00"></c2-quick-time-menu></form>`,
  )
  const form = page.locator('form')
  const data = () => form.evaluate((element) => [...new FormData(element as HTMLFormElement).entries()])
  expect(await data()).toEqual([['other', '2026-11-20T10:00']])
  const first = menu(page, 'c2-quick-time-menu[name="snooze"]')
  expect(await first.evaluate((element) => (element as HTMLElement & { validity: ValidityState }).validity.valueMissing)).toBe(true)
  await first.locator('.trigger').click()
  await first.locator('[role="menuitemradio"]').first().click()
  expect(await data()).toEqual([
    ['snooze', '2026-11-09T17:00'],
    ['other', '2026-11-20T10:00'],
  ])
  expect(await first.evaluate((element) => (element as HTMLElement & { validity: ValidityState }).validity.valid)).toBe(true)
  await props(menu(page, 'c2-quick-time-menu[name="other"]'), { value: '2026-11-21T10:00' })
  await form.evaluate((element) => (element as HTMLFormElement).reset())
  expect(await data()).toEqual([['other', '2026-11-20T10:00']])
})

test('inside a c2-form-field its label names the trigger; disabled turns the trigger off', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Follow up"><c2-quick-time-menu now="${NOW}" time-zone="${ZONE}"></c2-quick-time-menu></c2-form-field><c2-quick-time-menu id="off" disabled></c2-quick-time-menu>`,
  )
  await expect(menu(page).first().locator('.trigger')).toHaveAttribute('aria-label', 'Follow up')
  await expect(page.locator('#off .trigger')).toBeDisabled()
  await accessible(page)
})

test('a running c2-button trigger opens the menu with no arrow key', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-quick-time-menu now="${NOW}" time-zone="${ZONE}"><c2-button slot="trigger" running>Remind me</c2-button></c2-quick-time-menu>`)
  const button = page.getByRole('button', { name: 'Remind me' })
  await button.focus()
  await expect(button).toBeFocused()
  for (const key of ['ArrowDown', 'ArrowUp', 'Enter']) {
    await page.keyboard.press(key)
    await expect(menu(page)).toHaveJSProperty('expanded', false)
  }
  await page.locator('c2-button').evaluate((element) => element.removeAttribute('running'))
  await expect(button).toBeEnabled()
  await page.keyboard.press('ArrowDown')
  await expect(rows(page).first()).toBeFocused()
})

test('a slotted trigger opens the menu; the component writes nothing on it and reports the open state instead', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-quick-time-menu now="${NOW}" time-zone="${ZONE}"><button slot="trigger" id="own" aria-haspopup="menu" aria-expanded="false">Remind me</button></c2-quick-time-menu>`,
  )
  // The author keeps aria-expanded in step from menu-toggle, as the docs show.
  await page.evaluate(() =>
    document
      .querySelector('c2-quick-time-menu')!
      .addEventListener('menu-toggle', (event) =>
        document.getElementById('own')!.setAttribute('aria-expanded', String((event as CustomEvent<{ open: boolean }>).detail.open)),
      ),
  )
  const own = page.locator('#own')
  const attributes = () => own.evaluate((element) => element.getAttributeNames().sort())
  const before = await attributes()
  await expect(menu(page).locator('.trigger')).toBeHidden()
  await own.click()
  await expect(own).toHaveAttribute('aria-expanded', 'true')
  await expect(rows(page).first()).toBeFocused()
  expect(await menu(page).evaluate((element) => [(element as HTMLElement & { expanded: boolean }).expanded, element.matches(':state(open)')])).toEqual([
    true,
    true,
  ])
  // A second click on the trigger of the open menu closes it.
  await own.click()
  await expect(rows(page)).toHaveCount(0)
  await expect(own).toHaveAttribute('aria-expanded', 'false')
  expect(await menu(page).evaluate((element) => element.matches(':state(open)'))).toBe(false)
  // No attribute was added to the author's element.
  expect(await attributes()).toEqual(before)
})

test('a row that stopped applying while the menu was open is not picked: the list drops it and stays open', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-quick-time-menu label="Snooze until" now="${NOW}" time-zone="${ZONE}"></c2-quick-time-menu>`)
  await watch(menu(page), 'time-select')
  await trigger(page).click()
  await expect(rows(page).first()).toHaveText(/Later today\s*17:00/)
  // 18:30 in Paris: Later today no longer applies. The click lands before the list redraws.
  await menu(page).evaluate((element) => {
    ;(element as HTMLElement & { now: string }).now = '2026-11-09T17:30:00Z'
    ;(element.shadowRoot!.querySelector('[role="menuitemradio"]') as HTMLElement).click()
  })
  await expect(rows(page).first()).toHaveText(/Tomorrow/)
  await expect(rows(page).first()).toBeFocused()
  expect(await menu(page).evaluate((element) => (element as HTMLElement & { value: string }).value)).toBe('')
  expect(await events(page)).toEqual([])
})

test('a date alone as max allows any time that day; as min, from its start', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-quick-time-menu inline label="Remind me" now="${NOW}" time-zone="${ZONE}" min="2026-11-10" max="2026-11-10"></c2-quick-time-menu>`)
  // Only Tomorrow (10 November, 09:00) falls on that day.
  await expect(rows(page)).toHaveText([/Tomorrow\s*Tue 09:00/, /Pick a date and time…/])
})

test('the trigger clock, the row checks and the calendar of the custom row are parts an app can hide, with no column left', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(
    `<c2-quick-time-menu class="button" label="Snooze until" now="${NOW}" time-zone="${ZONE}"></c2-quick-time-menu>
     <c2-quick-time-menu class="list" inline label="Remind me" now="${NOW}" time-zone="${ZONE}" value="2026-11-10T09:00"></c2-quick-time-menu>`,
  )
  const list = menu(page, 'c2-quick-time-menu.list')
  const button = menu(page, 'c2-quick-time-menu.button').locator('.trigger')
  const checked = list.locator('.item.checked')
  const custom = list.locator('.item.custom')
  const startSpace = async (outer: typeof button) => {
    const box = (await outer.boundingBox())!
    const text = (await outer.locator('.text').boundingBox())!
    return text.x - box.x
  }

  await expect(button.locator('[part="trigger-icon"]')).toBeVisible()
  await expect(checked.locator('[part="check"]')).toBeVisible()
  await expect(custom.locator('[part="custom-icon"]')).toBeVisible()
  // By default: the row's 10px padding, the 16px check or icon and 8px before the text.
  expect(await startSpace(checked)).toBeCloseTo(34, 0)
  expect(await startSpace(list.locator('.item:not(.checked)').first())).toBeCloseTo(34, 0)
  expect(await startSpace(custom)).toBeCloseTo(34, 0)
  const time = (await checked.locator('.time').boundingBox())!
  const row = (await checked.boundingBox())!
  expect(row.x + row.width - (time.x + time.width)).toBeCloseTo(10, 0)

  await page.addStyleTag({
    content: 'c2-quick-time-menu::part(trigger-icon), c2-quick-time-menu::part(check), c2-quick-time-menu::part(custom-icon) { display: none }',
  })
  await expect(button.locator('[part="trigger-icon"]')).toBeHidden()
  await expect(checked.locator('[part="check"]')).toBeHidden()
  await expect(custom.locator('[part="custom-icon"]')).toBeHidden()
  // The texts start at the padding: 10px in a row, 12px and the 1px border in the trigger.
  expect(await startSpace(checked)).toBeCloseTo(10, 0)
  expect(await startSpace(custom)).toBeCloseTo(10, 0)
  expect(await startSpace(button)).toBeCloseTo(13, 0)
  // The time stays at the end of the row.
  const timeAfter = (await checked.locator('.time').boundingBox())!
  expect(timeAfter.x).toBeCloseTo(time.x, 0)
})

test('closing gives the focus back to a trigger that draws no box but takes the focus itself', async ({ page, renderScenario }) => {
  await renderScenario('<c2-quick-time-menu><boxless-trigger slot="trigger"><svg width="8" height="8"></svg>Remind me</boxless-trigger></c2-quick-time-menu>')
  await page.evaluate(() =>
    customElements.define(
      'boxless-trigger',
      class extends HTMLElement {
        constructor() {
          super()
          this.attachShadow({ mode: 'open', delegatesFocus: true }).innerHTML = '<style>:host{display:contents}</style><button><slot></slot></button>'
        }
      },
    ),
  )
  await page.getByRole('button', { name: 'Remind me' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Remind me' })).toBeFocused()
})
