import type { Locator, Page } from '@playwright/test'
import { accessible, expect, props, test, watch } from '../../../../tests/component-fixture'

const field = (host: Locator, label: string) => host.getByLabel(label, { exact: true })
const formValue = (page: Page, name: string) => page.locator('form').evaluate((form, key) => new FormData(form as HTMLFormElement).get(key), name)
const valid = (host: Locator) => host.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())

test('orders the fields by language unless order is set', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-date-fields lang="en-US" aria-label="US"></c2-date-fields>
    <c2-date-fields lang="en-GB" aria-label="GB"></c2-date-fields>
    <c2-date-fields lang="en-US" order="ymd" aria-label="Set"></c2-date-fields>`)
  const labels = (name: string) => page.locator(`c2-date-fields[aria-label="${name}"]`).locator('[part="label"]').allTextContents()
  expect(await labels('US')).toEqual(['Month', 'Day', 'Year'])
  expect(await labels('GB')).toEqual(['Day', 'Month', 'Year'])
  expect(await labels('Set')).toEqual(['Year', 'Month', 'Day'])
  await expect(page.locator('c2-date-fields').first().getByRole('group', { name: 'US' })).toBeVisible()
})

test('publishes an ISO date through events and form data once the three parts make one', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-date-fields name="birthday" order="dmy" aria-label="Date of birth"></c2-date-fields></form>')
  const host = page.locator('c2-date-fields')
  await watch(host, 'input')
  await field(host, 'Day').pressSequentially('7')
  await field(host, 'Month').pressSequentially('3')
  await expect(host).toHaveJSProperty('value', '')
  await field(host, 'Year').pressSequentially('1984')
  await expect(host).toHaveJSProperty('value', '1984-03-07')
  // Not reflected: the attribute stays the authored default, as on a native input.
  await expect(host).not.toHaveAttribute('value')
  await expect(host).toHaveAttribute('data-events', JSON.stringify(Array(6).fill(null)))
  await expect.poll(() => formValue(page, 'birthday')).toBe('1984-03-07')
})

test('fills the fields from value and clears a value that is not a real date', async ({ page, renderScenario }) => {
  await renderScenario('<c2-date-fields order="dmy" value="2001-09-05" aria-label="Issued"></c2-date-fields>')
  const host = page.locator('c2-date-fields')
  await expect(field(host, 'Day')).toHaveValue('5')
  await expect(field(host, 'Month')).toHaveValue('9')
  await expect(field(host, 'Year')).toHaveValue('2001')
  await props(host, { value: '2001-02-30' })
  await expect(host).toHaveJSProperty('value', '')
  await props(host, { value: 'soon' })
  await expect(field(host, 'Day')).toHaveValue('')
})

test('keeps an authored date that is not a real one in the fields and its attribute, and names the day', async ({ page, renderScenario }) => {
  await renderScenario('<c2-date-fields order="dmy" value="2026-02-30" error aria-label="Start date"></c2-date-fields>')
  const host = page.locator('c2-date-fields')
  await expect(field(host, 'Day')).toHaveValue('30')
  await expect(field(host, 'Month')).toHaveValue('2')
  await expect(field(host, 'Year')).toHaveValue('2026')
  await expect(host).toHaveJSProperty('value', '')
  await expect(host).toHaveAttribute('value', '2026-02-30')
  await expect(host.locator('.supporting-text')).toHaveText('Date must be a real date')
  await expect(field(host, 'Day')).toHaveAttribute('aria-invalid', 'true')
})

test('names the wrong part once focus leaves the group', async ({ page, renderScenario }) => {
  await renderScenario('<c2-date-fields order="dmy" aria-label="Date of birth" help="For example, 27 3 2007"></c2-date-fields><button>Next</button>')
  const host = page.locator('c2-date-fields')
  const message = host.locator('.supporting-text')
  await field(host, 'Day').fill('27')
  await field(host, 'Month').fill('13')
  await field(host, 'Year').fill('2007')
  // Still inside the group: the hint stays.
  await expect(message).toHaveText('For example, 27 3 2007')
  await page.keyboard.press('Tab')
  await expect(message).toHaveText('Month must be a number from 1 to 12')
  await expect(message).toHaveClass(/error/)
  await expect(field(host, 'Month')).toHaveAttribute('aria-invalid', 'true')
  await expect(field(host, 'Day')).not.toHaveAttribute('aria-invalid')
  await expect(field(host, 'Month')).toHaveAccessibleDescription('Month must be a number from 1 to 12')
  await accessible(page)

  await field(host, 'Month').fill('2')
  await field(host, 'Day').fill('31')
  await expect(message).toHaveText('Date must be a real date')
  await expect(field(host, 'Day')).toHaveAttribute('aria-invalid', 'true')
  await field(host, 'Day').fill('')
  await expect(message).toHaveText('Date must include a day')
  await field(host, 'Year').fill('')
  await expect(message).toHaveText('Enter a full date')
  await expect(field(host, 'Year')).toHaveAttribute('aria-invalid', 'true')
  await field(host, 'Day').fill('3')
  await field(host, 'Year').fill('07')
  await expect(message).toHaveText('Year must have 4 digits')
  await field(host, 'Year').fill('2007')
  await expect(message).toHaveText('For example, 27 3 2007')
  await expect(host).toHaveJSProperty('value', '2007-02-03')
})

test('reports required, min and max through form validity', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-date-fields name="d" order="dmy" required min="2000-01-01" max="2009-12-31" aria-label="Date"></c2-date-fields></form>')
  const host = page.locator('c2-date-fields')
  expect(await valid(host)).toBe(false)
  await expect(host).toHaveJSProperty('validity.valueMissing', true)
  // An invalid form shows the message without the group being left.
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).requestSubmit())
  await expect(host.locator('.supporting-text')).toHaveText('Enter a date')
  await field(host, 'Day').fill('1')
  await field(host, 'Month').fill('1')
  await field(host, 'Year').fill('1999')
  await expect(host.locator('.supporting-text')).toHaveText('Date must be on or after January 1, 2000')
  await expect(host).toHaveJSProperty('validity.customError', true)
  await expect(host).toHaveJSProperty('value', '1999-01-01')
  await field(host, 'Year').fill('2010')
  await expect(host.locator('.supporting-text')).toHaveText('Date must be on or before December 31, 2009')
  await field(host, 'Year').fill('2005')
  await expect.poll(() => valid(host)).toBe(true)
  await host.evaluate((element) => (element as HTMLElement & { setCustomValidity(m: string): void }).setCustomValidity('Taken'))
  await expect.poll(() => valid(host)).toBe(false)
  await expect(host).toHaveJSProperty('validationMessage', 'Taken')
  await expect(host.locator('.supporting-text')).toHaveText('Taken')
  await expect(host.locator('input[aria-invalid="true"]')).toHaveCount(3)
})

test('shows error-text while error is set, in place of slotted help', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-date-fields error error-text="Must match your passport" aria-label="Date"><span slot="supporting-text">Slotted help</span></c2-date-fields>',
  )
  const host = page.locator('c2-date-fields')
  await expect(host.locator('.supporting-text')).toHaveClass(/error/)
  await expect(host.locator('.supporting-text')).toContainText('Must match your passport')
  await expect(host.getByText('Slotted help')).toBeHidden()
  await expect(host.locator('input[aria-invalid="true"]')).toHaveCount(3)
  await props(host, { error: false })
  await expect(host.locator('input[aria-invalid="true"]')).toHaveCount(0)
  await expect(host.getByText('Slotted help')).toBeVisible()
  // A part-naming message also replaces the slotted help.
  await field(host, 'Month').fill('13')
  await field(host, 'Month').blur()
  await expect(host.locator('.supporting-text')).toContainText('Enter a full date')
  await expect(host.getByText('Slotted help')).toBeHidden()
})

test('reads four-digit years as written and ignores a bound that is not a date', async ({ page, renderScenario }) => {
  await renderScenario('<c2-date-fields order="dmy" min="today" aria-label="Date"></c2-date-fields>')
  const host = page.locator('c2-date-fields')
  await field(host, 'Day').fill('1')
  await field(host, 'Month').fill('1')
  await field(host, 'Year').fill('0050')
  await expect(host).toHaveJSProperty('value', '0050-01-01')
  await expect.poll(() => valid(host)).toBe(true)
})

test('resets to its authored date, restores disabled fieldsets and keeps read-only values', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset><c2-date-fields name="due" order="dmy" value="2026-09-15" aria-label="Due"></c2-date-fields></fieldset></form>')
  const host = page.locator('c2-date-fields')
  await field(host, 'Day').fill('20')
  await expect(host).toHaveJSProperty('value', '2026-09-20')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(field(host, 'Day')).toHaveValue('15')
  await expect(host).toHaveJSProperty('value', '2026-09-15')
  await page.locator('form > fieldset').evaluate((fieldset) => ((fieldset as HTMLFieldSetElement).disabled = true))
  await expect(field(host, 'Day')).toBeDisabled()
  await expect.poll(() => formValue(page, 'due')).toBe(null)
  await page.locator('form > fieldset').evaluate((fieldset) => ((fieldset as HTMLFieldSetElement).disabled = false))
  await props(host, { readOnly: true })
  await expect(field(host, 'Year')).toHaveAttribute('readonly', '')
  await expect.poll(() => formValue(page, 'due')).toBe('2026-09-15')
})

test('moves through the fields with Tab and focuses the first one from focus()', async ({ page, renderScenario }) => {
  await renderScenario('<c2-date-fields order="dmy" autocomplete="bday" aria-label="Date of birth"></c2-date-fields>')
  const host = page.locator('c2-date-fields')
  await host.evaluate((element) => (element as HTMLElement).focus())
  await expect(field(host, 'Day')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(field(host, 'Month')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(field(host, 'Year')).toBeFocused()
  await expect(field(host, 'Day')).toHaveAttribute('autocomplete', 'bday-day')
  await expect(field(host, 'Year')).toHaveAttribute('autocomplete', 'bday-year')
  await expect(field(host, 'Day')).toHaveAttribute('inputmode', 'numeric')
})

test('translates its labels and messages for the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-date-fields aria-label="Date de naissance"></c2-date-fields></div>')
  const host = page.locator('c2-date-fields')
  expect(await host.locator('[part="label"]').allTextContents()).toEqual(['Jour', 'Mois', 'Année'])
  await field(host, 'Jour').fill('3')
  await field(host, 'Mois').fill('14')
  await field(host, 'Année').fill('2001')
  await field(host, 'Année').blur()
  await expect(host.locator('.supporting-text')).toHaveText('Le mois doit être un nombre de 1 à 12')
})

test('takes its name and error from an enclosing form field', async ({ page, renderScenario }) => {
  await renderScenario('<c2-form-field label="Date of birth" validate-on="blur"><c2-date-fields order="dmy" required></c2-date-fields></c2-form-field>')
  const host = page.locator('c2-date-fields')
  await expect(host.getByRole('group', { name: 'Date of birth' })).toBeVisible()
  await field(host, 'Day').fill('40')
  await field(host, 'Month').fill('1')
  await field(host, 'Year').fill('2000')
  await field(host, 'Year').blur()
  await expect(page.locator('c2-form-field')).toContainText('Day must be a number from 1 to 31')
  // The field draws the message; the control does not repeat it.
  await expect(host.locator('.supporting-text')).toBeHidden()
  await expect(field(host, 'Day')).toHaveAttribute('aria-invalid', 'true')
})

test("a page's silent form.checkValidity() shows no message; a submit attempt does", async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-date-fields name="d" order="dmy" required aria-label="Date"></c2-date-fields><button>Save</button></form>')
  const host = page.locator('c2-date-fields')
  // A page that enables its submit button from the form's validity checks it on load.
  await page.locator('form').evaluate(async (form: HTMLFormElement) => {
    form.checkValidity()
    await new Promise((resolve) => setTimeout(resolve))
  })
  await expect(host.locator('.supporting-text')).not.toHaveText('Enter a date')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(host.locator('.supporting-text')).toHaveText('Enter a date')
})
