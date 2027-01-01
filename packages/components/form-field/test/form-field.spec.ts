import type { Page } from '@playwright/test'
import type { FormField } from '../src/form-field'
import { test, expect, accessible } from '../../../../tests/component-fixture'

const field = (page: Page) => page.locator('c2-form-field')
const supporting = (page: Page) => page.locator('c2-form-field').locator('.supporting-text')

test('names and describes the input inside a c2-text-field', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Email" hint="We'll send a confirmation link."><c2-text-field name="email" type="email"></c2-text-field></c2-form-field>`,
  )
  const input = page.getByRole('textbox', { name: 'Email' })
  await expect(input).toBeVisible()
  await expect(input).toHaveAccessibleDescription("We'll send a confirmation link.")
  // The field draws the hint; the text field hides its own line while managed.
  await expect(page.locator('c2-text-field').locator('.supporting-text')).toHaveCount(0)
  await expect(supporting(page)).toHaveText("We'll send a confirmation link.")
})

test('slotted label and hint win over the attributes', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Ignored" hint="Ignored"><span slot="label">Display name</span><span slot="hint">Shown on your <b>profile</b>.</span><c2-text-field></c2-text-field></c2-form-field>`,
  )
  const input = page.getByRole('textbox', { name: 'Display name' })
  await expect(input).toHaveAccessibleDescription('Shown on your profile.')
})

test('clicking the label focuses the control', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Full name"><c2-text-field></c2-text-field></c2-form-field>`)
  await field(page).locator('[part="label"]').click()
  await expect(page.getByRole('textbox', { name: 'Full name' })).toBeFocused()
})

test('shows nothing while untouched, then the error on validate(), then clears it as the value is fixed', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Email"><c2-text-field type="email" required></c2-text-field></c2-form-field>`)
  const input = page.getByRole('textbox', { name: 'Email' })
  await expect(field(page)).toHaveState('invalid')
  await expect(field(page)).not.toHaveState('user-invalid')
  await input.fill('ada@')
  await expect(field(page)).not.toHaveState('user-invalid')

  await field(page).evaluate((element) => (element as FormField).validate())
  await expect(field(page)).toHaveState('user-invalid')
  await expect(supporting(page)).toHaveText('Enter an email address, like name@example.com.')
  await expect(input).toHaveAccessibleDescription('Error: Enter an email address, like name@example.com.')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('c2-text-field')).toHaveState('error')

  await input.fill('ada@example.com')
  await expect(field(page)).not.toHaveState('user-invalid')
  await expect(input).not.toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('c2-text-field')).not.toHaveState('error')
})

test('shows the error when a form submit finds the control invalid', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Full name"><c2-text-field name="fullName" required></c2-text-field></c2-form-field><button>Save</button></form>`,
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(supporting(page)).toHaveText('Fill in this field.')
})

/** Runs the page's silent check, then lets the task and any update it scheduled finish. */
const checkSilently = (page: Page) =>
  page.locator('form').evaluate(async (form: HTMLFormElement) => {
    const valid = form.checkValidity()
    await new Promise((resolve) => setTimeout(resolve))
    await Promise.all([...form.querySelectorAll('c2-form-field')].map((element) => (element as FormField).updateComplete))
    return valid
  })

test("a page's silent form.checkValidity() shows no error; the submit attempt after it does", async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Full name"><c2-text-field name="fullName" required></c2-text-field></c2-form-field>
      <c2-form-field label="City"><input name="city" required></c2-form-field><button>Save</button></form>`,
  )
  // A page that enables its submit button from the form's validity checks on load and on every edit.
  expect(await checkSilently(page)).toBe(false)
  await expect(field(page).first()).not.toHaveState('user-invalid')
  await expect(field(page).nth(1)).not.toHaveState('user-invalid')
  await expect(supporting(page).first()).not.toHaveText('Fill in this field.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(field(page).first()).toHaveState('user-invalid')
  await expect(field(page).nth(1)).toHaveState('user-invalid')
})

test('Enter in a native input is a submit attempt', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Full name"><input name="fullName"></c2-form-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field><button>Save</button></form>`,
  )
  await page.locator('input[name="fullName"]').press('Enter')
  await expect(field(page).nth(1)).toHaveState('user-invalid')
  await expect(field(page).first()).not.toHaveState('user-invalid')
})

test("the page's own form.reportValidity() or requestSubmit() shows the errors", async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Full name"><c2-text-field name="fullName" required></c2-text-field></c2-form-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>`,
  )
  // A wizard's Next button, which is no submit button, checks its step with a report.
  await page.locator('form').evaluate((form: HTMLFormElement) => form.reportValidity())
  await expect(field(page).first()).toHaveState('user-invalid')
  await expect(field(page).nth(1)).toHaveState('user-invalid')
  await expect(page.getByRole('textbox', { name: 'Full name' })).toBeFocused()
})

