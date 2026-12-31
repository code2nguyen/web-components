import type { Page } from '@playwright/test'
import type { Form } from '../src/form'
import { test, expect, watch, accessible } from '../../../../tests/component-fixture'

/** Records an event's detail without its elements, FormData or functions, which do not serialize. */
async function record(page: Page, name: string) {
  await page.locator('c2-form').evaluate((element, eventName) => {
    const events: unknown[] = []
    element.setAttribute('data-events', '[]')
    element.addEventListener(eventName, (event) => {
      events.push(
        JSON.parse(
          JSON.stringify((event as CustomEvent).detail, (key, value) => (key === 'control' || key === 'formData' || key === 'submitter' ? undefined : value)),
        ),
      )
      element.setAttribute('data-events', JSON.stringify(events))
    })
  }, name)
}

const host = (page: Page) => page.locator('c2-form')
const summary = (page: Page) => page.locator('c2-form').locator('[part="summary"]')

const account = (attributes = '') => `<c2-form ${attributes}>
  <form>
    <c2-form-field label="Full name"><c2-text-field name="fullName" required></c2-text-field></c2-form-field>
    <c2-form-field label="Email"><c2-text-field name="email" type="email" required value="ada@"></c2-text-field></c2-form-field>
    <c2-form-field label="Handle" necessity="optional"><c2-text-field name="handle" value="ada"></c2-text-field></c2-form-field>
    <c2-form-field><c2-checkbox name="terms" value="yes" required>I agree to the terms</c2-checkbox></c2-form-field>
    <div><c2-button type="submit">Save</c2-button> <c2-button type="reset">Discard</c2-button></div>
  </form>
</c2-form>`

async function fillValid(page: Page) {
  await page.getByRole('textbox', { name: 'Full name' }).fill('Ada Lovelace')
  await page.getByRole('textbox', { name: 'Email' }).fill('ada@example.com')
  await page.getByRole('checkbox', { name: 'I agree to the terms' }).check()
}

test('a failed submit shows every error, focuses the summary and fires invalid-submit', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await record(page, 'invalid-submit')
  let dialogs = 0
  page.on('dialog', () => dialogs++)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page)).toBeFocused()
  await expect(summary(page).locator('[part="summary-heading"]')).toHaveText('There are 3 problems with this form')
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText([
    'Fill in this field.',
    'Enter an email address, like name@example.com.',
    'Check this box to continue.',
  ])
  await expect(host(page)).toHaveState('invalid')
  await expect(host(page)).toHaveState('submitted')
  const events = JSON.parse((await host(page).getAttribute('data-events')) ?? '[]') as { errors: { name: string }[] }[]
  expect(events.map((event) => event.errors.map((error) => error.name))).toEqual([['fullName', 'email', 'terms']])
  expect(dialogs).toBe(0)
})

test('a summary entry focuses its control, and entries leave as they are fixed', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.getByRole('button', { name: 'Save' }).click()
  await summary(page).getByText('Enter an email address, like name@example.com.').click()
  const email = page.getByRole('textbox', { name: 'Email' })
  await expect(email).toBeFocused()
  await email.fill('ada@example.com')
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['Fill in this field.', 'Check this box to continue.'])
})

test('a single error focuses its control instead of showing a summary', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.getByRole('textbox', { name: 'Full name' }).fill('Ada Lovelace')
  await page.getByRole('textbox', { name: 'Email' }).fill('ada@example.com')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('checkbox', { name: 'I agree to the terms' })).toBeFocused()
  await expect(summary(page)).toHaveCount(0)
})

test('error-summary="always" summarizes a single error, "none" never does', async ({ page, renderScenario }) => {
  await renderScenario(account('error-summary="always"'))
  await page.getByRole('textbox', { name: 'Full name' }).fill('Ada Lovelace')
  await page.getByRole('textbox', { name: 'Email' }).fill('ada@example.com')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-heading"]')).toHaveText('There is a problem with this form')

  await renderScenario(account('error-summary="none"'))
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page)).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Full name' })).toBeFocused()
})

test('a valid submit fires valid-submit with the values and does not navigate', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await record(page, 'valid-submit')
  await fillValid(page)
  const url = page.url()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect.poll(async () => JSON.parse((await host(page).getAttribute('data-events')) ?? '[]').length).toBe(1)
  const [detail] = JSON.parse((await host(page).getAttribute('data-events')) ?? '[]') as { values: Record<string, string> }[]
  expect(detail.values).toEqual({ fullName: 'Ada Lovelace', email: 'ada@example.com', handle: 'ada', terms: 'yes' })
  expect(page.url()).toBe(url)
  await expect(host(page)).not.toHaveState('invalid')
})

test('waitUntil keeps the form submitting with the button running, then marks it pristine', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.evaluate(() => {
    const form = document.querySelector('c2-form') as Form
    form.addEventListener('valid-submit', (event) => {
      event.detail.waitUntil(new Promise((resolve) => ((window as unknown as { finish: (v: unknown) => void }).finish = resolve)))
    })
  })
  await fillValid(page)
  await expect(host(page)).toHaveState('dirty')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(host(page)).toHaveState('submitting')
  await expect(page.locator('c2-button[type="submit"]')).toHaveJSProperty('running', true)
  await page.evaluate(() => (window as unknown as { finish: (v: unknown) => void }).finish(undefined))
  await expect(host(page)).not.toHaveState('submitting')
  await expect(page.locator('c2-button[type="submit"]')).toHaveJSProperty('running', false)
  await expect(host(page)).not.toHaveState('dirty')
})

