import { test, expect, accessible, watch, axInvalid } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

type Picker = HTMLElement & { value: string; date: string }

const picker = (page: Page) => page.locator('c2-time-slot-picker')
const value = (page: Page) => picker(page).evaluate((element: Picker) => element.value)
const events = async (page: Page) => JSON.parse((await picker(page).getAttribute('data-events'))!)

// Wednesday 14 October 2026: free times at 09:00, 09:30 and 14:00, 18:00 taken; nothing on the 15th; one time on the 16th.
const SLOTS = JSON.stringify([
  { start: '2026-10-14T09:00:00Z', end: '2026-10-14T09:30:00Z' },
  { start: '2026-10-14T09:30:00Z', end: '2026-10-14T10:00:00Z' },
  { start: '2026-10-14T14:00:00Z', end: '2026-10-14T14:30:00Z' },
  { start: '2026-10-14T18:00:00Z', end: '2026-10-14T18:30:00Z', available: false },
  { start: '2026-10-16T10:00:00Z', end: '2026-10-16T10:30:00Z' },
])

const scenario = (attributes = '', lang = 'en-GB', zone = 'UTC') =>
  `<div lang="${lang}"><c2-time-slot-picker time-zone="${zone}" slots='${SLOTS}' ${attributes}></c2-time-slot-picker></div>`

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-14T08:00:00Z'))
})

test('shows the first free day, its times grouped by period in the zone, taken ones named as such, booked days without a dot', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(scenario())
  await expect(picker(page)).toHaveHostAria('role', 'group')
  await expect(picker(page)).toHaveHostAria('aria-label', 'Choose a time')
  await expect(page.getByRole('option', { name: /^Wed 14, October 2026/ })).toHaveAttribute('aria-selected', 'true')
  // The 15th is fully booked: no dot, but it can still be picked (see the next test).
  await expect(page.getByRole('option', { name: /^Thu 15, October 2026$/ })).not.toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('option', { name: /^Fri 16, October 2026, times available$/ })).toBeVisible()
  await expect(page.getByRole('listbox', { name: 'Morning' }).getByRole('option')).toHaveText([/^0?9:00$/, /^0?9:30$/])
  await expect(page.getByRole('listbox', { name: 'Afternoon' }).getByRole('option')).toHaveText([/^14:00$/])
  // A time reached by Tab is heard with its day: the list box is named with it.
  await expect(page.getByRole('listbox', { name: /^Morning, Wednesday,? 14 October$/ })).toBeVisible()
  await expect(page.getByRole('listbox', { name: 'Evening' }).getByRole('option', { name: '18:00, unavailable' })).toHaveAttribute('aria-disabled', 'true')
  await expect(picker(page).locator('[part="zone"]')).toHaveText('Times in Coordinated Universal Time')
  await accessible(page)
})

test('a click picks the time: input then change with the slot, and the form receives its start', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en-GB"><c2-time-slot-picker name="when" required time-zone="UTC" slots='${SLOTS}'></c2-time-slot-picker></form>`)
  await watch(picker(page), 'change')
  expect(await picker(page).evaluate((element: Picker & { checkValidity(): boolean }) => element.checkValidity())).toBe(false)
  await page.getByRole('option', { name: /^0?9:30$/ }).click()
  expect(await value(page)).toBe('2026-10-14T09:30:00Z')
  await expect(page.getByRole('option', { name: /^0?9:30$/ })).toHaveAttribute('aria-selected', 'true')
  expect(await events(page)).toEqual([{ value: '2026-10-14T09:30:00Z', slot: { start: '2026-10-14T09:30:00Z', end: '2026-10-14T10:00:00Z' } }])
  expect(await page.locator('form').evaluate((form: HTMLFormElement) => new FormData(form).get('when'))).toBe('2026-10-14T09:30:00Z')
  await page.getByRole('option', { name: '18:00, unavailable' }).click({ force: true })
  expect(await value(page)).toBe('2026-10-14T09:30:00Z')
})

