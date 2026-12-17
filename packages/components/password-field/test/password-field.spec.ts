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

test('the requirements checklist ticks each rule as it is met', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field requirements="length;uppercase;number;symbol" minlength="10"></c2-password-field>')
  const list = page.getByRole('list', { name: 'Password requirements' })
  await expect(list.getByRole('listitem')).toHaveText([
    'At least 10 characters, not met',
    'One uppercase letter, not met',
    'One number, not met',
    'One symbol, not met',
  ])

  await page.getByLabel('Password', { exact: true }).click()
  await page.keyboard.type('Abc1')
  await expect(list.getByRole('listitem')).toHaveText([
    'At least 10 characters, not met',
    'One uppercase letter, met',
    'One number, met',
    'One symbol, not met',
  ])
  expect(await page.locator('c2-password-field').evaluate((el) => (el as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)

  await page.keyboard.type('defgh!jk')
  await expect(list.getByRole('listitem')).toHaveText(['At least 10 characters, met', 'One uppercase letter, met', 'One number, met', 'One symbol, met'])
  expect(await page.locator('c2-password-field').evaluate((el) => el.matches(':state(requirements-met)'))).toBe(true)
  expect(await page.locator('c2-password-field').evaluate((el) => (el as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
})

test('requirements of your own come from script', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field></c2-password-field>')
  await page.locator('c2-password-field').evaluate(async (el) => {
    const field = el as HTMLElement & { requirements: unknown[]; updateComplete: Promise<boolean> }
    field.requirements = [
      { id: 'number', label: 'Eine Ziffer' },
      { label: 'No spaces', test: (value: string) => !!value && !/\s/.test(value) },
      { label: 'Starts with a letter', pattern: '^\\p{L}' },
    ]
    await field.updateComplete
  })
  await page.getByLabel('Password', { exact: true }).click()
  await page.keyboard.type('a 1')
  await expect(page.getByRole('listitem')).toHaveText(['Eine Ziffer, met', 'No spaces, not met', 'Starts with a letter, met'])
})

test('the meter rates the password and fires strength-change', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field meter autocomplete="new-password"></c2-password-field>')
  const host = page.locator('c2-password-field')
  await watch(host, 'strength-change')
  const meter = page.getByRole('meter', { name: 'Password strength' })
  await expect(meter).toHaveAttribute('aria-valuenow', '0')

  await page.getByLabel('Password', { exact: true }).click()
  await page.keyboard.type('password')
  await expect(meter).toHaveAttribute('aria-valuenow', '0')
  await expect(meter).toHaveAttribute('aria-valuetext', 'Too weak')

  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Tr0ub4dor&3x!')
  await expect(meter).toHaveAttribute('aria-valuenow', '4')
  await expect(meter).toHaveAttribute('aria-valuetext', 'Strong')
  expect(await host.evaluate((el) => el.matches(':state(strength-4)'))).toBe(true)
  const fired = await events(page)
  expect(fired.at(-1)).toEqual({ score: 4, label: 'Strong' })
})

test('an unmet requirement caps the strength at weak', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field meter requirements="symbol"></c2-password-field>')
  await page.getByLabel('Password', { exact: true }).click()
  await page.keyboard.type('CorrectHorseBattery9')
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '1')
  await page.keyboard.type('!')
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '4')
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
    '<c2-password-field placeholder="Password" help="Use at least 8 characters."></c2-password-field><c2-password-field aria-label="New password" meter requirements="length;number" value="abc"></c2-password-field><c2-password-field aria-label="Current" error error-text="Incorrect password."></c2-password-field><c2-password-field aria-label="Strong" meter requirements="length;number" value="Abcdefgh1!xyz"></c2-password-field>',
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
  await renderScenario('<div lang="fr"><c2-password-field meter requirements="length;number" minlength="10" value="Abcdefgh1!xyz"></c2-password-field></div>')
  await expect(page.getByRole('textbox', { name: 'Mot de passe' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Afficher le mot de passe' })).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Robustesse du mot de passe' })).toHaveAttribute('aria-valuetext', 'Robuste')
  await expect(page.getByRole('list', { name: 'Règles du mot de passe' }).getByRole('listitem')).toHaveText([
    'Au moins 10 caractères, respectée',
    'Un chiffre, respectée',
  ])
})

test('a text property still overrides its message, and an empty caps-lock-text turns the warning off', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-password-field aria-label="Pin" meter strength-labels=";;;;Excellent" toggle-label="Reveal" caps-lock-text="" value="Abcdefgh1!xyz"></c2-password-field>',
  )
  await expect(page.getByRole('button', { name: 'Reveal' })).toBeVisible()
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuetext', 'Excellent')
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

test('an empty requirements-message leaves the field valid while a requirement is unmet', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field aria-label="Pin" requirements="number" requirements-message="" value="abc"></c2-password-field>')
  const field = page.locator('c2-password-field')
  expect(await field.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
  await field.evaluate((element) => element.removeAttribute('requirements-message'))
  await expect.poll(() => field.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)
})

test('a checklist label follows translations added after the field rendered', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="de"><c2-password-field aria-label="Pin" requirements="number" value="abc"></c2-password-field></div>')
  await expect(page.getByRole('listitem')).toHaveText('One number, not met')
  await page.evaluate(() => {
    const { addTranslations } = window as unknown as { addTranslations: (languages: Record<string, Record<string, Record<string, string>>>) => void }
    addTranslations({ de: { 'password-field': { number: 'Eine Ziffer', requirementNotMet: ', nicht erfüllt' } } })
  })
  await expect(page.getByRole('listitem')).toHaveText('Eine Ziffer, nicht erfüllt')
})

test('the requirement icons and the toggle are hidden through their parts and reserve no space', async ({ page, renderScenario }) => {
  await renderScenario('<c2-password-field requirements="length;number" value="abc1"></c2-password-field>')
  const host = page.locator('c2-password-field')
  const icons = host.locator('[part="requirement-icon"]')
  const text = host.locator('.requirement > span:not(.requirement-icon)').first()
  const toggle = host.locator('[part="toggle"]')
  const input = host.locator('.input')
  await expect(icons).toHaveCount(2)
  await expect(icons.first()).toBeVisible()
  await expect(toggle).toBeVisible()
  const iconStart = (await icons.first().boundingBox())!.x
  expect((await text.boundingBox())!.x).toBeGreaterThan(iconStart)
  // Space between the end of the input and the inner edge of the field's box.
  const trailing = () =>
    input.evaluate((element) => {
      const field = element.parentElement!
      const style = getComputedStyle(field)
      const inner = field.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth)
      return Math.round(inner - element.getBoundingClientRect().right)
    })
  expect(await trailing()).toBeGreaterThan(0)

  await page.addStyleTag({ content: 'c2-password-field::part(requirement-icon), c2-password-field::part(toggle) { display: none }' })
  await expect(icons.first()).toBeHidden()
  await expect(icons.last()).toBeHidden()
  await expect(toggle).toBeHidden()
  // Each line starts where its icon did, and the input runs to the end of the field.
  await expect.poll(async () => (await text.boundingBox())!.x).toBeCloseTo(iconStart, 1)
  await expect.poll(trailing).toBeCloseTo(0, 1)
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