test('a silent check on change, then the focus moving into a failing field, shows no error', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Name"><c2-text-field name="name"></c2-text-field></c2-form-field>
      <c2-form-field label="Email"><c2-text-field name="email" required></c2-text-field></c2-form-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field><button>Save</button></form>`,
  )
  await page.locator('form').evaluate((form: HTMLFormElement) => form.addEventListener('change', () => form.checkValidity()))
  await page.getByRole('textbox', { name: 'Name' }).fill('Ada')
  await page.getByRole('textbox', { name: 'Email' }).click()
  await page.keyboard.type('a')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('textbox', { name: 'City' })).toBeFocused()
  await expect(field(page).nth(2)).not.toHaveState('user-invalid')
})

test('Enter that submits nothing is no submit attempt', async ({ page, renderScenario }) => {
  // Two text inputs and no submit button: Enter does not submit the form.
  await renderScenario(
    `<form><c2-form-field label="First"><input name="first"></c2-form-field><c2-form-field label="Last"><input name="last"></c2-form-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>`,
  )
  await page.locator('form').evaluate((form: HTMLFormElement) => form.addEventListener('change', () => form.checkValidity()))
  await page.locator('input[name="first"]').fill('Ada')
  await page.locator('input[name="first"]').press('Enter')
  await page.locator('input[name="last"]').focus()
  await expect(field(page).nth(2)).not.toHaveState('user-invalid')
})

test("a report whose first failing control is a native input, or already has the focus, shows every field's error", async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Code"><input name="code" required></c2-form-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>`,
  )
  await page.locator('input[name="code"]').focus()
  await page.locator('form').evaluate((form: HTMLFormElement) => form.requestSubmit())
  await expect(field(page).first()).toHaveState('user-invalid')
  await expect(field(page).nth(1)).toHaveState('user-invalid')
})

test("a control's own reportValidity() shows its field's error", async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>`)
  await page.getByRole('textbox', { name: 'City' }).focus()
  await page.locator('c2-text-field').evaluate((element) => (element as HTMLElement & { reportValidity(): boolean }).reportValidity())
  await expect(field(page)).toHaveState('user-invalid')
})

test('a failed submit shows the errors when a handler stops the click from propagating', async ({ page, renderScenario }) => {
  // A modal that keeps its clicks from closing it, or a framework's `@click.stop`.
  await renderScenario(
    `<div onclick="event.stopPropagation()"><form><c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field><button>Save</button></form></div>`,
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(field(page)).toHaveState('user-invalid')
})

test("a check in the submit button's own click handler, or a cancelled click, shows no error", async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field>
      <button onclick="this.form.checkValidity(); event.preventDefault()">Save</button></form>`,
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('Enter in the only input of a form without a submit button is a submit attempt', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Code"><input name="code" required></c2-form-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>`,
  )
  await page.locator('input[name="code"]').press('Enter')
  await expect(field(page).first()).toHaveState('user-invalid')
  await expect(field(page).nth(1)).toHaveState('user-invalid')
})