test('a day with no free time offers the next one; showing a day fires date-change', async ({ page, renderScenario }) => {
  await renderScenario(scenario('date="2026-10-13"'))
  await watch(picker(page), 'date-change')
  await expect(picker(page).locator('[part="empty"]')).toContainText(/No times on Tuesday,? 13 October/)
  await page.getByRole('button', { name: /Next available: Wednesday,? 14 October/ }).click()
  await expect(page.getByRole('listbox', { name: 'Morning' })).toBeVisible()
  await page.getByRole('option', { name: /^Fri 16, October 2026/ }).click()
  await expect(page.getByRole('option', { name: /^10:00$/ })).toBeVisible()
  expect(await events(page)).toEqual([{ date: '2026-10-14' }, { date: '2026-10-16' }])
})

test('the next available day stays within min', async ({ page, renderScenario }) => {
  // The 14th has free times but lies before min: the offer skips to the 16th.
  await renderScenario(scenario('date="2026-10-13" min="2026-10-15"'))
  await expect(page.getByRole('button', { name: /Next available: Friday,? 16 October/ })).toBeVisible()
})

test('the times have one tab stop; the arrows move across groups and step over taken times; Enter picks', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  await page.getByRole('option', { name: /^0?9:00$/ }).focus()
  await expect(page.getByRole('option', { name: /^0?9:30$/ })).toHaveAttribute('tabindex', '-1')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('option', { name: /^14:00$/ })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('option', { name: /^14:00$/ })).toBeFocused()
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  expect(await value(page)).toBe('2026-10-14T09:00:00Z')
})

test('times are filed under their day in the time zone shown; show-end shows the range; group-by none lists one group', async ({ page, renderScenario }) => {
  await renderScenario(scenario('show-end group-by="none"', 'en-GB', 'Asia/Tokyo'))
  // 18:00 UTC on the 14th is 03:00 on the 15th in Tokyo.
  await expect(page.getByRole('listbox', { name: /^Times on Wednesday,? 14 October/ }).getByRole('option')).toHaveText([
    /18:00\s*–\s*18:30/,
    /18:30\s*–\s*19:00/,
    /23:00\s*–\s*23:30/,
  ])
  // Its only time on the 15th is taken, so the 15th is booked: picked, it says so and offers the next free day.
  await page.getByRole('option', { name: /^Thu 15, October 2026$/ }).click()
  await expect(picker(page).locator('[part="empty"]')).toContainText(/No times on Thursday,? 15 October/)
})

test('a fully booked day can be picked: it says there are no times and offers the next free day', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  await watch(picker(page), 'date-change')
  await page.getByRole('option', { name: /^Thu 15, October 2026$/ }).click()
  await expect(picker(page).locator('[part="empty"]')).toContainText(/No times on Thursday,? 15 October/)
  await expect(picker(page).locator('[role="status"]')).toHaveText(/No times on Thursday,? 15 October/)
  expect(await events(page)).toEqual([{ date: '2026-10-15' }])
  await page.getByRole('button', { name: /Next available: Friday,? 16 October/ }).click()
  await expect(page.getByRole('listbox', { name: /Friday,? 16 October/ }).first()).toBeVisible()
})

test('loading shows a busy list; text follows the language', async ({ page, renderScenario }) => {
  await renderScenario(scenario('loading', 'fr'))
  await expect(page.getByRole('listbox', { name: 'Chargement des horaires' })).toHaveAttribute('aria-busy', 'true')
  await picker(page).evaluate((element: Picker & { loading: boolean }) => (element.loading = false))
  await expect(page.getByRole('listbox', { name: 'Matin' }).getByRole('option')).toHaveText([/^0?9:00$/, /^0?9:30$/])
  await expect(page.getByRole('listbox', { name: /^Matin, mercredi 14 octobre$/ })).toBeVisible()
  await expect(picker(page)).toHaveHostAria('aria-label', 'Choisir un horaire')
  await expect(page.getByRole('option', { name: '18:00, indisponible' })).toBeVisible()
})

