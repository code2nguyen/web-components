import { test, expect, watch, accessible } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

const events = async (page: Page) => JSON.parse((await page.locator('c2-password-field').getAttribute('data-events')) ?? '[]')

test('the toggle shows and hides the password and keeps focus in the field', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field placeholder="Password"></c2-password-field>')
  const host = page.locator('c2-password-field')
  await watch(host, 'reveal-change')
  const input = page.getByLabel('Password', { exact: true })
  await input.click()
  await page.keyboard.type('hunter2')
  await expect(input).toHaveAttribute('type', 'password')

  const toggle = page.getByRole('button', { name: 'Show password' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  await expect(input).toHaveAttribute('type', 'text')
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('hunter2')

  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(input).toHaveAttribute('type', 'password')
  expect(await events(page)).toEqual([{ revealed: true }, { revealed: false }])
})

test('hide-toggle removes the button and disabled disables it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field hide-toggle></c2-password-field><c2-password-field disabled aria-label="Old"></c2-password-field>')
  await expect(page.getByRole('button', { name: 'Show password' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Show password' })).toBeDisabled()
  await expect(page.getByRole('textbox', { name: 'Old' })).toBeDisabled()
})

test('it submits with its form, validates required and resets', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-password-field name="pw" required value="init"></c2-password-field></form>')
  const host = page.locator('c2-password-field')
  const formValue = () => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('pw'))
  expect(await formValue()).toBe('init')
  const input = page.getByLabel('Password', { exact: true })
  await input.fill('')
  await page.keyboard.type('changed')
  expect(await formValue()).toBe('changed')
  await input.fill('')
  expect(await host.evaluate((el) => (el as HTMLElement & { validity: ValidityState }).validity.valueMissing)).toBe(true)
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(input).toHaveValue('init')
})

test('a Caps Lock warning shows while the password is hidden', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field></c2-password-field>')
  await page.getByLabel('Password', { exact: true }).click()
  // Playwright cannot toggle the OS Caps Lock state, so send a key event that carries it.
  await page
    .getByLabel('Password', { exact: true })
    .evaluate((input) => input.dispatchEvent(new KeyboardEvent('keyup', { key: 'A', modifierCapsLock: true, bubbles: true, composed: true })))
  await expect(page.getByRole('status')).toHaveText('Caps Lock is on')
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(page.getByRole('status')).toHaveText('')
})

test('has no accessibility violations', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-password-field placeholder="Password" help="Use at least 8 characters."></c2-password-field><c2-password-field aria-label="Current" error error-text="Incorrect password."></c2-password-field>',
  )
  await accessible(page)
})

// The platform counts a `disabled` attribute as disabled whatever its value, and reports it through
// `formDisabledCallback`; the property converter reads `disabled="false"` as false, and that is what holds.
test('disabled="false" outside a disabled fieldset leaves the field enabled', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-password-field name="secret" aria-label="Secret" disabled="false"></c2-password-field></form>')
  const input = page.getByRole('textbox', { name: 'Secret' })
  await expect(input).toBeEnabled()
  await input.fill('hunter2')
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('secret'))).toBe('hunter2')
})

test('an own disabled removed inside a disabled fieldset stays disabled until the fieldset is enabled', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset disabled><c2-password-field name="secret" aria-label="Secret" disabled></c2-password-field></fieldset></form>')
  const input = page.getByRole('textbox', { name: 'Secret' })
  await page.locator('c2-password-field').evaluate((element) => element.removeAttribute('disabled'))
  await expect(input).toBeDisabled()
  await page.locator('fieldset').evaluate((fieldset) => ((fieldset as HTMLFieldSetElement).disabled = false))
  await expect(input).toBeEnabled()
})