test('a check the page runs in its submit handler after a valid submit shows no error', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-form-field label="City"><input name="city" required value="Lyon"></c2-form-field><button>Save</button></form>`)
  // Save, empty the field for the next entry, and disable Save until it is valid again.
  await page.locator('form').evaluate((form: HTMLFormElement) =>
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      form.querySelector('input')!.value = ''
      form.querySelector('button')!.disabled = !form.checkValidity()
    }),
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('a check in the submit handler of a form inside a shadow root shows no error after a valid submit', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="app"></div>`)
  // An app whose own components render the form in their shadow roots (Lit, Stencil, Angular ShadowDom).
  await page.evaluate(() => {
    const root = document.getElementById('app')!.attachShadow({ mode: 'open' })
    root.innerHTML = `<form><c2-form-field label="City"><input name="city" required value="Lyon"></c2-form-field><button>Save</button></form>`
    const form = root.querySelector('form')!
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      form.querySelector('input')!.value = ''
      form.querySelector('button')!.disabled = !form.checkValidity()
    })
  })
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('a failed submit of a form inside a closed shadow root shows the errors', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="app"></div>`)
  const box = await page.evaluate(async () => {
    const root = document.getElementById('app')!.attachShadow({ mode: 'closed' })
    root.innerHTML = `<form><c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field><button>Save</button></form>`
    ;(window as unknown as { appRoot: ShadowRoot }).appRoot = root
    // Measure once the field has rendered and moved the button.
    await new Promise((resolve) => requestAnimationFrame(resolve))
    const { x, y, width, height } = root.querySelector('button')!.getBoundingClientRect()
    return { x: x + width / 2, y: y + height / 2 }
  })
  await page.mouse.click(box.x, box.y)
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { appRoot: ShadowRoot }).appRoot.querySelector('c2-form-field')!.matches(':state(user-invalid)')))
    .toBe(true)
})

test("a standalone control's report in a shadow root does not show the error of a field a form check reaches meanwhile", async ({ page, renderScenario }) => {
  await renderScenario(`<div id="app"></div>`)
  await page.evaluate(() => {
    const root = document.getElementById('app')!.attachShadow({ mode: 'open' })
    root.innerHTML = `<form><c2-form-field label="Name"><c2-text-field name="name"></c2-text-field></c2-form-field>
      <c2-text-field name="query" aria-label="Query" required></c2-text-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>`
    const form = root.querySelector('form')!
    form.addEventListener('change', () => form.checkValidity())
  })
  await page.getByRole('textbox', { name: 'Name' }).fill('Ada')
  await page.locator('c2-text-field[name="query"]').evaluate((element) => (element as HTMLElement & { reportValidity(): boolean }).reportValidity())
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await expect(field(page).nth(1)).not.toHaveState('user-invalid')
})

test('a click on a component inside a submit button counts as a submit attempt', async ({ page, renderScenario, browserName }) => {
  test.skip(browserName === 'firefox', 'Firefox runs only the inner button, which has no form: nothing submits')
  await renderScenario(
    `<form><c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field><button><span id="icon"></span> Save</button></form>`,
  )
  await page.evaluate(() => {
    // An icon component that renders a plain button of its own in its shadow root.
    document.getElementById('icon')!.attachShadow({ mode: 'open' }).innerHTML = `<button type="submit">★</button>`
  })
  await page.getByRole('button', { name: '★', exact: true }).click()
  await expect(field(page)).toHaveState('user-invalid')
})

test("one control's report shows its own error, not those of a form check the page runs meanwhile", async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Email"><input name="email" required></c2-form-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>`,
  )
  await page.locator('form').evaluate((form: HTMLFormElement) => {
    // A page that checks the whole form whenever a field is reported.
    form.querySelector('input')!.addEventListener('invalid', () => form.checkValidity(), { once: true })
    form.querySelector('input')!.reportValidity()
  })
  await expect(field(page).first()).toHaveState('user-invalid')
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await expect(field(page).nth(1)).not.toHaveState('user-invalid')
  // A c2 control's report goes through ElementInternals: its own field shows the error.
  await page.locator('c2-text-field').evaluate((element) => (element as HTMLElement & { reportValidity(): boolean }).reportValidity())
  await expect(field(page).nth(1)).toHaveState('user-invalid')
})

test("a standalone control's report does not show the error of a field a form check reaches meanwhile", async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Name"><c2-text-field name="name"></c2-text-field></c2-form-field>
      <c2-text-field name="query" aria-label="Query" required></c2-text-field>
      <c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>`,
  )
  await page.locator('form').evaluate((form: HTMLFormElement) => form.addEventListener('change', () => form.checkValidity()))
  await page.getByRole('textbox', { name: 'Name' }).fill('Ada')
  // The report moves the focus to Query, so Name fires change, whose handler checks the whole form.
  await page.locator('c2-text-field[name="query"]').evaluate((element) => (element as HTMLElement & { reportValidity(): boolean }).reportValidity())
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await expect(field(page).nth(1)).not.toHaveState('user-invalid')
})

test('a novalidate form that checks itself in its submit handler shows the errors', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form novalidate><c2-form-field label="Email"><c2-text-field name="email" required></c2-text-field></c2-form-field><button>Send</button></form>`,
  )
  await page.locator('form').evaluate((form: HTMLFormElement) =>
    form.addEventListener('submit', (event) => {
      if (!form.checkValidity()) event.preventDefault()
    }),
  )
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(field(page)).toHaveState('user-invalid')
})

