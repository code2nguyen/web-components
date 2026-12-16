import AxeBuilder from '@axe-core/playwright'
import { test, expect, accessible, watch } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
import type { DateStrip } from '../src/date-strip'

const strip = (page: Page) => page.locator('c2-date-strip')
const value = (page: Page) => strip(page).evaluate((element: DateStrip) => element.value)
const days = (page: Page) => page.getByRole('listbox').getByRole('option')

test.beforeEach(async ({ page }) => {
  // Wednesday 14 October 2026.
  await page.clock.setFixedTime(new Date('2026-10-14T10:00:00'))
})

test("shows the week holding today from the locale's first day, today marked, with weekday and number", async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="en-GB"><c2-date-strip></c2-date-strip></div>`)
  await expect(days(page)).toHaveCount(7)
  await expect(days(page).first()).toHaveAccessibleName('Mon 12, October 2026')
  await expect(page.getByRole('option', { name: 'Wed 14, October 2026' })).toHaveAttribute('aria-current', 'date')
  await expect(days(page).first()).toContainText(/Mon\s*12/)
  await expect(strip(page).locator('[part="title"]')).toHaveText('October 2026')
  await accessible(page)
  // Each day's name starts with the text it shows (WCAG 2.5.3, Label in Name).
  expect((await new AxeBuilder({ page }).withRules(['label-content-name-mismatch']).analyze()).violations).toEqual([])

  // A US week starts on Sunday.
  await renderScenario(`<div lang="en-US"><c2-date-strip></c2-date-strip></div>`)
  await expect(days(page).first()).toHaveAccessibleName('Sun 11, October 2026')
})

test('a click picks the day, fires input then change, and the form receives it', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-date-strip name="day" required></c2-date-strip></form>`)
  expect(await strip(page).evaluate((element: DateStrip) => element.validationMessage)).toBe('Please choose a day.')
  await watch(strip(page), 'change')
  await page.getByRole('option', { name: / 16, October 2026/ }).click()
  expect(await value(page)).toBe('2026-10-16')
  await expect(page.getByRole('option', { name: / 16, October 2026/ })).toHaveAttribute('aria-selected', 'true')
  expect(JSON.parse((await strip(page).getAttribute('data-events'))!)).toEqual([{ value: '2026-10-16' }])
  expect(await page.locator('form').evaluate((form: HTMLFormElement) => Object.fromEntries(new FormData(form)))).toEqual({ day: '2026-10-16' })
})

test('the arrows move by day and page on at the ends; the paging buttons move a week; Enter picks', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="en-US"><c2-date-strip value="2026-10-17"></c2-date-strip></div>`)
  await page.getByRole('option', { name: / 17, October 2026/ }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('option', { name: / 18, October 2026/ })).toBeFocused()
  await expect(days(page).first()).toHaveAccessibleName(/ 18, October 2026/)
  await page.keyboard.press('End')
  await expect(page.getByRole('option', { name: / 24, October 2026/ })).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await value(page)).toBe('2026-10-24')
  await page.getByRole('button', { name: 'Later days' }).click()
  await expect(days(page).first()).toHaveAccessibleName(/ 25, October 2026/)
  await expect(strip(page).locator('[part="title"]')).toHaveText('October 2026')
  await page.getByRole('button', { name: 'Later days' }).click()
  await expect(strip(page).locator('[part="title"]')).toHaveText('November 2026')
})

test('markers are read with their day; min and max disable days and stop the paging; text follows the language', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div lang="fr"><c2-date-strip min="2026-10-13" max="2026-10-17" markers='["2026-10-14",{"date":"2026-10-15","label":"2 séances"}]'></c2-date-strip></div>`,
  )
  await expect(page.getByRole('listbox', { name: 'Choisir un jour' })).toBeVisible()
  await expect(page.getByRole('option', { name: 'mer. 14, octobre 2026, a des événements' })).toBeVisible()
  await expect(page.getByRole('option', { name: 'jeu. 15, octobre 2026, 2 séances' })).toBeVisible()
  await expect(page.getByRole('option', { name: 'lun. 12, octobre 2026' })).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('button', { name: 'Jours précédents' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Jours suivants' })).toBeDisabled()
  await page.getByRole('option', { name: 'lun. 12, octobre 2026' }).click({ force: true })
  expect(await value(page)).toBe('')
  await accessible(page)
})