for (const tag of ['c2-progress-button', 'c2-hold-button'])
  test(`${tag} submits like c2-button: errors on the fields, then running while the form waits`, async ({ page, renderScenario }) => {
    await renderScenario(account().replace(/<c2-button([^>]*type="submit"[^>]*)>([^<]*)<\/c2-button>/, `<${tag}$1 duration="200">$2</${tag}>`))
    await page.evaluate(() => {
      const form = document.querySelector('c2-form') as Form
      form.addEventListener('valid-submit', (event) => {
        event.detail.waitUntil(new Promise((resolve) => ((window as unknown as { finish: (v: unknown) => void }).finish = resolve)))
      })
    })
    const save = page.getByRole('button', { name: 'Save' })
    await save.click({ delay: 400 })
    await expect(host(page)).toHaveState('invalid')
    await fillValid(page)
    await save.click({ delay: 400 })
    await expect(host(page)).toHaveState('submitting')
    await expect(page.locator(tag)).toHaveJSProperty('running', true)
    await page.evaluate(() => (window as unknown as { finish: (v: unknown) => void }).finish(undefined))
    await expect(page.locator(tag)).toHaveJSProperty('running', false)
  })

test('a waitUntil rejected with an error map shows the errors on their fields', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.evaluate(() => {
    ;(document.querySelector('c2-form') as Form).addEventListener('valid-submit', (event) =>
      event.detail.waitUntil(Promise.reject({ email: 'Already registered.' })),
    )
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  const email = page.getByRole('textbox', { name: 'Email' })
  await expect(email).toHaveAccessibleDescription('Error: Already registered.')
  await expect(email).toBeFocused()
  await page.keyboard.type('x')
  await expect(email).not.toHaveAccessibleDescription(/Already registered/)
})

test('a waitUntil rejected with a message for no field shows it in the summary, and the form can be sent again', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await record(page, 'invalid-submit')
  await page.evaluate(() => {
    let attempt = 0
    ;(document.querySelector('c2-form') as Form).addEventListener('valid-submit', (event) => {
      attempt += 1
      event.detail.waitUntil(attempt === 1 ? Promise.reject({ plan: 'Your plan has no seats left.' }) : Promise.resolve())
    })
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['Your plan has no seats left.'])
  await expect(summary(page)).toBeFocused()
  await expect(host(page)).toHaveState('invalid')
  const [{ errors }] = JSON.parse((await host(page).getAttribute('data-events')) ?? '[]')
  expect(errors).toMatchObject([{ name: 'plan', message: 'Your plan has no seats left.' }])
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page)).toHaveCount(0)
  await expect(host(page)).not.toHaveState('dirty')
})

test('a validator message for no field stops the submit and shows in the summary', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await record(page, 'valid-submit')
  await host(page).evaluate((element) => {
    ;(element as Form).validator = () => ({ period: 'The period is closed.' })
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['The period is closed.'])
  await expect(host(page)).toHaveAttribute('data-events', '[]')
  expect(await host(page).evaluate((element) => (element as Form).validate())).toBe(false)
})

test('error-summary="none" leaves a message for no field to invalid-submit', async ({ page, renderScenario }) => {
  await renderScenario(account('error-summary="none"'))
  await record(page, 'invalid-submit')
  await host(page).evaluate((element) => {
    ;(element as Form).validator = () => ({ period: 'The period is closed.' })
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect.poll(async () => JSON.parse((await host(page).getAttribute('data-events')) ?? '[]').length).toBe(1)
  await expect(summary(page)).toHaveCount(0)
})

test('a message for no field stays while other fields are edited, until the next submit', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.evaluate(() => {
    const settle: ((error?: Record<string, string>) => void)[] = []
    ;(window as unknown as { settle: typeof settle }).settle = settle
    ;(document.querySelector('c2-form') as Form).addEventListener('valid-submit', (event) =>
      event.detail.waitUntil(new Promise((resolve, reject) => settle.push((error) => (error ? reject(error) : resolve(undefined))))),
    )
  })
  const settle = (error?: Record<string, string>) =>
    page.evaluate((map) => (window as unknown as { settle: ((error?: Record<string, string>) => void)[] }).settle.pop()!(map), error)
  const handle = page.getByRole('textbox', { name: 'Handle' })
  const links = summary(page).locator('[part="summary-link"]')
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  // Typed while the save is under way: moving the focus to the summary then fires `change`.
  await handle.pressSequentially('x')
  await settle({ plan: 'No seats left.', email: 'Already registered.' })
  await expect(summary(page)).toBeFocused()
  await expect(links).toHaveText(['Already registered.', 'No seats left.'])
  await page.getByRole('textbox', { name: 'Email' }).fill('grace@example.com')
  await expect(links).toHaveText(['No seats left.'])
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page)).toHaveCount(0)
  await settle()
})