test('draws its own text in the language of the page', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-password-field></c2-password-field></div>')
  await expect(page.getByRole('textbox', { name: 'Mot de passe' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Afficher le mot de passe' })).toBeVisible()
})

test('a text property still overrides its message, and an empty caps-lock-text turns the warning off', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field aria-label="Pin" toggle-label="Reveal" caps-lock-text=""></c2-password-field>')
  await expect(page.getByRole('button', { name: 'Reveal' })).toBeVisible()
  const input = page.locator('c2-password-field').locator('input')
  await input.click()
  await input.evaluate((element) => element.dispatchEvent(new KeyboardEvent('keyup', { key: 'A', modifierCapsLock: true, bubbles: true, composed: true })))
  await expect(page.getByRole('status')).toHaveText('')
})

test('caps-lock-text reads as its message until set, and goes back to it when the attribute is removed', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field aria-label="Pin" caps-lock-text=""></c2-password-field>')
  const field = page.locator('c2-password-field')
  expect(await field.evaluate((element: HTMLElement & { capsLockText: string }) => element.capsLockText)).toBe('')
  await field.evaluate((element) => element.removeAttribute('caps-lock-text'))
  expect(await field.evaluate((element: HTMLElement & { capsLockText: string }) => element.capsLockText)).toBe('Caps Lock is on')
})

test('the toggle is hidden through its part and reserves no space', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field value="abc1"></c2-password-field>')
  const host = page.locator('c2-password-field')
  const toggle = host.locator('[part="toggle"]')
  const input = host.locator('.input')
  await expect(toggle).toBeVisible()
  // Space between the end of the input and the inner edge of the field's box.
  const trailing = () =>
    input.evaluate((element) => {
      const field = element.parentElement!
      const style = getComputedStyle(field)
      const inner = field.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth)
      return Math.round(inner - element.getBoundingClientRect().right)
    })
  expect(await trailing()).toBeGreaterThan(0)

  await page.addStyleTag({ content: 'c2-password-field::part(toggle) { display: none }' })
  await expect(toggle).toBeHidden()
  // The input runs to the end of the field.
  await expect.poll(trailing).toBeCloseTo(0, 1)
})

test('on its own it draws no meter, checklist or generator, and checks the native constraints only', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-password-field aria-label="Password" value="abc" meter generator requirements="length;number"></c2-password-field><c2-password-field aria-label="Short" minlength="8"></c2-password-field>',
  )
  const host = page.locator('c2-password-field').first()
  await expect(page.getByRole('button', { name: 'Show password' })).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Generate password' })).toHaveCount(0)
  await expect(page.getByRole('meter')).toHaveCount(0)
  await expect(page.getByRole('listitem')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Password' })).toHaveAttribute('autocomplete', 'current-password')
  await expect.poll(() => host.evaluate((el) => (el as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
  await page.getByRole('textbox', { name: 'Short' }).click()
  await page.keyboard.type('abc')
  const short = page.locator('c2-password-field').last()
  await expect.poll(() => short.evaluate((el) => (el as HTMLElement & { validity: ValidityState }).validity.tooShort)).toBe(true)
})

test('Enter submits the form, as in a native password input', async ({ page, renderScenario }) => {
  await renderScenario(`
    <form id="sign-in"><input name="email" aria-label="Email" /><c2-password-field name="password" aria-label="Password"></c2-password-field><button>Sign in</button></form>
    <form id="single"><c2-password-field name="pin" aria-label="PIN"></c2-password-field></form>
    <form id="two"><input name="user" aria-label="User" /><c2-password-field name="secret" aria-label="Secret"></c2-password-field></form>`)
  await page.evaluate(() => {
    const log: string[] = []
    Object.assign(window, { submits: log })
    for (const form of document.querySelectorAll('form'))
      form.addEventListener('submit', (event) => {
        event.preventDefault()
        log.push(`${form.id}:${new FormData(form).getAll('password').join()}`)
      })
  })
  const submits = () => page.evaluate(() => (window as unknown as { submits: string[] }).submits)
  await page.getByRole('textbox', { name: 'Password' }).fill('hunter2')
  await page.getByRole('textbox', { name: 'Password' }).press('Enter')
  await expect.poll(submits).toEqual(['sign-in:hunter2'])
  // Two text fields and no submit button: Enter does not submit, as natively.
  await page.getByRole('textbox', { name: 'Secret' }).press('Enter')
  await page.getByRole('textbox', { name: 'PIN' }).press('Enter')
  await expect.poll(submits).toEqual(['sign-in:hunter2', 'single:'])
})