test('a disabled strip is out of the tab order, and the keys do not move onto a day outside max', async ({ page, renderScenario }) => {
  await renderScenario(`<button>Before</button><c2-date-strip disabled></c2-date-strip><button>After</button>`)
  await page.getByRole('button', { name: 'Before' }).focus()
  // The paging buttons are disabled too, so one Tab goes straight past the strip.
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'After' })).toBeFocused()

  await renderScenario(`<div lang="en-US"><c2-date-strip value="2026-10-15" max="2026-10-15"></c2-date-strip></div>`)
  await page.getByRole('option', { name: / 15, October 2026/ }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('option', { name: / 15, October 2026/ })).toBeFocused()
})

test('in a row too narrow for every day, the picked day is scrolled into sight', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="width:180px"><c2-date-strip value="2026-10-17" start="2026-10-11"></c2-date-strip></div>`)
  await expect(page.getByRole('option', { name: / 17, October 2026/ })).toBeInViewport()
  const scrolled = await strip(page).evaluate((element) => element.shadowRoot!.querySelector<HTMLElement>('.days')!.scrollLeft)
  expect(scrolled).toBeGreaterThan(0)
})

test('disabled dates cannot be picked and the arrows step over them; paging fires range-change with the days shown', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="en-US"><c2-date-strip value="2026-10-13" disabled-dates="2026-10-14;2026-10-15"></c2-date-strip></div>`)
  await watch(strip(page), 'range-change')
  await expect(page.getByRole('option', { name: / 14, October 2026/ })).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('option', { name: / 14, October 2026/ }).click({ force: true })
  expect(await value(page)).toBe('2026-10-13')
  await page.getByRole('option', { name: / 13, October 2026/ }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('option', { name: / 16, October 2026/ })).toBeFocused()
  await page.getByRole('button', { name: 'Later days' }).click()
  expect(JSON.parse((await strip(page).getAttribute('data-events'))!)).toEqual([{ start: '2026-10-18', end: '2026-10-24' }])
})

test('a disabled date given with a reason is read with it, from the attribute or the property', async ({ page, renderScenario }) => {
  // An en-US week: Sunday 11 to Saturday 17 October.
  const closed = JSON.stringify([{ date: '2026-10-11', label: 'Closed on Sundays' }, '2026-10-15'])
  await renderScenario(
    `<div lang="en-US"><c2-date-strip value="2026-10-13" disabled-dates='${closed}' markers='[{"date":"2026-10-11","label":"2 events"}]'></c2-date-strip></div>`,
  )
  await expect(page.getByRole('option', { name: 'Sun 11, October 2026, 2 events, Closed on Sundays' })).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('option', { name: 'Thu 15, October 2026' })).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('option', { name: / 14, October 2026/ }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('option', { name: / 16, October 2026/ })).toBeFocused()
  await strip(page).evaluate((element: DateStrip) => (element.disabledDates = [{ date: '2026-10-16', label: 'Holiday' }]))
  await expect(page.getByRole('option', { name: 'Fri 16, October 2026, Holiday' })).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('option', { name: 'Thu 15, October 2026' })).not.toHaveAttribute('aria-disabled', 'true')
})