test('a validator message for a disabled field does not stop the submit, and one from the server shows in the summary', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form><form>
    <c2-form-field label="Plan"><c2-text-field name="plan" value="Team" disabled></c2-text-field></c2-form-field>
    <c2-button type="submit">Save</c2-button>
  </form></c2-form>`)
  await host(page).evaluate((element) => {
    ;(element as Form).validator = () => ({ plan: 'Required.' })
    ;(element as Form).addEventListener('valid-submit', (event) => event.detail.waitUntil(Promise.reject({ plan: 'No seats left.' })))
  })
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['No seats left.'])
  await host(page).evaluate((element) => (element as Form).setErrors({ plan: 'Your plan expired.' }))
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['Your plan expired.'])
  await host(page).evaluate((element) => (element as Form).setErrors({}))
  await expect(summary(page)).toHaveCount(0)
})

test('an entry leaves the summary when its field is disabled', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveCount(3)
  await page.locator('c2-text-field[name="fullName"]').evaluate((element) => ((element as HTMLElement & { disabled: boolean }).disabled = true))
  await page.getByRole('textbox', { name: 'Handle' }).fill('grace')
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['Enter an email address, like name@example.com.', 'Check this box to continue.'])
})

test('validate() shows a message for no field, and takes it off when it passes', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await fillValid(page)
  const validate = (message: string) =>
    host(page).evaluate((element, period) => {
      ;(element as Form).validator = () => ({ period })
      return (element as Form).validate()
    }, message)
  expect(await validate('The period is closed.')).toBe(false)
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['The period is closed.'])
  expect(await validate('')).toBe(true)
  await expect(summary(page)).toHaveCount(0)
})

test('setErrors({}) takes a message for no field off the summary', async ({ page, renderScenario }) => {
  await renderScenario(account(`errors='{"handle": "Taken.", "plan": "Your plan expired."}'`))
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['Taken.', 'Your plan expired.'])
  await host(page).evaluate((element) => (element as Form).setErrors({}))
  await expect(summary(page)).toHaveCount(0)
})

test('an entry for a field that was disabled while saving leaves when the field is fixed', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.evaluate(() => {
    ;(document.querySelector('c2-form') as Form).addEventListener('valid-submit', (event) => {
      const email = document.querySelector<HTMLElement & { disabled: boolean }>('[name="email"]')!
      email.disabled = true
      event.detail.waitUntil(Promise.reject({ email: 'Already registered.' }))
    })
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['Already registered.'])
  await page.getByRole('textbox', { name: 'Handle' }).fill('grace')
  await expect(summary(page)).toHaveCount(1)
  await page.locator('c2-text-field[name="email"]').evaluate((element) => ((element as HTMLElement & { disabled: boolean }).disabled = false))
  await page.getByRole('textbox', { name: 'Email' }).fill('grace@example.com')
  await expect(summary(page)).toHaveCount(0)
})

test('an answer to validate() that comes after a reset is not shown', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await fillValid(page)
  const valid = await host(page).evaluate(async (element) => {
    const form = element as Form
    let answer: (errors: Record<string, string>) => void
    form.validator = () => new Promise((resolve) => (answer = resolve))
    const validated = form.validate()
    form.reset()
    answer!({ period: 'The period is closed.', email: 'Not allowed.' })
    const result = await validated
    await form.updateComplete
    return result
  })
  expect(valid).toBe(false)
  await expect(summary(page)).toHaveCount(0)
  await expect(host(page)).not.toHaveState('invalid')
  await expect(page.getByRole('textbox', { name: 'Email' })).not.toHaveAccessibleDescription(/Not allowed/)
})

test('another native form in its place starts without the messages of the one before', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await host(page).evaluate((element) => {
    ;(element as Form).validator = () => ({ period: 'The period is closed.' })
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page)).toHaveCount(1)
  // The same form moved keeps them.
  await host(page).evaluate((element) => element.after(document.createElement('hr'), element))
  await expect(summary(page)).toHaveCount(1)
  await host(page).evaluate((element) => {
    const form = element.querySelector('form')!
    form.replaceWith(form.cloneNode(true))
  })
  await expect(summary(page)).toHaveCount(0)
  await expect(host(page)).not.toHaveState('invalid')
})

test('the answer to a save does not touch another native form that took the place of the one sent', async ({ page, renderScenario, expectedErrors }) => {
  expectedErrors.push('Object')
  await renderScenario(account())
  await page.evaluate(() => {
    addEventListener('unhandledrejection', (event) => {
      ;(window as unknown as { refused: unknown }).refused = event.reason
      event.preventDefault()
    })
    ;(document.querySelector('c2-form') as Form).addEventListener('valid-submit', (event) =>
      event.detail.waitUntil(new Promise((_, reject) => ((window as unknown as { refuse: (errors: unknown) => void }).refuse = reject))),
    )
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(host(page)).toHaveState('submitting')
  await host(page).evaluate((element) => {
    const form = element.querySelector('form')!
    form.replaceWith(form.cloneNode(true))
  })
  await expect.poll(() => host(page).evaluate((element) => (element as Form).form === element.querySelector('form'))).toBe(true)
  await page.evaluate(() => (window as unknown as { refuse: (errors: unknown) => void }).refuse({ email: 'Already registered.', plan: 'No seats left.' }))
  await expect(host(page)).not.toHaveState('submitting')
  await expect(summary(page)).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Email' })).not.toHaveAccessibleDescription(/Already registered/)
  // The app still hears of it.
  await expect.poll(() => page.evaluate(() => (window as unknown as { refused: unknown }).refused)).toMatchObject({ plan: 'No seats left.' })
})

test('a message named like an ordinary field shows, and so does one that stays while errors is assigned again', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.evaluate(() => {
    ;(document.querySelector('c2-form') as Form).addEventListener('valid-submit', (event) =>
      event.detail.waitUntil(Promise.reject({ title: 'A project with this title exists.' })),
    )
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['A project with this title exists.'])
  // A framework assigns a new, equal object on every render.
  await host(page).evaluate(async (element) => {
    ;(element as Form).errors = {}
    await (element as Form).updateComplete
    await new Promise((resolve) => setTimeout(resolve))
  })
  await expect(summary(page)).toHaveCount(1)
  await host(page).evaluate((element) => (element as Form).setErrors({}))
  await expect(summary(page)).toHaveCount(0)
})

test('an answer to validate() still shows after a reset that the page cancelled', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await fillValid(page)
  await host(page).evaluate(async (element) => {
    const form = element as Form
    let answer: (errors: Record<string, string>) => void
    form.validator = () => new Promise((resolve) => (answer = resolve))
    form.form!.addEventListener('reset', (event) => event.preventDefault())
    const validated = form.validate()
    form.reset()
    answer!({ period: 'The period is closed.' })
    await validated
  })
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['The period is closed.'])
})

test('setErrors() shows a message for no field at once, without a submit and without taking the focus', async ({ page, renderScenario }) => {
  await renderScenario(account())
  const links = summary(page).locator('[part="summary-link"]')
  const handle = page.getByRole('textbox', { name: 'Handle' })
  await handle.focus()
  await host(page).evaluate((element) => (element as Form).setErrors({ plan: 'No seats left.', email: 'Already registered.' }))
  await expect(links).toHaveText(['No seats left.'])
  await expect(page.getByRole('textbox', { name: 'Email' })).toHaveAccessibleDescription('Error: Already registered.')
  await expect(handle).toBeFocused()
  await host(page).evaluate((element) => (element as Form).setErrors({ plan: 'Your plan expired.' }))
  await expect(links).toHaveText(['Your plan expired.'])
  await host(page).evaluate((element) => (element as Form).setErrors({}))
  await expect(summary(page)).toHaveCount(0)
})

test('an errors attribute shows its message for no field when the page loads, not with error-summary="none"', async ({ page, renderScenario }) => {
  const errors = `errors='{"handle": "That handle is taken.", "plan": "Your plan expired."}'`
  await renderScenario(account(errors) + account(`${errors} error-summary="none"`))
  const forms = page.locator('c2-form')
  await expect(forms.nth(0).locator('[part="summary-link"]')).toHaveText(['Your plan expired.'])
  await expect(forms.nth(1).getByRole('textbox', { name: 'Handle' })).toHaveAccessibleDescription('Error: That handle is taken.')
  await expect(forms.nth(1).locator('[part="summary"]')).toHaveCount(0)
})

test('a message for no field in errors does not stop the next submit, also with a validator', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await record(page, 'valid-submit')
  await fillValid(page)
  const valid = await host(page).evaluate((element) => {
    const form = element as Form
    form.validator = (values) => (values.handle === 'taken' ? { handle: 'Taken.' } : {})
    form.setErrors({ plan: 'No seats left.' })
    return form.validate()
  })
  expect(valid).toBe(true)
  await expect(summary(page)).toHaveCount(1)
  await page.getByRole('textbox', { name: 'Handle' }).fill('taken')
  expect(await host(page).evaluate((element) => (element as Form).validate())).toBe(false)
  await page.getByRole('textbox', { name: 'Handle' }).fill('ada')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect.poll(async () => JSON.parse((await host(page).getAttribute('data-events')) ?? '[]').length).toBe(1)
  await expect(summary(page)).toHaveCount(0)
})

test('a message for no field that a submit took off does not come back with another refusal or a move', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await record(page, 'invalid-submit')
  const email = page.getByRole('textbox', { name: 'Email' })
  await fillValid(page)
  await host(page).evaluate((element) => {
    const form = element as Form
    form.setErrors({ plan: 'No seats left.', email: 'Already registered.' })
    form.addEventListener('valid-submit', (event) => {
      document.querySelector<HTMLElement & { disabled: boolean }>('c2-text-field[name="email"]')!.disabled = true
      event.detail.waitUntil(Promise.reject({}))
    })
  })
  await expect(summary(page)).toHaveCount(1)
  await expect(email).toHaveAccessibleDescription('Error: Already registered.')
  await email.fill('grace@example.com')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect.poll(async () => JSON.parse((await host(page).getAttribute('data-events')) ?? '[]')).toEqual([{ errors: [] }])
  await expect(summary(page)).toHaveCount(0)
  await host(page).evaluate(async (element) => {
    element.after(document.createElement('hr'), element)
    await (element as Form).updateComplete
    await new Promise((resolve) => setTimeout(resolve, 100))
  })
  await expect(summary(page)).toHaveCount(0)
})

test('a message in errors replaces the one a refused save left for the same name', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await host(page).evaluate((element) => {
    ;(element as Form).addEventListener('valid-submit', (event) => event.detail.waitUntil(Promise.reject({ plan: 'No seats left.' })))
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  const links = summary(page).locator('[part="summary-link"]')
  await expect(links).toHaveText(['No seats left.'])
  await host(page).evaluate((element) => ((element as Form).errors = { plan: 'Your plan expired.' }))
  await expect(links).toHaveText(['Your plan expired.'])
})

test('a reset takes off a message set just before it, not one set after it, and a cancelled reset keeps it', async ({ page, renderScenario }) => {
  await renderScenario(account() + account() + account())
  await page.evaluate(async () => {
    const [first, second, third] = document.querySelectorAll<Form>('c2-form')
    third.reset()
    third.setErrors({ plan: 'Your plan expired.' })
    second.form!.addEventListener('reset', (event) => event.preventDefault())
    for (const form of [first, second]) {
      form.setErrors({ plan: 'No seats left.' })
      form.reset()
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  })
  await expect(page.locator('c2-form').nth(1).locator('[part="summary-link"]')).toHaveText(['No seats left.'])
  await expect(page.locator('c2-form').nth(2).locator('[part="summary-link"]')).toHaveText(['Your plan expired.'])
  await expect(page.locator('c2-form').nth(0).locator('[part="summary"]')).toHaveCount(0)
})

test('a message for no field shows while a field of the form still waits for its hydration', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await host(page).evaluate((element) => {
    const late = document.createElement('c2-form-field')
    Object.defineProperty(late, 'updateComplete', { value: new Promise(() => {}) })
    ;(element as Form).form!.append(late)
    ;(element as Form).setErrors({ plan: 'No seats left.' })
  })
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['No seats left.'])
})

test('a message for a second control inside a field shows in the summary', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form><form>
    <c2-form-field label="Price"><c2-text-field name="amount"><input slot="suffix" name="currency" aria-label="Currency" /></c2-text-field></c2-form-field>
  </form></c2-form>`)
  await host(page).evaluate((element) => (element as Form).setErrors({ currency: 'Not supported.' }))
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['Not supported.'])
})

