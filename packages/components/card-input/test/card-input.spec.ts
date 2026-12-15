import { test, expect, accessible, watch, axInvalid } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
import type { CardInput } from '../src/card-input'

const card = (page: Page) => page.locator('c2-card-input')
const number = (page: Page) => page.getByRole('textbox', { name: 'Card number' })
const expiry = (page: Page) => page.getByRole('textbox', { name: 'Expiry date (MM / YY)' })
const cvc = (page: Page) => page.getByRole('textbox', { name: 'Security code' })

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-14T10:00:00'))
})

test('formats the number as its brand prints it, shows the brand, and moves on to the expiry and the code', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-card-input></c2-card-input>`)
  await expect(card(page)).toHaveHostAria('role', 'group')
  await expect(card(page)).toHaveHostAria('aria-label', 'Card details')
  await watch(card(page), 'card-change')
  await number(page).pressSequentially('4242424242424242')
  await expect(number(page)).toHaveValue('4242 4242 4242 4242')
  await expect(card(page).locator('[part="badge"]')).toHaveText('Visa')
  await expect(expiry(page)).toBeFocused()
  await page.keyboard.type('1228')
  await expect(expiry(page)).toHaveValue('12 / 28')
  await expect(cvc(page)).toBeFocused()
  await page.keyboard.type('123')
  const changes = await card(page).getAttribute('data-events')
  // The number is never in an event.
  expect(changes).not.toContain('42424242')
  expect(JSON.parse(changes!).at(-1)).toEqual({ brand: 'visa', complete: true, error: '', last4: '4242' })
  expect(await card(page).evaluate((element: CardInput) => element.getCardDetails())).toEqual({
    number: '4242424242424242',
    expMonth: 12,
    expYear: 2028,
    cvc: '123',
    brand: 'visa',
  })
  expect(await card(page).evaluate((element: CardInput) => element.getAttributeNames())).not.toContain('value')
  await accessible(page)
})

test('an Amex number is spaced 4-6-5 with a 4-digit code; a pasted number keeps only its digits', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-card-input></c2-card-input>`)
  await number(page).fill('3782-822463 10005')
  await expect(number(page)).toHaveValue('3782 822463 10005')
  await expect(card(page).locator('[part="badge"]')).toHaveText('Amex')
  await expect(cvc(page)).toHaveAttribute('maxlength', '4')
  await expect(cvc(page)).toHaveAttribute('placeholder', '1234')
})

test('problems show when a part is left: an invalid number, a past expiry, a brand not accepted', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-card-input brands="visa;amex"></c2-card-input>`)
  await number(page).pressSequentially('4242424242424241')
  await expect(card(page).locator('[part="error"]')).toHaveCount(0)
  await expiry(page).focus()
  await expect(card(page).locator('[part="error"]')).toHaveText('Your card number is invalid.')
  await expect(number(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(number(page)).toHaveAccessibleDescription('Your card number is invalid.')
  await number(page).fill('4242424242424242')
  await expiry(page).fill('0120')
  await cvc(page).focus()
  await expect(card(page).locator('[part="error"]')).toHaveText("Your card's expiry date is in the past.")
  await number(page).fill('5555555555554444')
  await expect(card(page).locator('[part="error"]')).toHaveText('Mastercard cards are not accepted.')
  expect(await card(page).evaluate((element: CardInput) => element.checkValidity())).toBe(false)
})

test('backspace over a space takes the digit before it; at the start of a part it goes back to the one before', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-card-input></c2-card-input>`)
  await number(page).pressSequentially('42424')
  await expect(number(page)).toHaveValue('4242 4')
  await page.keyboard.press('Backspace')
  await expect(number(page)).toHaveValue('4242')
  await number(page).evaluate((input: HTMLInputElement) => input.setSelectionRange(5, 5))
  await expiry(page).pressSequentially('4')
  await expect(expiry(page)).toHaveValue('04')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await expect(number(page)).toBeFocused()
})

test('under a name the form receives the card; required asks for one; a reset empties it', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-card-input name="card" required></c2-card-input><button type="reset">Reset</button></form>`)
  const form = page.locator('form')
  expect(await form.evaluate((element: HTMLFormElement) => element.checkValidity())).toBe(false)
  expect(await card(page).evaluate((element: CardInput) => element.validity.valueMissing)).toBe(true)
  await number(page).fill('4242424242424242')
  await expiry(page).fill('1228')
  await cvc(page).fill('123')
  expect(await form.evaluate((element: HTMLFormElement) => [...new FormData(element).entries()])).toEqual([
    ['card[number]', '4242424242424242'],
    ['card[expiry]', '2028-12'],
    ['card[cvc]', '123'],
  ])
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(number(page)).toHaveValue('')
  expect(await form.evaluate((element: HTMLFormElement) => [...new FormData(element).entries()])).toEqual([])
})

test('text follows the language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr"><c2-card-input></c2-card-input></div>`)
  await expect(card(page)).toHaveHostAria('aria-label', 'Coordonnées de la carte')
  await page.getByRole('textbox', { name: 'Numéro de carte' }).pressSequentially('4242')
  await page.getByRole('textbox', { name: "Date d'expiration (MM / AA)" }).focus()
  await expect(card(page).locator('[part="error"]')).toHaveText('Le numéro de carte est incomplet.')
})