test('disabled dates written with spaces around the separator are closed', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="en-US"><c2-date-strip value="2026-10-13" disabled-dates="2026-10-15; 2026-10-16"></c2-date-strip></div>`)
  await expect(page.getByRole('option', { name: / 16, October 2026/ })).toHaveAttribute('aria-disabled', 'true')
})

test('a disabled date reason follows the language', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div lang="fr"><c2-date-strip value="2026-10-13" disabled-dates='[{"date":"2026-10-18","label":"Fermé le dimanche"}]'></c2-date-strip></div>`,
  )
  // A French week runs Monday 12 to Sunday 18 October.
  await expect(page.getByRole('option', { name: /^dim\. 18, octobre 2026, Fermé le dimanche$/ })).toHaveAttribute('aria-disabled', 'true')
})

test('Home and End land on the nearest day inside min and max', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="en-GB"><c2-date-strip value="2026-10-15" min="2026-10-14" max="2026-10-16"></c2-date-strip></div>`)
  await page.getByRole('option', { name: / 15, October 2026/ }).focus()
  await page.keyboard.press('Home')
  await expect(page.getByRole('option', { name: / 14, October 2026/ })).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByRole('option', { name: / 16, October 2026/ })).toBeFocused()
})

test('a day closed after it was picked is not submitted and does not answer required', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-date-strip name="day" required value="2026-10-15"></c2-date-strip></form>`)
  const state = () =>
    strip(page).evaluate((element: DateStrip) => ({
      valid: element.checkValidity(),
      submitted: new FormData(element.closest('form')!).get('day'),
      message: element.validationMessage,
    }))
  expect(await state()).toEqual({ valid: true, submitted: '2026-10-15', message: '' })
  await strip(page).evaluate((element: DateStrip) => (element.disabledDates = ['2026-10-15']))
  await expect.poll(state).toEqual({ valid: false, submitted: null, message: 'The chosen day is no longer available. Please choose another.' })
})

test('each paging button hides through its own part, and both through navigation, leaving no space', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="en-GB" style="width: 360px"><c2-date-strip></c2-date-strip></div>`)
  const host = strip(page)
  const previous = host.locator('[part~="previous-button"]')
  const next = host.locator('[part~="next-button"]')
  const header = host.locator('[part="header"]')
  const paging = host.locator('.paging')
  await expect(previous).toBeVisible()
  await expect(next).toBeVisible()
  await expect(host.locator('[part~="navigation"]')).toHaveCount(2)
  // The default look: 2px between the buttons, which end the header.
  const size = (await next.boundingBox())!.width
  const headerBox = (await header.boundingBox())!
  expect((await next.boundingBox())!.x - (await previous.boundingBox())!.x).toBeCloseTo(size + 2, 0)
  expect((await next.boundingBox())!.x + size).toBeCloseTo(headerBox.x + headerBox.width, 0)
  expect((await paging.boundingBox())!.width).toBeCloseTo(2 * size + 2 + 8, 0)

  await page.addStyleTag({ content: `c2-date-strip::part(previous-button) { display: none }` })
  await expect(previous).toBeHidden()
  await expect(next).toBeVisible()
  expect((await next.boundingBox())!.x + size).toBeCloseTo(headerBox.x + headerBox.width, 0)
  expect((await paging.boundingBox())!.width).toBeCloseTo(size + 2, 0)

  await page.addStyleTag({ content: `c2-date-strip::part(navigation) { display: none }` })
  await expect(next).toBeHidden()
  // Nothing is left of the buttons: the header is the title's line.
  expect((await paging.boundingBox())!.width).toBeCloseTo(0, 1)
  expect((await header.boundingBox())!.height).toBeCloseTo((await host.locator('[part="title"]').boundingBox())!.height, 0)
  expect((await header.boundingBox())!.height).toBeLessThan(headerBox.height)
})

test('maintains contrast on a pale page', async ({ page, renderScenario }) => {
  await renderScenario('<c2-date-strip value="2026-12-16"></c2-date-strip>')
  await page.addStyleTag({ content: 'body { background: #f3f5fa }' })
  await accessible(page)
})