test('an errors attribute finds the rows a c2-form-list numbers, and no summary repeats them', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form errors='{"contacts.0.email": "Taken."}'><form>
    <c2-form-list name="contacts" min="1"><template><c2-form-field label="Email"><c2-text-field name="email"></c2-text-field></c2-form-field></template></c2-form-list>
  </form></c2-form>`)
  await expect(page.getByRole('textbox', { name: 'Email' })).toHaveAccessibleDescription('Error: Taken.')
  await expect(summary(page)).toHaveCount(0)
})

for (const wait of [true, false]) {
  test(`an errors object assigned again after another one shows its message again${wait ? '' : ', also within one update'}`, async ({
    page,
    renderScenario,
  }) => {
    await renderScenario(account())
    await fillValid(page)
    await host(page).evaluate(async (element, wait) => {
      const form = element as Form
      const refused = { plan: 'No seats left.' }
      form.addEventListener('valid-submit', async () => {
        form.errors = {}
        if (wait) await form.updateComplete
        form.errors = refused
      })
      form.errors = refused
      await form.updateComplete
    }, wait)
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['No seats left.'])
  })
}

test("a message shows beside a control's own error of the same name when no field wraps it", async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form error-summary="always"><form><input name="country" aria-label="Country" required /><c2-button type="submit">Save</c2-button></form></c2-form>`,
  )
  await page.getByRole('button', { name: 'Save' }).click()
  const links = summary(page).locator('[part="summary-link"]')
  await expect(links).toHaveCount(1)
  await host(page).evaluate((element) => (element as Form).setErrors({ country: 'Not served.' }))
  await expect(links.last()).toHaveText('Not served.')
  await page.getByRole('textbox', { name: 'Country' }).fill('France')
  await expect(links).toHaveText(['Not served.'])
})