test('a four-digit year is read as such; a code is cut to the new brand; Delete steps over a space', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-card-input></c2-card-input>`)
  await expiry(page).fill('12/2028')
  await expect(expiry(page)).toHaveValue('12 / 28')
  await number(page).fill('378282246310005')
  await cvc(page).fill('1234')
  await number(page).fill('4242424242424242')
  await expect(cvc(page)).toHaveValue('123')
  await number(page).focus()
  await number(page).evaluate((input: HTMLInputElement) => input.setSelectionRange(4, 4))
  await page.keyboard.press('Delete')
  await expect(number(page)).toHaveValue('4242 2424 2424 242')
})

test('with brands limited, a number of a network the field does not know is refused', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-card-input brands="visa"></c2-card-input>`)
  // Passes the Luhn check, matches no brand.
  await number(page).fill('9'.repeat(15) + '5')
  await expiry(page).focus()
  await expect(card(page).locator('[part="error"]')).toHaveText('This card type is not accepted.')
})

test('a required empty card is not announced as invalid before the user does anything', async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input></form>`)
  await expect(number(page)).toBeVisible()
  expect(await card(page).evaluate((element: CardInput) => element.checkValidity())).toBe(false)
  expect(await page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(false)
  expect(await axInvalid(page, 'group', 'Card')).not.toBe('true')
})

test('a required empty card is announced as invalid once reportValidity() reported it', async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input></form>`)
  await card(page).evaluate((element: CardInput) => element.reportValidity())
  await expect.poll(() => axInvalid(page, 'group', 'Card')).toBe('true')
})

test('a reported missing card shows its error as well as announcing it', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input></form>`)
  await card(page).evaluate((element: CardInput) => element.reportValidity())
  await expect(card(page).locator('[part="field"]')).toHaveClass(/field--invalid/)
})

test('a reported missing card marks and describes the number, where the focus goes', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input></form>`)
  await card(page).evaluate((element: CardInput) => element.reportValidity())
  await expect(number(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(number(page)).toHaveAccessibleDescription(/Please enter your card details/)
})

test('a reported started card shows the problem of a part not left yet', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input></form>`)
  await number(page).fill('4242424242424242')
  await card(page).evaluate((element: CardInput) => element.reportValidity())
  await expect(expiry(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(card(page).locator('[part="error"]')).toBeVisible()
})

test('a disabled card shows no reported error', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input></form>`)
  await card(page).evaluate((element: CardInput) => {
    element.reportValidity()
    element.disabled = true
  })
  await expect(card(page).locator('[part="error"]')).toHaveCount(0)
})

test('reportValidity marks the number invalid before it moves the focus there', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input></form>`)
  const marked = await card(page).evaluate((element: CardInput) => {
    let invalidOnFocus: string | null = null
    element.shadowRoot!.addEventListener('focusin', (event) => (invalidOnFocus = (event.target as HTMLElement).getAttribute('aria-invalid')), { once: true })
    element.reportValidity()
    return invalidOnFocus
  })
  expect(marked).toBe('true')
})

test('a reported custom message is the error shown, as in the validity', async ({ page, renderScenario }) => {
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input></form>`)
  await number(page).fill('4242')
  await expiry(page).focus()
  await card(page).evaluate((element: CardInput) => {
    element.setCustomValidity('Card declined')
    element.reportValidity()
  })
  await expect(card(page).locator('[part="error"]')).toHaveText('Card declined')
})

test("a page's silent form.checkValidity() shows nothing; a failed submit shows and announces the missing card", async ({
  page,
  renderScenario,
  browserName,
}) => {
  await renderScenario(`<form lang="en"><c2-card-input required label="Card"></c2-card-input><button>Pay</button></form>`)
  // A page that enables its submit button from the form's validity checks it on load.
  await page.locator('form').evaluate(async (form: HTMLFormElement) => {
    form.checkValidity()
    await new Promise((resolve) => setTimeout(resolve))
  })
  await expect(card(page).locator('[part="field"]')).not.toHaveClass(/field--invalid/)
  await page.getByRole('button', { name: 'Pay' }).click()
  await expect(card(page).locator('[part="field"]')).toHaveClass(/field--invalid/)
  if (browserName === 'chromium') await expect.poll(() => axInvalid(page, 'group', 'Card')).toBe('true')
})

test('reportValidity() right after insertion, before the first render, reports a required card-input with no value', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const result = await page.locator('form').evaluate((form: HTMLFormElement) => {
    const element = document.createElement('c2-card-input') as HTMLElement & { required: boolean; reportValidity(): boolean }
    element.required = true
    form.append(element)
    return element.reportValidity()
  })
  expect(result).toBe(false)
})