test('a control tied to the form by its form attribute shows its error on submit', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="host"></div>`)
  await page.evaluate(() => {
    // A form-associated control with no form getter of its own, outside the form it names.
    class TestRequired extends HTMLElement {
      static formAssociated = true
      internals = this.attachInternals()
      get validity() {
        return this.internals.validity
      }
      get validationMessage() {
        return this.internals.validationMessage
      }
      checkValidity() {
        return this.internals.checkValidity()
      }
      connectedCallback() {
        this.internals.setValidity({ valueMissing: true }, 'Fill in this field.', this)
        this.tabIndex = 0
      }
    }
    customElements.define('test-required', TestRequired)
    document.getElementById('host')!.innerHTML = `<form id="order"><button>Order</button></form>
      <c2-form-field label="Quantity"><test-required form="order"></test-required></c2-form-field>`
  })
  await page.getByRole('button', { name: 'Order' }).click()
  await expect(field(page)).toHaveState('user-invalid')
})

test('a check a framework runs after a novalidate form submitted, in a later frame, shows no error', async ({ page, renderScenario }) => {
  await renderScenario(`<form novalidate><c2-form-field label="Email"><input name="email" required value="a@b.c"></c2-form-field><button>Send</button></form>`)
  await page.locator('form').evaluate((form: HTMLFormElement) =>
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      // A framework's reset: no native reset event, and its re-render checks after the dispatch.
      form.querySelector('input')!.value = ''
      requestAnimationFrame(() => (form.querySelector('button')!.disabled = !form.checkValidity()))
    }),
  )
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled()
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('Enter in the only text input of a form that also has a date input shows the errors', async ({ page, renderScenario }) => {
  // A date picker does not block implicit submission: Enter in Name submits, and the browser validates.
  await renderScenario(
    `<form><c2-form-field label="Name"><input name="name" required></c2-form-field><c2-form-field label="Born"><input type="date" name="born" required></c2-form-field></form>`,
  )
  await page.locator('input[name="name"]').press('Enter')
  await expect(field(page).first()).toHaveState('user-invalid')
})

test('a check a keypress handler runs before cancelling the Enter shows no error', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-form-field label="Search"><input name="q" required></c2-form-field></form>`)
  await page.locator('form').evaluate((form: HTMLFormElement) =>
    form.querySelector('input')!.addEventListener('keypress', (event) => {
      if (event.key !== 'Enter') return
      // The page enables its search button from a check, then handles the Enter itself.
      form.checkValidity()
      event.preventDefault()
    }),
  )
  await page.locator('input[name="q"]').press('Enter')
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('a check the submit handler runs after a formnovalidate Save draft shows no error', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Email"><input name="email" required></c2-form-field><button formnovalidate>Save draft</button><button>Send</button></form>`,
  )
  await page.locator('form').evaluate((form: HTMLFormElement) =>
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      form.dataset.complete = String(form.checkValidity())
    }),
  )
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.locator('form')).toHaveAttribute('data-complete', 'false')
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('a novalidate form that saves, resets and checks again in its submit handler shows no error', async ({ page, renderScenario }) => {
  await renderScenario(`<form novalidate><c2-form-field label="Email"><input name="email" required value="a@b.c"></c2-form-field><button>Send</button></form>`)
  await page.locator('form').evaluate((form: HTMLFormElement) =>
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      if (!form.checkValidity()) return
      form.querySelector('input')!.defaultValue = ''
      form.reset()
      form.querySelector('button')!.disabled = !form.checkValidity()
    }),
  )
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled()
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('requestSubmit() from a plain button shows the errors', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="City"><c2-text-field name="city" required></c2-text-field></c2-form-field></form>
      <button type="button" onclick="document.querySelector('form').requestSubmit()">Send</button>`,
  )
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(field(page)).toHaveState('user-invalid')
})

test('a slotted error with data-match is used for its validity key only', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Email">
      <c2-text-field type="email" required></c2-text-field>
      <span slot="error" data-match="valueMissing">Enter your email address.</span>
      <span slot="error">Check the email address.</span>
    </c2-form-field>`)
  const input = page.getByRole('textbox', { name: 'Email' })
  await field(page).evaluate((element) => (element as FormField).validate())
  await expect(supporting(page)).toHaveText('Enter your email address.')
  await input.fill('nope')
  await expect(supporting(page)).toHaveText('Check the email address.')
})

test('error-text makes the control invalid and blocks a form submit', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Handle" error-text="That handle is taken."><c2-text-field name="handle" value="admin"></c2-text-field></c2-form-field></form>`,
  )
  await expect.poll(() => page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(false)
  await expect(supporting(page)).toHaveText('That handle is taken.')
  await field(page).evaluate((element) => element.removeAttribute('error-text'))
  await expect.poll(() => page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(true)
})

test('a server error shows until the user edits the control', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Email"><c2-text-field name="email" value="ada@example.com"></c2-text-field></c2-form-field>`)
  await field(page).evaluate((element) => (element as FormField).setServerError('Already registered.'))
  await expect(supporting(page)).toHaveText('Already registered.')
  await expect(page.locator('c2-text-field')).toHaveJSProperty('validity.customError', true)
  await page.getByRole('textbox', { name: 'Email' }).press('End')
  await page.keyboard.type('x')
  await expect(field(page)).not.toHaveState('user-invalid')
  await expect(page.locator('c2-text-field')).toHaveJSProperty('validity.valid', true)
})

test('a warning shows without blocking validity', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Password" hint="12 characters or more." warning-text="This password appeared in a data breach."><c2-text-field type="password"></c2-text-field></c2-form-field>`,
  )
  await expect(field(page)).toHaveState('warning')
  await expect(supporting(page).locator('.warning')).toHaveText('This password appeared in a data breach.')
  await expect(supporting(page).locator('.hint')).toBeHidden()
  await expect(page.locator('c2-text-field')).toHaveJSProperty('validity.valid', true)
})

