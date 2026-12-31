import { test, expect, watch, accessible } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

type Field = HTMLElement & { value: string; checkValidity(): boolean; validationMessage: string; setCustomValidity(message: string): void }

const events = async (page: Page) => JSON.parse((await page.locator('c2-new-password-field').getAttribute('data-events')) ?? '[]')

test('the requirements checklist ticks each rule as it is met', async ({ page, renderScenario }) => {
  await renderScenario('<c2-new-password-field requirements="length;uppercase;number;symbol" minlength="10"></c2-new-password-field>')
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
  expect(await page.locator('c2-new-password-field').evaluate((el) => (el as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)

  await page.keyboard.type('defgh!jk')
  await expect(list.getByRole('listitem')).toHaveText(['At least 10 characters, met', 'One uppercase letter, met', 'One number, met', 'One symbol, met'])
  expect(await page.locator('c2-new-password-field').evaluate((el) => el.matches(':state(requirements-met)'))).toBe(true)
  expect(await page.locator('c2-new-password-field').evaluate((el) => (el as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
})

test('requirements of your own come from script', async ({ page, renderScenario }) => {
  await renderScenario('<c2-new-password-field></c2-new-password-field>')
  await page.locator('c2-new-password-field').evaluate(async (el) => {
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
  await renderScenario('<c2-new-password-field meter autocomplete="new-password"></c2-new-password-field>')
  const host = page.locator('c2-new-password-field')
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
  await renderScenario('<c2-new-password-field meter requirements="symbol"></c2-new-password-field>')
  await page.getByLabel('Password', { exact: true }).click()
  await page.keyboard.type('CorrectHorseBattery9')
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '1')
  await page.keyboard.type('!')
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', '4')
})

test('an empty requirements-message leaves the field valid while a requirement is unmet', async ({ page, renderScenario }) => {
  await renderScenario('<c2-new-password-field aria-label="Pin" requirements="number" requirements-message="" value="abc"></c2-new-password-field>')
  const field = page.locator('c2-new-password-field')
  expect(await field.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
  await field.evaluate((element) => element.removeAttribute('requirements-message'))
  await expect.poll(() => field.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)
})

test('a checklist label follows translations added after the field rendered', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="de"><c2-new-password-field aria-label="Pin" requirements="number" value="abc"></c2-new-password-field></div>')
  await expect(page.getByRole('listitem')).toHaveText('One number, not met')
  await page.evaluate(() => {
    const { addTranslations } = window as unknown as { addTranslations: (languages: Record<string, Record<string, Record<string, string>>>) => void }
    addTranslations({ de: { 'new-password-field': { number: 'Eine Ziffer', requirementNotMet: ', nicht erfüllt' } } })
  })
  await expect(page.getByRole('listitem')).toHaveText('Eine Ziffer, nicht erfüllt')
})

test('autocomplete is new-password until set', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-new-password-field aria-label="New"></c2-new-password-field><c2-new-password-field aria-label="Wi-Fi" autocomplete="off"></c2-new-password-field>',
  )
  await expect(page.getByRole('textbox', { name: 'New' })).toHaveAttribute('autocomplete', 'new-password')
  await expect(page.getByRole('textbox', { name: 'Wi-Fi' })).toHaveAttribute('autocomplete', 'off')
})

test('it keeps the toggle, the help and the native constraints, and names the meter and the checklist as descriptions', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-new-password-field aria-label="New password" required help="Ask nobody." meter requirements="number"></c2-new-password-field><c2-new-password-field aria-label="Plain"></c2-new-password-field>',
  )
  const input = page.getByRole('textbox', { name: 'New password' })
  await expect(input).toHaveAttribute('aria-describedby', 'meter requirements help caps-lock')
  await expect(page.getByRole('textbox', { name: 'Plain' })).toHaveAttribute('aria-describedby', 'help caps-lock')
  const host = page.locator('c2-new-password-field').first()
  expect(await host.evaluate((el) => (el as HTMLElement & { validity: ValidityState }).validity.valueMissing)).toBe(true)
  await page.getByRole('button', { name: 'Show password' }).first().click()
  await expect(input).toHaveAttribute('type', 'text')
  expect(await host.evaluate((el) => el.matches(':state(revealed)'))).toBe(true)
})

test('a custom error wins over an unmet requirement, which shows again once it is cleared', async ({ page, renderScenario }) => {
  await renderScenario('<c2-new-password-field aria-label="Pin" requirements="number" value="abc"></c2-new-password-field>')
  const host = page.locator('c2-new-password-field')
  const message = () => host.evaluate((el) => (el as Field).validationMessage)
  await expect.poll(message).toBe('The password does not meet every requirement.')
  await host.evaluate((el) => (el as Field).setCustomValidity('Used before.'))
  expect(await message()).toBe('Used before.')
  await host.evaluate((el) => (el as Field).setCustomValidity(''))
  expect(await message()).toBe('The password does not meet every requirement.')
})

test('has no accessibility violations', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-new-password-field aria-label="New password" meter requirements="length;number" value="abc"></c2-new-password-field><c2-new-password-field aria-label="Strong" meter requirements="length;number" value="Abcdefgh1!xyz"></c2-new-password-field>',
  )
  await accessible(page)
})