test('a message set together with another native form shows on it, whichever comes first', async ({ page, renderScenario }) => {
  await renderScenario(account())
  const links = summary(page).locator('[part="summary-link"]')
  for (const [first, plan] of [
    ['form', 'No seats left.'],
    ['errors', 'Your plan expired.'],
  ]) {
    await host(page).evaluate(
      (element, [first, plan]) => {
        const swap = () => element.querySelector('form')!.replaceWith(element.querySelector('form')!.cloneNode(true))
        if (first === 'form') swap()
        ;(element as Form).errors = { plan }
        if (first === 'errors') swap()
      },
      [first, plan],
    )
    await expect(links).toHaveText([plan])
  }
})

test('an entry for a field that was disabled leaves when setErrors() gave it another text and the field is fixed', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await host(page).evaluate((element) => {
    const form = element as Form
    const email = element.querySelector<HTMLElement & { disabled: boolean }>('c2-text-field[name="email"]')!
    form.addEventListener('invalid-submit', () => {
      form.setErrors({ email: 'Already registered.' })
      email.disabled = false
    })
    form.addEventListener('valid-submit', (event) => {
      email.disabled = true
      event.detail.waitUntil(Promise.reject({ email: 'Taken.' }))
    })
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['Already registered.'])
  await page.getByRole('textbox', { name: 'Email' }).fill('grace@example.com')
  await expect(summary(page)).toHaveCount(0)
})

test('a message for no field stays in the summary while a field is added, after a cancelled reset and a failed submit', async ({ page, renderScenario }) => {
  await renderScenario(account())
  const links = summary(page).locator('[part="summary-link"]')
  await host(page).evaluate(async (element) => {
    const form = element as Form
    form.setErrors({ company: 'Not known.' })
    await form.updateComplete
    form.form!.insertAdjacentHTML('beforeend', '<c2-form-field label="Company"><c2-text-field name="company"></c2-text-field></c2-form-field>')
  })
  await page.getByRole('textbox', { name: 'Handle' }).fill('grace')
  await expect(links).toHaveText(['Not known.'])
  await host(page).evaluate(async (element) => {
    const form = element as Form
    form.form!.addEventListener('reset', (event) => event.preventDefault())
    form.reset()
    await new Promise((resolve) => setTimeout(resolve, 100))
  })
  await expect(links).toHaveText(['Not known.'])
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(links).toHaveCount(4)
  await expect(links.last()).toHaveText('Not known.')
  await host(page).evaluate((element) => (element as Form).setErrors({ plan: 'No seats left.' }))
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(links).toHaveCount(4)
  await expect(links.last()).toHaveText('No seats left.')
})

test('a field error does not turn into a message for no field when its field goes', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await host(page).evaluate((element) => (element as Form).setErrors({ email: 'Taken.' }))
  const email = page.getByRole('textbox', { name: 'Email' })
  await expect(email).toHaveAccessibleDescription('Error: Taken.')
  await email.fill('grace@example.com')
  await host(page).evaluate(async (element) => {
    const next = document.createElement('form')
    next.innerHTML = '<c2-form-field label="Code"><c2-text-field name="code"></c2-text-field></c2-form-field>'
    element.querySelector('form')!.replaceWith(next)
    await new Promise((resolve) => setTimeout(resolve, 100))
  })
  await expect(page.getByRole('textbox', { name: 'Code' })).toBeVisible()
  await expect(summary(page)).toHaveCount(0)
})

test('errors set just before a submit leave with it, and the same object set again during a reset or a validator shows', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await fillValid(page)
  const links = summary(page).locator('[part="summary-link"]')
  const settle = () => page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)))
  await host(page).evaluate((element) => {
    const form = element as Form
    form.setErrors({ plan: 'No seats left.' })
    form.submit()
  })
  await settle()
  await expect(summary(page)).toHaveCount(0)
  await host(page).evaluate(async (element) => {
    const form = element as Form
    const refused = { plan: 'Refused.' }
    form.errors = refused
    await form.updateComplete
    form.validator = async () => {
      form.errors = {}
      await form.updateComplete
      form.errors = refused
      return {}
    }
    form.submit()
  })
  await settle()
  await expect(links).toHaveText(['Refused.'])
  await host(page).evaluate((element) => {
    const form = element as Form
    const refused = form.errors
    form.reset()
    form.errors = {}
    form.errors = refused
  })
  await settle()
  await expect(links).toHaveText(['Refused.'])
})