test('validate-on="blur" shows the error when focus leaves an edited control', async ({ page, renderScenario }) => {
  // A second focusable element gives Tab somewhere to go: with only one, Firefox can wrap focus back to the same input.
  await renderScenario(
    `<c2-form-field label="Email" validate-on="blur"><c2-text-field type="email"></c2-text-field></c2-form-field><button type="button">Next</button>`,
  )
  const input = page.getByRole('textbox', { name: 'Email' })
  const next = page.getByRole('button', { name: 'Next' })
  await input.focus()
  await page.keyboard.press('Tab')
  await expect(next).toBeFocused()
  await expect(field(page)).not.toHaveState('user-invalid')
  await input.fill('ada@')
  await expect(field(page)).not.toHaveState('user-invalid')
  await page.keyboard.press('Tab')
  await expect(next).toBeFocused()
  await expect(field(page)).toHaveState('user-invalid')
})

test('validate-on="input" shows the error while typing', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Email" validate-on="input"><c2-text-field type="email"></c2-text-field></c2-form-field>`)
  await page.getByRole('textbox', { name: 'Email' }).fill('ada@')
  await expect(field(page)).toHaveState('user-invalid')
})

test('marks required fields with an asterisk, or optional ones with "Optional"', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Name"><c2-text-field required></c2-text-field></c2-form-field>
    <c2-form-field label="Company" necessity="optional"><c2-text-field></c2-text-field></c2-form-field>
    <c2-form-field label="Code" necessity="none"><c2-text-field required></c2-text-field></c2-form-field>`)
  await expect(field(page).nth(0).locator('.required')).toHaveText('*')
  await expect(field(page).nth(1).locator('.optional')).toHaveText('Optional')
  await expect(field(page).nth(2).locator('.required, .optional')).toHaveCount(0)
  await expect(field(page).nth(0)).toHaveState('required')
  // The marker is decoration: the name stays the label text.
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toBeVisible()
})

test('counts characters against maxlength', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Bio" counter><c2-textarea maxlength="20"></c2-textarea></c2-form-field>`)
  const counter = field(page).locator('[part="counter"]')
  await expect(counter).toHaveText('0 / 20')
  await page.getByRole('textbox', { name: 'Bio' }).fill('Mathematician, w')
  await expect(counter).toHaveText('16 / 20')
  await expect(counter).not.toHaveClass(/near/)
  await page.keyboard.type('rite')
  await expect(counter).toHaveText('20 / 20')
  await expect(counter).toHaveClass(/near/)
  await expect(field(page).locator('.live')).toHaveText('0 characters left')
})

test('names a c2-select trigger and shows a choice message', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Country"><c2-select required placeholder="Select a country">
      <c2-list-item value="GB">United Kingdom</c2-list-item><c2-list-item value="FR">France</c2-list-item>
    </c2-select></c2-form-field>`)
  await field(page).evaluate((element) => (element as FormField).validate())
  const trigger = page.getByRole('button', { name: 'Country' })
  await expect(trigger).toHaveAccessibleDescription('Error: Select an option.')
  await expect(page.locator('c2-select')).toHaveState('error')
  await trigger.click()
  await page.locator('c2-list-item', { hasText: 'France' }).click()
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('a checkbox keeps its own text as its name and gets the error as description', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field><c2-checkbox name="terms" required>I agree to the terms</c2-checkbox></c2-form-field>`)
  await expect(field(page).locator('[part="label-row"]')).toBeHidden()
  await field(page).evaluate((element) => (element as FormField).validate())
  const box = page.getByRole('checkbox', { name: 'I agree to the terms' })
  await expect(box).toHaveAccessibleDescription('Error: Check this box to continue.')
  await expect(page.locator('c2-checkbox')).toHaveState('error')
  await box.check()
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('a switch gets the hint as description', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field hint="Every Monday."><c2-switch>Weekly digest</c2-switch></c2-form-field>`)
  await expect(page.getByRole('switch', { name: 'Weekly digest' })).toHaveAccessibleDescription('Every Monday.')
})

test('the control gets its own line back when it leaves the field', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Email"><c2-text-field help="Own help"></c2-text-field></c2-form-field><div id="out"></div>`)
  await expect(page.locator('c2-text-field').locator('.supporting-text')).toHaveCount(0)
  await page.evaluate(() => document.querySelector('#out')!.append(document.querySelector('c2-text-field')!))
  await expect(page.locator('c2-text-field').locator('.supporting-text')).toHaveText('Own help')
  await expect(page.getByRole('textbox')).not.toHaveAccessibleName('Email')
})

test('claims a control that upgrades after the field', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Late"><late-field></late-field></c2-form-field>`)
  await page.evaluate(async () => {
    const TextField = customElements.get('c2-text-field')!
    customElements.define('late-field', class extends TextField {})
    await customElements.whenDefined('late-field')
  })
  await expect(page.getByRole('textbox', { name: 'Late' })).toBeVisible()
})