test('slots that arrive after the picker renders move it to their first free day, and set from outside the strip reports the days shown', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(`<div lang="en-GB"><c2-time-slot-picker time-zone="UTC"></c2-time-slot-picker></div>`)
  await watch(picker(page), 'range-change')
  await picker(page).evaluate(
    (element: Picker & { slots: unknown }, slots) => (element.slots = JSON.parse(slots)),
    JSON.stringify([{ start: '2026-10-27T09:00:00Z' }]),
  )
  await expect(page.getByRole('option', { name: /^Tue 27, October 2026/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('option', { name: /^0?9:00$/ })).toBeVisible()
  expect(await events(page)).toEqual([{ start: '2026-10-26', end: '2026-11-01' }])
})

test('a required picker with no value is not announced as invalid before the user does anything', async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(`<form lang="en-GB"><c2-time-slot-picker required label="Time" time-zone="UTC" slots='${SLOTS}'></c2-time-slot-picker></form>`)
  await expect(page.getByRole('listbox', { name: 'Morning' })).toBeVisible()
  expect(await picker(page).evaluate((element: Picker & { checkValidity(): boolean }) => element.checkValidity())).toBe(false)
  // A page that checks its form to enable a submit button reports nothing either.
  expect(await page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(false)
  await expect(page.getByRole('listbox', { name: /^Morning/ })).not.toHaveAttribute('aria-invalid', 'true')
  expect(await axInvalid(page, 'group', 'Time')).not.toBe('true')
})

test('disabled-dates closes days with their reason: no times there, skipped for the first day shown and the next available', async ({
  page,
  renderScenario,
}) => {
  const closed = JSON.stringify([{ date: '2026-10-14', label: 'Closed for training' }])
  await renderScenario(scenario(`disabled-dates='${closed}'`))
  // The 14th has free times but is closed: the picker opens on the 16th, the next day with one.
  await expect(page.getByRole('option', { name: /^Wed 14, October 2026, Closed for training$/ })).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('option', { name: /^Fri 16, October 2026/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('option', { name: /^10:00$/ })).toBeVisible()
  // Shown anyway through `date`, it offers no times and jumps to the next open day.
  await picker(page).evaluate((element: Picker) => (element.date = '2026-10-14'))
  await expect(picker(page).locator('[part="empty"]')).toContainText(/No times on Wednesday,? 14 October/)
  await expect(page.getByRole('button', { name: /Next available: Friday,? 16 October/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /^0?9:00$/ })).toHaveCount(0)
})

test('a value on a day closed afterwards is not submitted and does not answer required', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en-GB"><c2-time-slot-picker name="when" required time-zone="UTC" slots='${SLOTS}'></c2-time-slot-picker></form>`)
  await page.getByRole('option', { name: /^0?9:30$/ }).click()
  const state = () =>
    picker(page).evaluate((element: Picker & { checkValidity(): boolean }) => ({
      valid: element.checkValidity(),
      submitted: new FormData(element.closest('form')!).get('when'),
    }))
  expect(await state()).toEqual({ valid: true, submitted: '2026-10-14T09:30:00Z' })
  await picker(page).evaluate((element: Picker & { disabledDates: string[] }) => (element.disabledDates = ['2026-10-14']))
  // The picker moves on to the next open day.
  await expect(page.getByRole('option', { name: /^10:00$/ })).toBeVisible()
  expect(await state()).toEqual({ valid: false, submitted: null })
  expect(await picker(page).evaluate((element: Picker & { validationMessage: string }) => element.validationMessage)).toBe(
    'The chosen time is no longer available. Please choose another.',
  )
})

test('closed days stay closed in the row of days while loading', async ({ page, renderScenario }) => {
  await renderScenario(scenario(`loading disabled-dates='[{"date":"2026-10-15","label":"Closed for training"}]'`))
  await expect(page.getByRole('option', { name: /^Thu 15, October 2026, Closed for training$/ })).toHaveAttribute('aria-disabled', 'true')
})

test('a standalone picker is announced as invalid once reportValidity() reported it, and not after a time is picked', async ({
  page,
  renderScenario,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(`<form lang="en-GB"><c2-time-slot-picker required label="Time" time-zone="UTC" slots='${SLOTS}'></c2-time-slot-picker></form>`)
  await picker(page).evaluate((element: Picker & { reportValidity(): boolean }) => element.reportValidity())
  await expect.poll(() => axInvalid(page, 'group', 'Time')).toBe('true')
  // The times say so too, where the screen reader is.
  await expect(page.getByRole('listbox', { name: /^Morning/ })).toHaveAttribute('aria-invalid', 'true')
  await page.getByRole('option', { name: /^0?9:30$/ }).click()
  await expect(page.getByRole('listbox', { name: /^Morning/ })).not.toHaveAttribute('aria-invalid', 'true')
  // A custom message reported, then withdrawn: the times follow at once.
  await picker(page).evaluate((element: Picker & { setCustomValidity(message: string): void; reportValidity(): boolean }) => {
    element.setCustomValidity('Too late')
    element.reportValidity()
  })
  await expect(page.getByRole('listbox', { name: /^Morning/ })).toHaveAttribute('aria-invalid', 'true')
  await picker(page).evaluate((element: Picker & { setCustomValidity(message: string): void }) => element.setCustomValidity(''))
  await expect(page.getByRole('listbox', { name: /^Morning/ })).not.toHaveAttribute('aria-invalid', 'true')
  await expect.poll(() => axInvalid(page, 'group', 'Time')).not.toBe('true')
})

test('a value whose slot is no longer loaded is still dropped when its day closes', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en-GB"><c2-time-slot-picker name="when" required time-zone="UTC" slots='${SLOTS}'></c2-time-slot-picker></form>`)
  await page.getByRole('option', { name: /^0?9:30$/ }).click()
  // The app pages on and loads that week only, then closes the 14th.
  await picker(page).evaluate((element: Picker & { slots: unknown; disabledDates: string[] }) => {
    element.slots = [{ start: '2026-10-21T09:00:00Z' }]
    element.disabledDates = ['2026-10-14']
  })
  await expect
    .poll(() =>
      picker(page).evaluate((element: Picker & { checkValidity(): boolean }) => ({
        valid: element.checkValidity(),
        submitted: new FormData(element.closest('form')!).get('when'),
      })),
    )
    .toEqual({ valid: false, submitted: null })
})

test("a page's silent form.checkValidity() leaves a required picker with no value unannounced", async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(
    `<form lang="en-GB"><c2-time-slot-picker required label="Time" time-zone="UTC" slots='${SLOTS}'></c2-time-slot-picker><button>Book</button></form>`,
  )
  await page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())
  await expect(page.getByRole('listbox', { name: /^Morning/ })).not.toHaveAttribute('aria-invalid', 'true')
  expect(await axInvalid(page, 'group', 'Time')).not.toBe('true')
})