test('a message shown on one native form is not shown on the one that replaces it', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await host(page).evaluate((element) => (element as Form).setErrors({ plan: 'No seats left.' }))
  await expect(summary(page)).toHaveCount(1)
  await host(page).evaluate(async (element) => {
    const old = element.querySelector('form')!
    old.replaceWith(old.cloneNode(true))
    await new Promise((resolve) => setTimeout(resolve, 100))
  })
  await expect(summary(page)).toHaveCount(0)
})

test('a message waits for a list added later to draw its rows, then shows', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await host(page).evaluate((element) => {
    const form = element as Form
    const list = document.createElement('c2-form-list')
    form.form!.append(list)
    form.setErrors({ plan: 'No seats left.' })
  })
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['No seats left.'])
})

test('a message set while an async validator decides stays when the submit goes through', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await record(page, 'valid-submit')
  await host(page).evaluate((element) => {
    const form = element as Form
    form.validator = async () => {
      form.setErrors({ plan: 'No seats left.' })
      await form.updateComplete
      return {}
    }
  })
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect.poll(async () => JSON.parse((await host(page).getAttribute('data-events')) ?? '[]').length).toBe(1)
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['No seats left.'])
})

test('server errors from the errors attribute show on fields and in the summary', async ({ page, renderScenario }) => {
  await renderScenario(account(`errors='{"handle": "That handle is taken.", "plan": "Your plan expired."}'`))
  const handle = page.getByRole('textbox', { name: 'Handle' })
  await expect(handle).toHaveAccessibleDescription('Error: That handle is taken.')
  await fillValid(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page).locator('[part="summary-link"]')).toHaveText(['That handle is taken.', 'Your plan expired.'])
  await host(page).evaluate((element) => (element as Form).setErrors({}))
  await expect(handle).not.toHaveAccessibleDescription(/taken/)
})

test('a validator adds cross-field errors after native validation passes', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form><form>
    <c2-form-field label="Password"><c2-text-field name="password" type="password" required></c2-text-field></c2-form-field>
    <c2-form-field label="Confirm password"><c2-text-field name="confirm" type="password" required></c2-text-field></c2-form-field>
    <c2-button type="submit">Create</c2-button>
  </form></c2-form>`)
  await record(page, 'valid-submit')
  await host(page).evaluate((element) => {
    ;(element as Form).validator = async (values) => (values.password === values.confirm ? {} : { confirm: 'The passwords do not match.' })
  })
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill('analytical')
  await page.getByRole('textbox', { name: 'Confirm password' }).fill('engine')
  await page.getByRole('button', { name: 'Create' }).click()
  const confirm = page.getByRole('textbox', { name: 'Confirm password' })
  await expect(confirm).toHaveAccessibleDescription('Error: The passwords do not match.')
  await expect(confirm).toBeFocused()
  await confirm.fill('analytical')
  await page.getByRole('button', { name: 'Create' }).click()
  await expect.poll(async () => JSON.parse((await host(page).getAttribute('data-events')) ?? '[]').length).toBe(1)
})

test('dirty-change fires when values start and stop differing, and reset clears errors', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await watch(host(page), 'dirty-change')
  const handle = page.getByRole('textbox', { name: 'Handle' })
  await handle.fill('ada2')
  await expect(host(page)).toHaveState('dirty')
  await handle.fill('ada')
  await expect(host(page)).not.toHaveState('dirty')
  await expect(host(page)).toHaveAttribute('data-events', '[{"dirty":true},{"dirty":false}]')

  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page)).toBeVisible()
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(summary(page)).toHaveCount(0)
  await expect(page.locator('c2-form-field').first()).not.toHaveState('user-invalid')
  await expect(host(page)).not.toHaveState('submitted')
})

test('necessity and validate-on are the defaults of the fields inside', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form necessity="optional" validate-on="input"><form>
    <c2-form-field label="Email"><c2-text-field name="email" type="email"></c2-text-field></c2-form-field>
    <c2-form-field label="Name" necessity="none"><c2-text-field name="name"></c2-text-field></c2-form-field>
  </form></c2-form>`)
  await expect(page.locator('c2-form-field').nth(0).locator('.optional')).toHaveText('Optional')
  await expect(page.locator('c2-form-field').nth(1).locator('.optional')).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Email' }).fill('ada@')
  await expect(page.locator('c2-form-field').nth(0)).toHaveState('user-invalid')
})

test('submit() validates like a submit button', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await host(page).evaluate((element) => (element as Form).submit())
  await expect(summary(page)).toBeFocused()
})