test('a form reset clears the shown error', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-form-field label="Name"><c2-text-field required></c2-text-field></c2-form-field><button type="reset">Reset</button></form>`)
  await field(page).evaluate((element) => (element as FormField).validate())
  await expect(field(page)).toHaveState('user-invalid')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(field(page)).not.toHaveState('user-invalid')
})

test('writes no attribute on its host or its children', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Email" hint="Hint"><c2-text-field type="email" required></c2-text-field></c2-form-field>`)
  await field(page).evaluate((element) => (element as FormField).validate())
  await expect(field(page)).toHaveState('user-invalid')
  const attributes = await page
    .locator('main')
    .evaluate((main) => [...main.querySelectorAll('*')].map((el) => [el.localName, el.getAttributeNames().sort().join(',')]))
  expect(attributes).toEqual([
    ['c2-form-field', 'hint,label'],
    ['c2-text-field', 'required,type'],
  ])
})

test('is accessible with a hint, an error and a warning', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Email" hint="We'll send a link."><c2-text-field type="email"></c2-text-field></c2-form-field>
    <c2-form-field label="Name" id="err"><c2-text-field required></c2-text-field></c2-form-field>
    <c2-form-field label="Password" warning-text="Weak password."><c2-text-field type="password"></c2-text-field></c2-form-field>
    <c2-form-field><c2-checkbox required>I agree</c2-checkbox></c2-form-field>`)
  await page.locator('#err').evaluate((element) => (element as FormField).validate())
  await accessible(page)
})

test('looks through an Astro island and a style element for its control', async ({ page, renderScenario }) => {
  // The shape an Astro island takes in the docs: a `<style>` before the first island, then the wrapper.
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text())
  })
  await renderScenario(
    `<c2-form-field label="Email" hint="Work address"><style>astro-island { display: contents }</style><astro-island><c2-text-field></c2-text-field></astro-island></c2-form-field>`,
  )
  const input = page.getByRole('textbox', { name: 'Email' })
  await expect(input).toBeVisible()
  await expect(input).toHaveAccessibleDescription('Work address')
  expect(warnings.filter((text) => text.includes('field protocol'))).toEqual([])
})

test('claims a control that upgrades late inside an island', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Late"><astro-island><late-wrapped-field></late-wrapped-field></astro-island></c2-form-field>`)
  await page.evaluate(async () => {
    const TextField = customElements.get('c2-text-field')!
    customElements.define('late-wrapped-field', class extends TextField {})
    await customElements.whenDefined('late-wrapped-field')
  })
  await expect(page.getByRole('textbox', { name: 'Late' })).toBeVisible()
})

test('a control laid out with display: contents is the control, not a wrapper', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Plan" hint="Pick any"><c2-checkbox-group style="display: contents"><c2-checkbox value="a">A</c2-checkbox><c2-checkbox value="b">B</c2-checkbox></c2-checkbox-group></c2-form-field>`,
  )
  // The group is adopted: neither checkbox takes the field's hint as its own description.
  await expect(page.getByRole('checkbox', { name: 'A' })).not.toHaveAccessibleDescription('Pick any')
  expect(await page.locator('c2-form-field').evaluate((field) => (field as unknown as { control: Element | null }).control?.localName)).toBe(
    'c2-checkbox-group',
  )
})

test('inside an island, the control is the first control, past decoration and slotted elements', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Price" hint="Before tax"><astro-island><span>$</span><span slot="label-action">Help</span><c2-text-field></c2-text-field></astro-island></c2-form-field>`,
  )
  const input = page.getByRole('textbox', { name: 'Price' })
  await expect(input).toBeVisible()
  await expect(input).toHaveAccessibleDescription('Before tax')
})

test('a second consumer inside an island stays contained in the field', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div id="outer"><c2-form-field label="First"><astro-island><c2-text-field></c2-text-field></astro-island><astro-island id="second"></astro-island></c2-form-field></div>`,
  )
  const escaped = await page.evaluate(async () => {
    let count = 0
    document.getElementById('outer')!.addEventListener('c2-field-connect', () => (count += 1))
    document.getElementById('second')!.append(document.createElement('c2-text-field'))
    await new Promise((resolve) => requestAnimationFrame(resolve))
    return count
  })
  expect(escaped).toBe(0)
})

test('a control group upgrading after its children is still the control', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Plan"><late-group style="display: contents"><c2-checkbox value="a">A</c2-checkbox></late-group></c2-form-field>`)
  // The child is a consumer already; the group is not defined yet, so it must not be looked through.
  expect(await page.locator('c2-form-field').evaluate((field) => (field as unknown as { control: Element | null }).control?.localName)).toBe('late-group')
})

test('inside an island, a button or an undefined icon is decoration, and a control rendered later is adopted', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Price" hint="Before tax"><astro-island id="island"><c2-button>?</c2-button><icon-not-defined></icon-not-defined></astro-island></c2-form-field>`,
  )
  // The island renders its native input after the field connected.
  await page.evaluate(() => {
    const input = document.createElement('input')
    input.setAttribute('aria-describedby', '')
    document.getElementById('island')!.append(input)
  })
  await expect.poll(() => page.locator('c2-form-field').evaluate((field) => (field as unknown as { control: Element | null }).control?.localName)).toBe('input')
})