test('a failed submit announces a required picker with no value as invalid', async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(
    `<form lang="en-GB"><c2-time-slot-picker required label="Time" time-zone="UTC" slots='${SLOTS}'></c2-time-slot-picker><button>Book</button></form>`,
  )
  await page.getByRole('button', { name: 'Book' }).click()
  await expect.poll(() => axInvalid(page, 'group', 'Time')).toBe('true')
  await expect(page.getByRole('listbox', { name: /^Morning/ })).toHaveAttribute('aria-invalid', 'true')
})

test('reportValidity() right after insertion, before the first render, reports a required time-slot-picker with no value', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const result = await page.locator('form').evaluate((form: HTMLFormElement) => {
    const element = document.createElement('c2-time-slot-picker') as HTMLElement & { required: boolean; reportValidity(): boolean }
    element.required = true
    form.append(element)
    return element.reportValidity()
  })
  expect(result).toBe(false)
})

test('range-change is the picker’s own event, fired once', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="en-GB"><c2-time-slot-picker time-zone="UTC"></c2-time-slot-picker></div>`)
  await picker(page).evaluate((element: Picker & { slots: unknown }) => {
    const origins: string[] = []
    Object.assign(window, { origins })
    document.addEventListener('range-change', (event) => origins.push((event.composedPath()[0] as Element).localName))
    element.slots = [{ start: '2026-10-27T09:00:00Z' }]
  })
  await expect(page.getByRole('option', { name: /^0?9:00$/ })).toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as unknown as { origins: string[] }).origins)).toEqual(['c2-time-slot-picker'])
})