test('writes no attribute on its host or the form', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form><form><c2-form-field label="Name"><c2-text-field name="name" required></c2-text-field></c2-form-field><c2-form-field label="Email"><c2-text-field name="email" required></c2-text-field></c2-form-field><c2-button type="submit">Save</c2-button></form></c2-form>`,
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page)).toBeVisible()
  await expect(host(page)).toHaveJSProperty('attributes.length', 0)
  await expect(page.locator('form')).toHaveJSProperty('attributes.length', 0)
})

test('is accessible after a failed submit', async ({ page, renderScenario }) => {
  await renderScenario(account())
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(summary(page)).toBeFocused()
  await accessible(page)
})

for (const novalidate of [false, true])
  test(`a valid-submit handler that empties the form and checks it shows no error${novalidate ? ' (novalidate form)' : ''}`, async ({
    page,
    renderScenario,
  }) => {
    await renderScenario(
      `<c2-form><form${novalidate ? ' novalidate' : ''}><c2-form-field label="City"><input name="city" required value="Lyon"></c2-form-field><button>Save</button></form></c2-form>`,
    )
    // Save, empty the field for the next entry, and disable Save until it is valid again.
    await page.locator('c2-form').evaluate((element) =>
      element.addEventListener('valid-submit', () => {
        const form = element.querySelector('form')!
        form.querySelector('input')!.value = ''
        form.querySelector('button')!.disabled = !form.checkValidity()
      }),
    )
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
    await expect(page.locator('c2-form-field')).not.toHaveState('user-invalid')
  })

test("a novalidate form's own submit handler that checks it shows the errors and the summary", async ({ page, renderScenario }) => {
  // Angular's default: novalidate, and (ngSubmit) returns early when the form is invalid.
  await renderScenario(
    `<c2-form><form novalidate><c2-form-field label="City"><input name="city" required></c2-form-field><c2-form-field label="Zip"><input name="zip" required></c2-form-field><button>Save</button></form></c2-form>`,
  )
  await page.locator('form').evaluate((form: HTMLFormElement) => form.addEventListener('submit', () => form.checkValidity()))
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('c2-form-field').first()).toHaveState('user-invalid')
  await expect(page.locator('c2-form')).toHaveState('invalid')
  await expect(summary(page).locator('[part="summary-heading"]')).toHaveText('There are 2 problems with this form')
})

test('a report a valid-submit handler makes still shows its error', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form><form><c2-form-field label="Email"><input name="email" required value="a@b.c"></c2-form-field><button>Save</button></form></c2-form>`,
  )
  // The server says the address is taken: the page reports it.
  await page.locator('c2-form').evaluate((element) =>
    element.addEventListener('valid-submit', () => {
      const form = element.querySelector('form')!
      form.querySelector('input')!.setCustomValidity('Email taken')
      form.reportValidity()
    }),
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('c2-form-field')).toHaveState('user-invalid')
})

test('a second submit while an async validator decides is ignored, and a rejected one can be sent again', async ({ page, renderScenario }) => {
  await renderScenario('<c2-form><form><input name="email" value="a@b.c" aria-label="Email" /><button>Save</button></form></c2-form>')
  const result = await page.evaluate(async () => {
    const element = document.querySelector('c2-form')!
    const button = document.querySelector('button')!
    const answers: ((errors: Record<string, string>) => void)[] = []
    let submits = 0
    element.addEventListener('valid-submit', () => submits++)
    element.validator = () => new Promise((resolve) => answers.push(resolve))
    const settle = () => new Promise((resolve) => setTimeout(resolve))
    button.click()
    button.click()
    const asked = answers.length
    answers.forEach((answer) => answer({}))
    await settle()
    const first = submits
    button.click()
    answers.at(-1)!({})
    await settle()
    return { asked, first, again: submits }
  })
  expect(result).toEqual({ asked: 1, first: 1, again: 2 })
})

test('values changed and submitted again during validation are validated too, with their own submitter', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-form><form><input name="user" value="ada" aria-label="User" /><button id="save">Save</button><button id="publish">Publish</button></form></c2-form>',
  )
  const result = await page.evaluate(async () => {
    const element = document.querySelector('c2-form')!
    const input = document.querySelector('input')!
    const asked: unknown[] = []
    const answers: ((errors: Record<string, string>) => void)[] = []
    const sent: unknown[] = []
    element.addEventListener('valid-submit', (event) => {
      const { values, submitter } = (event as CustomEvent<{ values: Record<string, unknown>; submitter: HTMLElement | null }>).detail
      sent.push([values.user, submitter?.id])
    })
    element.validator = (values) => {
      asked.push(values.user)
      return new Promise((resolve) => answers.push(resolve))
    }
    const settle = () => new Promise((resolve) => setTimeout(resolve))
    document.getElementById('save')!.click()
    input.value = 'bob'
    document.getElementById('publish')!.click()
    answers[0]({})
    await settle()
    const early = [...sent]
    answers[1]?.({})
    await settle()
    return { asked, early, sent }
  })
  expect(result).toEqual({ asked: ['ada', 'bob'], early: [], sent: [['bob', 'publish']] })
})

test('the last button pressed during validation is the one that submits, and a failed check does not lose it', async ({
  page,
  renderScenario,
  expectedErrors,
}) => {
  expectedErrors.push('offline')
  await renderScenario(
    '<c2-form><form><input name="user" value="ada" aria-label="User" /><button id="save">Save</button><button id="publish">Publish</button></form></c2-form>',
  )
  const sent = await page.evaluate(async () => {
    const element = document.querySelector('c2-form')!
    const checks: { resolve(errors: Record<string, string>): void; reject(reason: Error): void }[] = []
    const sent: unknown[] = []
    element.addEventListener('valid-submit', (event) => sent.push((event as CustomEvent<{ submitter: HTMLElement | null }>).detail.submitter?.id))
    element.validator = () => new Promise((resolve, reject) => checks.push({ resolve, reject }))
    const settle = () => new Promise((resolve) => setTimeout(resolve))
    const click = (id: string) => document.getElementById(id)!.click()
    click('save')
    click('publish')
    checks[0].resolve({})
    await settle()
    checks[1]?.resolve({})
    await settle()
    click('save')
    document.querySelector('input')!.value = 'bob'
    click('save')
    checks[2].reject(new Error('offline'))
    await settle()
    checks[3]?.resolve({})
    await settle()
    return sent
  })
  expect(sent).toEqual(['publish', 'save'])
})