test('an island is watched for good: its native control is adopted past a later sibling, swapped and released', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Code"><astro-island id="island"></astro-island><p>Six digits.</p></c2-form-field><c2-form-field label="Vendor"><astro-island><vendor-control></vendor-control></astro-island></c2-form-field>`,
  )
  const control = (index: number) =>
    page
      .locator('c2-form-field')
      .nth(index)
      .evaluate((field) => {
        const element = (field as unknown as { control: Element | null }).control
        return element ? `${element.localName}${element.id ? '#' + element.id : ''}` : null
      })
  await page.evaluate(() => {
    const input = document.createElement('input')
    input.id = 'first'
    document.getElementById('island')!.append(input)
  })
  await expect.poll(() => control(0)).toBe('input#first')
  await page.evaluate(() => {
    const input = document.createElement('input')
    input.id = 'second'
    document.getElementById('first')!.replaceWith(input)
  })
  await expect.poll(() => control(0)).toBe('input#second')
  // A form-associated element of another library is a control inside an island too.
  await page.evaluate(() => {
    customElements.define(
      'vendor-control',
      class extends HTMLElement {
        static formAssociated = true
      },
    )
  })
  await page.evaluate(() => document.querySelectorAll('c2-form-field')[1].append(document.createElement('span')))
  await expect.poll(() => control(1)).toBe('vendor-control')
})

test('a display: contents control with no control inside it is still the control, and a hidden input is not one', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Name"><contents-input></contents-input></c2-form-field><c2-form-field label="Email"><astro-island><input type="hidden" name="token" /><input type="email" id="email" /></astro-island></c2-form-field>`,
  )
  await page.evaluate(() => {
    customElements.define(
      'contents-input',
      class extends HTMLElement {
        constructor() {
          super()
          this.style.display = 'contents'
          this.attachShadow({ mode: 'open' }).append(document.createElement('input'))
        }
      },
    )
    document.querySelectorAll('c2-form-field')[0].append(document.createElement('span'))
  })
  const control = (index: number) =>
    page
      .locator('c2-form-field')
      .nth(index)
      .evaluate((field) => {
        const element = (field as unknown as { control: Element | null }).control
        return element ? `${element.localName}${element.id ? '#' + element.id : ''}` : null
      })
  await expect.poll(() => control(0)).toBe('contents-input')
  expect(await control(1)).toBe('input#email')
})

test('a plain display: contents element is not looked through: only an Astro island is', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-form-field label="Name"><div style="display: contents"><c2-text-field></c2-text-field></div></c2-form-field>`)
  expect(await page.locator('c2-form-field').evaluate((field) => (field as unknown as { control: Element | null }).control?.localName)).toBe('div')
})

test('an island still loading its control adopts nothing in the meantime, and a nested island is watched', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('field protocol')) warnings.push(message.text())
  })
  await renderScenario(
    `<c2-form-field label="Weight"><astro-island><pending-field></pending-field></astro-island><span>kg</span></c2-form-field><c2-form-field label="Code"><astro-slot><astro-island id="inner"></astro-island></astro-slot></c2-form-field>`,
  )
  const control = (index: number) =>
    page
      .locator('c2-form-field')
      .nth(index)
      .evaluate((field) => (field as unknown as { control: Element | null }).control?.localName ?? null)
  expect(await control(0)).toBe(null)
  // No warning about the decoration: it was never adopted.
  expect(warnings).toEqual([])
  await page.evaluate(() => document.getElementById('inner')!.append(document.createElement('input')))
  await expect.poll(() => control(1)).toBe('input')
})

test('the required asterisk and the status icon are hidden through their parts and reserve no space', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Handle" error-text="That handle is taken."><c2-text-field name="handle" value="admin" required></c2-text-field></c2-form-field>`,
  )
  const marker = field(page).locator('[part="required-indicator"]')
  const icon = field(page).locator('[part="status-icon"]')
  const label = field(page).locator('[part="label"]')
  const message = field(page).locator('.message.error > span')
  await expect(marker).toBeVisible()
  await expect(icon).toBeVisible()
  const labelWidth = (await label.boundingBox())!.width
  const markerWidth = (await marker.boundingBox())!.width
  const iconStart = (await icon.boundingBox())!.x
  expect((await message.boundingBox())!.x).toBeGreaterThan(iconStart)

  await page.addStyleTag({ content: 'c2-form-field::part(required-indicator), c2-form-field::part(status-icon) { display: none }' })
  await expect(marker).toBeHidden()
  await expect(icon).toBeHidden()
  // The message starts where the icon did, and the label lost the asterisk and the margin before it.
  await expect.poll(async () => (await message.boundingBox())!.x).toBeCloseTo(iconStart, 1)
  expect((await label.boundingBox())!.width).toBeLessThan(labelWidth - markerWidth)
})