test('draws its own text, and the text of the password field, in the language of the page', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div lang="fr"><c2-new-password-field meter requirements="length;number" minlength="10" value="Abcdefgh1!xyz"></c2-new-password-field></div>',
  )
  await expect(page.getByRole('textbox', { name: 'Mot de passe' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Afficher le mot de passe' })).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Robustesse du mot de passe' })).toHaveAttribute('aria-valuetext', 'Robuste')
  await expect(page.getByRole('list', { name: 'Règles du mot de passe' }).getByRole('listitem')).toHaveText([
    'Au moins 10 caractères, respectée',
    'Un chiffre, respectée',
  ])
})

test('strength-labels overrides the messages of the scores', async ({ page, renderScenario }) => {
  await renderScenario('<c2-new-password-field aria-label="Pin" meter strength-labels=";;;;Excellent" value="Abcdefgh1!xyz"></c2-new-password-field>')
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuetext', 'Excellent')
})

test('the requirement icons are hidden through their part and reserve no space', async ({ page, renderScenario }) => {
  await renderScenario('<c2-new-password-field requirements="length;number" value="abc1"></c2-new-password-field>')
  const host = page.locator('c2-new-password-field')
  const icons = host.locator('[part="requirement-icon"]')
  const text = host.locator('.requirement > span:not(.requirement-icon)').first()
  await expect(icons).toHaveCount(2)
  await expect(icons.first()).toBeVisible()
  const iconStart = (await icons.first().boundingBox())!.x
  expect((await text.boundingBox())!.x).toBeGreaterThan(iconStart)

  await page.addStyleTag({ content: 'c2-new-password-field::part(requirement-icon) { display: none }' })
  await expect(icons.first()).toBeHidden()
  await expect(icons.last()).toBeHidden()
  // Each line starts where its icon did.
  await expect.poll(async () => (await text.boundingBox())!.x).toBeCloseTo(iconStart, 1)
})

test('it submits with its form and resets, and still rates and generates after it is moved in the page', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-new-password-field name="pw" aria-label="New password" meter generator value="init"></c2-new-password-field></form>')
  const host = page.locator('c2-new-password-field')
  await host.evaluate((element) => {
    const form = element.parentElement!
    element.remove()
    form.append(element)
  })
  const formValue = () => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('pw'))
  const input = page.getByRole('textbox', { name: 'New password' })
  await input.fill('Tr0ub4dor&3x!')
  await expect(page.getByRole('meter', { name: 'Password strength' })).toHaveAttribute('aria-valuetext', 'Strong')
  expect(await formValue()).toBe('Tr0ub4dor&3x!')

  await page.getByRole('button', { name: 'Generate password' }).click()
  await expect(host.locator('.generator-text')).toHaveText(/^.{16}$/)
  const suggestion = await host.locator('.generator-text').textContent()
  await page.getByRole('button', { name: 'Use password' }).click()
  await expect.poll(formValue).toBe(suggestion)
  // The value the generator set counts as the user's: the attribute no longer drives it, until the form resets.
  await host.evaluate((element) => element.setAttribute('value', 'other'))
  expect(await formValue()).toBe(suggestion)
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(input).toHaveValue('other')
})