test('a submit ignored during validation does not lend its button to a later one', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form><form><input name="user" value="ada" aria-label="User" /><c2-button id="publish" type="submit">Publish</c2-button></form></c2-form>`,
  )
  const submitter = await page.evaluate(async () => {
    const element = document.querySelector('c2-form')!
    const form = document.querySelector('form')!
    const answers: ((errors: Record<string, string>) => void)[] = []
    let submitter: unknown = 'none'
    element.addEventListener('valid-submit', (event) => (submitter = (event as CustomEvent<{ submitter: HTMLElement | null }>).detail.submitter))
    element.validator = () => new Promise((resolve) => answers.push(resolve))
    const settle = () => new Promise((resolve) => setTimeout(resolve))
    form.requestSubmit()
    // c2-button is remembered by its click, since its requestSubmit() names no submitter.
    document.getElementById('publish')!.click()
    form.requestSubmit()
    answers[0]({ user: 'Taken' })
    await settle()
    document.querySelector('input')!.value = 'bob'
    form.requestSubmit()
    answers.at(-1)!({})
    await settle()
    return submitter
  })
  expect(submitter).toBeNull()
})

test('a press on a running submit button does not lend it to a later submit', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form><form><input name="user" value="ada" aria-label="User" /><c2-button type="submit" running>Publish</c2-button></form></c2-form>`,
  )
  await page.getByRole('button', { name: 'Publish' }).click({ force: true })
  const submitter = await page.evaluate(async () => {
    const element = document.querySelector('c2-form')!
    document.querySelector('c2-button')!.running = false
    const sent = new Promise((resolve) => element.addEventListener('valid-submit', (event) => resolve((event as CustomEvent).detail.submitter), { once: true }))
    document.querySelector('form')!.requestSubmit()
    return sent
  })
  expect(submitter).toBeNull()
})

test('Enter held after the submit ended submits once and does not lend its button to a later submit', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form><form><input name="user" value="ada" aria-label="User" /><c2-button id="publish" type="submit">Publish</c2-button></form></c2-form>`,
  )
  await page.evaluate(() => {
    const sent: (string | undefined)[] = []
    Object.assign(window, { sent })
    document.querySelector('c2-form')!.addEventListener('valid-submit', (event) => {
      const { submitter, waitUntil } = (event as CustomEvent<{ submitter: HTMLElement | null; waitUntil: (work: Promise<unknown>) => void }>).detail
      sent.push(submitter?.id)
      waitUntil(new Promise((resolve) => setTimeout(resolve, 20)))
    })
  })
  const button = page.getByRole('button', { name: 'Publish' })
  const sent = () => page.evaluate(() => (window as unknown as { sent: (string | undefined)[] }).sent)
  await button.focus()
  await page.keyboard.down('Enter')
  await expect.poll(sent).toEqual(['publish'])
  await expect(button).toBeEnabled()
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  expect(await sent()).toEqual(['publish'])
  await page.evaluate(() => document.querySelector('form')!.requestSubmit())
  await expect.poll(sent).toEqual(['publish', undefined])
})

test('a reset allows an immediate repeat submit even if the first validator never answers', async ({ page, renderScenario }) => {
  await renderScenario('<c2-form><form><button>Save</button></form></c2-form>')
  const attempts = await page.evaluate(() => {
    const element = document.querySelector('c2-form')!
    const form = document.querySelector('form')!
    let calls = 0
    element.validator = () => {
      calls++
      return new Promise(() => {})
    }
    form.requestSubmit()
    form.reset()
    form.requestSubmit()
    return calls
  })
  expect(attempts).toBe(2)
})

test('a reset stops validation even when the answer comes before the next timer', async ({ page, renderScenario }) => {
  await renderScenario('<c2-form><form><input name="user" value="ada" aria-label="User" /><button>Save</button></form></c2-form>')
  const submits = await page.evaluate(async () => {
    const element = document.querySelector('c2-form')!
    const button = document.querySelector('button')!
    const answers: ((errors: Record<string, string>) => void)[] = []
    let submits = 0
    element.addEventListener('valid-submit', () => submits++)
    element.validator = () => new Promise((resolve) => answers.push(resolve))
    const settle = () => new Promise((resolve) => setTimeout(resolve))
    button.click()
    document.querySelector('form')!.reset()
    // The validator may answer before the timer that reads the reset controls.
    answers[0]({})
    await settle()
    const stale = submits
    button.click()
    // The page keeps the values after all: so does the submit.
    document.addEventListener('reset', (event) => event.preventDefault(), { once: true })
    document.querySelector('form')!.reset()
    await settle()
    answers[1]?.({})
    await settle()
    return [stale, submits]
  })
  expect(submits).toEqual([0, 1])
})

test('a submit being validated goes on when the form is moved', async ({ page, renderScenario }) => {
  await renderScenario('<c2-form><form><input name="user" value="ada" aria-label="User" /><button>Save</button></form></c2-form><main></main>')
  const submits = await page.evaluate(async () => {
    const element = document.querySelector('c2-form')!
    let answer = (_errors: Record<string, string>) => {}
    let submits = 0
    element.addEventListener('valid-submit', () => submits++)
    element.validator = () => new Promise((resolve) => (answer = resolve))
    document.querySelector('button')!.click()
    document.querySelector('main')!.append(element)
    await element.updateComplete
    answer({})
    await new Promise((resolve) => setTimeout(resolve))
    return submits
  })
  expect(submits).toBe(1)
})

for (const [name, field] of [
  ['a text field', '<c2-text-field name="code" required></c2-text-field>'],
  ['a one-time code field', '<c2-otp-input name="code" required></c2-otp-input>'],
])
  test(`Enter in ${name} of a form without a submit button shows the form's own errors`, async ({ page, renderScenario }) => {
    await renderScenario(`<c2-form><form><c2-form-field label="Code">${field}</c2-form-field></form></c2-form>`)
    await record(page, 'invalid-submit')
    await page.getByRole('textbox', { name: 'Code' }).press('Enter')
    await expect(host(page)).toHaveAttribute('data-events', /"name":"code"/)
    await expect(page.locator('c2-form-field').getByText('Fill in this field.', { exact: true })).toBeVisible()
  })