test('a control wider than a narrow stacked field shrinks with it instead of sticking out', async ({ page, renderScenario }) => {
  await renderScenario(`<div class="column" style="width: 200px"><c2-form-field label="Code"><c2-otp-input length="6"></c2-otp-input></c2-form-field></div>`)
  const column = (await page.locator('.column').boundingBox())!
  const last = (await page.locator('c2-otp-input .cell').last().boundingBox())!
  expect(last.x + last.width).toBeLessThanOrEqual(column.x + column.width + 0.5)
})

test('a plain form shows its errors in the fields alone, without the bubble of the browser, and goes to the first', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Name"><c2-text-field name="name" value="Mira"></c2-text-field></c2-form-field>
      <c2-form-field label="Email"><c2-text-field name="email" required></c2-text-field></c2-form-field>
      <c2-form-field label="City"><input name="city" required /></c2-form-field><button>Save</button></form>`,
  )
  await page.locator('form').evaluate((form) => {
    const bubbles: string[] = []
    form.addEventListener('invalid', (event) => event.defaultPrevented || bubbles.push((event.target as HTMLInputElement).name), true)
    addEventListener('invalid', (event) => setTimeout(() => event.defaultPrevented && form.toggleAttribute('data-quiet', true)), true)
    Object.assign(window, { bubbles })
  })
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(field(page).nth(1)).toHaveState('user-invalid')
  await expect(field(page).nth(2)).toHaveState('user-invalid')
  await expect(page.getByRole('textbox', { name: 'Email' })).toBeFocused()
  await expect(page.locator('form')).toHaveAttribute('data-quiet', '')
})

test('a control without a field before the others keeps the focus the browser gives it', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><input aria-label="Code" required /><c2-form-field label="Email"><c2-text-field name="email" required></c2-text-field></c2-form-field><button>Save</button></form>`,
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(field(page)).toHaveState('user-invalid')
  await page.evaluate(() => new Promise((done) => setTimeout(done)))
  await expect(page.getByRole('textbox', { name: 'Code' })).toBeFocused()
})

test('an app that moves the focus after a report keeps it where it put it', async ({ page, renderScenario }) => {
  await renderScenario(
    `<p tabindex="-1" id="summary">Two fields need you.</p><form><c2-form-field label="Email"><c2-text-field name="email" required></c2-text-field></c2-form-field><button type="button">Next</button></form>`,
  )
  await page.locator('form button').evaluate((button: HTMLButtonElement) =>
    button.addEventListener('click', () => {
      if (!button.form!.reportValidity()) document.querySelector<HTMLElement>('#summary')!.focus()
    }),
  )
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(field(page)).toHaveState('user-invalid')
  await page.evaluate(() => new Promise((done) => setTimeout(done, 20)))
  await expect(page.locator('#summary')).toBeFocused()
})

test('a field goes before an invalid control without one that comes after it', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-form-field label="Email"><c2-text-field name="email" required></c2-text-field></c2-form-field><input aria-label="Code" required /><button>Save</button></form>`,
  )
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('textbox', { name: 'Email' })).toBeFocused()
})

test('the label follows a control that is disabled and enabled again later', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><fieldset disabled><c2-form-field label="From"><c2-text-field name="from"></c2-text-field></c2-form-field></fieldset>
      <c2-form-field label="Until"><c2-text-field name="until" disabled></c2-text-field></c2-form-field>
      <c2-form-field label="Note"><input name="note" disabled /></c2-form-field></form>`,
  )
  for (const index of [0, 1, 2]) await expect(field(page).nth(index)).toHaveState('disabled')
  await page.locator('form').evaluate((form) => {
    form.querySelector('fieldset')!.disabled = false
    form.querySelector<HTMLInputElement>('[name="until"]')!.disabled = false
    form.querySelector<HTMLInputElement>('[name="note"]')!.disabled = false
  })
  for (const index of [0, 1, 2]) await expect(field(page).nth(index)).not.toHaveState('disabled')
  await page.locator('fieldset').evaluate((fieldset: HTMLFieldSetElement) => (fieldset.disabled = true))
  await expect(field(page).first()).toHaveState('disabled')
})

test('a limit that is a date or a time is written in the language, and named as one', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-form-field label="Arrive" lang="en-GB" validate-on="input"><c2-date-input min="2027-01-12" value="2027-01-02"></c2-date-input></c2-form-field>
      <c2-form-field label="Until" lang="en-GB" validate-on="input"><input type="date" max="2027-01-12" value="2027-02-02" /></c2-form-field>
      <c2-form-field label="Opens" validate-on="input"><c2-time-input min="09:00" value="08:00"></c2-time-input></c2-form-field>`,
  )
  const message = (index: number) =>
    field(page)
      .nth(index)
      .evaluate((element) => {
        const one = element as HTMLElement & { validate(): boolean; errorMessage: string }
        one.validate()
        return one.errorMessage
      })
  await expect.poll(() => message(0)).toBe('Choose 12 January 2027 or later.')
  await expect.poll(() => message(1)).toBe('Choose 12 January 2027 or earlier.')
  await expect.poll(() => message(2)).toBe('Choose 09:00 or later.')
})
