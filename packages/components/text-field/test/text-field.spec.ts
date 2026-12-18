import { test, expect, props, watch, accessible, slotPresenceMatrix } from '../../../../tests/component-fixture'

test('supporting-text presence reconciles initially and after later mutations', async ({ page, renderScenario }) => {
  const region = page.locator('c2-text-field').locator('.supporting-text')
  await slotPresenceMatrix(page, renderScenario, {
    markup: '<c2-text-field><span slot="supporting-text" data-slot-presence-probe>Help</span></c2-text-field>',
    host: 'c2-text-field',
    slot: 'supporting-text',
    assertPresent: async (present) => expect(region).toHaveCount(present ? 1 : 0),
  })
})

test('help and the error text describe the input', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field aria-label="Email" help="We never share it"></c2-text-field>')
  const host = page.locator('c2-text-field')
  const input = page.getByRole('textbox', { name: 'Email' })
  await expect(input).toHaveAccessibleDescription('We never share it')
  await props(host, { error: true, errorText: 'Enter an email address.' })
  await expect(input).toHaveAccessibleDescription('Enter an email address.')
  await props(host, { error: false, help: '' })
  await expect(input).not.toHaveAttribute('aria-describedby', /supporting-text/)
})

test('editing emits input/change, exposes a name, and reset restores the default', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field aria-label="Message" value="Original" help="Describe the issue"></c2-text-field><button>Commit</button>')
  const host = page.locator('c2-text-field')
  const input = page.getByRole('textbox', { name: 'Message' })
  await watch(host, 'change')
  await input.fill('Edited')
  await page.getByRole('button', { name: 'Commit' }).click()
  await expect(host).toHaveJSProperty('value', 'Edited')
  await expect(host).toHaveAttribute('data-events', '[null]')
  await host.evaluate((el) => (el as HTMLElement & { reset(): void }).reset())
  await expect(input).toHaveValue('Original')
  await accessible(page)
})
test('readonly and disabled enforce native restrictions', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field aria-label="Message" value="Keep" readonly></c2-text-field>')
  const host = page.locator('c2-text-field')
  const input = page.getByRole('textbox')
  await expect(input).not.toBeEditable()
  await input.press('x')
  await expect(input).toHaveValue('Keep')
  await props(host, { readOnly: false, disabled: true })
  await expect(input).toBeDisabled()
  await props(host, { disabled: false, value: 'New' })
  await expect(input).toHaveValue('New')
})
test('maximum length limits real typing and error feedback is visible', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field aria-label="Message" maxlength="5" error error-text="Please revise"></c2-text-field>')
  const input = page.getByRole('textbox')
  await input.pressSequentially('1234567')
  await expect(input).toHaveValue('12345')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Please revise', { exact: true })).toBeVisible()
  await expect(page.getByText('5 / 5', { exact: true })).toBeVisible()
})

test('clear emits the value change and returns focus to the input', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field aria-label="Search" value="query" clearable></c2-text-field>')
  const host = page.locator('c2-text-field')
  await watch(host, 'clear')
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(page.getByRole('textbox')).toHaveValue('')
  await expect(page.getByRole('textbox')).toBeFocused()
  await expect(host).toHaveAttribute('data-events', '[null]')
})

test('an adornment in the icon slots keeps its natural width', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-text-field id="field" style="width: 240px" value="1200">
      <span slot="prefix-icon">US$</span>
      <svg slot="suffix-icon" viewBox="0 0 24 24"><path d="M4 4h16v16H4z"></path></svg>
    </c2-text-field>
  `)
  const adornment = await page.locator('#field span').evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return { width: Math.round(rect.width), clipped: element.scrollWidth > Math.ceil(rect.width) }
  })
  // `US$` is wider than an icon; squaring it to `--c2-text-field__icon--size` would cut it off.
  expect(adornment.width).toBeGreaterThan(16)
  expect(adornment.clipped).toBe(false)
  await expect(page.locator('#field svg')).toHaveCSS('width', '16px')
})

test('text field and clear variant slots remain directly styleable', async ({ page, renderScenario }) => {
  const slots = ['clear-icon', 'help-icon', 'prefix-icon', 'suffix-icon', 'supporting-text']
  const children = slots.map((slot) => `<span class="slot-probe" slot="${slot}">${slot}</span>`).join('')
  await renderScenario(`<c2-text-field>${children}</c2-text-field><c2-text-field-clear>${children}</c2-text-field-clear>`)
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)')))
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(Array(10).fill('rgb(1, 2, 3)'))
})

test('participates in FormData, native validation, reset and disabled fieldsets', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset><c2-text-field name="message" value="Original" required></c2-text-field></fieldset></form>')
  const host = page.locator('c2-text-field')
  await expect(host).toHaveJSProperty('willValidate', true)
  await host.evaluate((el) => ((el as HTMLElement & { value: string }).value = 'Edited'))
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('message'))).toBe('Edited')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('value', 'Original')
  await page.locator('fieldset').evaluate((fieldset) => ((fieldset as HTMLFieldSetElement).disabled = true))
  await expect(page.getByRole('textbox')).toBeDisabled()
})

test('state changes never write a class on the host; they show inside and as custom states', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field aria-label="Message" class="author"></c2-text-field><button>Elsewhere</button>')
  const host = page.locator('c2-text-field')
  const box = host.locator('.c2-text-field')
  const input = page.getByRole('textbox', { name: 'Message' })
  const states = () => host.evaluate((el) => ['focus-within', 'error', 'read-only', 'disabled'].filter((name) => el.matches(`:state(${name})`)))
  const hostClass = () => host.evaluate((el) => el.getAttribute('class'))

  await expect(box).toHaveCSS('border-top-color', 'rgb(188, 188, 198)')
  await input.focus()
  await input.pressSequentially('Hello')
  await expect(box).toHaveCSS('border-top-color', 'rgb(71, 110, 249)')
  expect(await states()).toEqual(['focus-within'])
  expect(await hostClass()).toBe('author')

  await props(host, { error: true })
  await page.getByRole('button', { name: 'Elsewhere' }).focus()
  await expect(box).toHaveCSS('border-top-color', 'rgb(220, 38, 38)')
  await expect.poll(states).toEqual(['error'])
  expect(await hostClass()).toBe('author')

  await props(host, { error: false, readOnly: true })
  await expect(box).toHaveCSS('border-top-color', 'rgb(228, 228, 231)')
  await expect.poll(states).toEqual(['read-only'])

  await props(host, { readOnly: false, disabled: true })
  await expect(box).toHaveCSS('opacity', '0.38')
  await expect.poll(states).toEqual(['disabled'])
  expect(await hostClass()).toBe('author')

  await props(host, { disabled: false })
  await expect.poll(states).toEqual([])
  expect(await hostClass()).toBe('author')
})

test('a bare host stays without a class attribute through every state', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field aria-label="Message"></c2-text-field>')
  const host = page.locator('c2-text-field')
  await page.getByRole('textbox').focus()
  await page.getByRole('textbox').pressSequentially('x')
  await props(host, { error: true, readOnly: true, disabled: true })
  await expect(host).not.toHaveAttribute('class')
})

test('the clear button is named in the nearest lang and follows a lang change', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-text-field aria-label="Recherche" value="requête" clearable></c2-text-field></div>')
  await expect(page.getByRole('button', { name: 'Effacer', exact: true })).toBeAttached()
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toBeAttached()
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'de'))
  await expect(page.getByRole('button', { name: 'Clear', exact: true })).toBeAttached()
})

test('an own disabled removed inside a disabled fieldset stays disabled until the fieldset is enabled', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset disabled><c2-text-field name="message" aria-label="Message" disabled></c2-text-field></fieldset></form>')
  const host = page.locator('c2-text-field')
  await host.evaluate((element) => element.removeAttribute('disabled'))
  await expect(page.getByRole('textbox')).toBeDisabled()
  await page.locator('fieldset').evaluate((fieldset) => ((fieldset as HTMLFieldSetElement).disabled = false))
  await expect(page.getByRole('textbox')).toBeEnabled()
})

test('c2-text-field-clear offers one clear button for an initial value, and it clears with the field events', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field-clear aria-label="Search" value="query" clearable></c2-text-field-clear>')
  const host = page.locator('c2-text-field-clear')
  await host.evaluate((element) => {
    const seen: string[] = []
    for (const name of ['clear', 'input', 'change'])
      element.addEventListener(name, () => {
        seen.push(name)
        element.setAttribute('data-seen', seen.join(' '))
      })
  })
  // There without typing first, and once only even with `clearable` set too.
  const clear = page.getByRole('button', { name: 'Clear', exact: true })
  await expect(clear).toHaveCount(1)
  // Its own size variable still sizes it.
  expect(Math.round((await clear.boundingBox())?.width ?? 0)).toBe(24)
  await clear.click()
  await expect(page.getByRole('textbox')).toHaveValue('')
  await expect(page.getByRole('textbox')).toBeFocused()
  await expect(host).toHaveAttribute('data-seen', 'clear input change')
  await expect(clear).toHaveCount(0)
})

test('the clear button is hidden through its part, with its gap', async ({ page, renderScenario }) => {
  await renderScenario(
    '<style>.no-clear::part(clear-button) { display: none }</style>' +
      '<c2-text-field aria-label="Search" value="query" clearable></c2-text-field><c2-text-field-clear aria-label="Filter" value="query"></c2-text-field-clear>',
  )
  for (const tag of ['c2-text-field', 'c2-text-field-clear']) {
    const host = page.locator(tag)
    const clear = host.getByRole('button', { name: 'Clear', exact: true })
    const input = host.getByRole('textbox')
    await expect(clear).toBeVisible()
    const hostWidth = (await host.boundingBox())!.width
    const inputWidth = (await input.boundingBox())!.width
    const buttonWidth = (await clear.boundingBox())!.width

    await host.evaluate((element) => element.classList.add('no-clear'))
    await expect(clear).toBeHidden()
    // The field shrinks by the button and the gap that came with it; the input keeps its width.
    expect(hostWidth - (await host.boundingBox())!.width).toBeGreaterThan(buttonWidth)
    expect((await input.boundingBox())!.width).toBeCloseTo(inputWidth, 1)
  }
})

test('c2-text-field-clear hides its clear button while the field is read-only or disabled', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field-clear aria-label="Code" value="A1" readonly></c2-text-field-clear>')
  const host = page.locator('c2-text-field-clear')
  const clear = page.getByRole('button', { name: 'Clear', exact: true })
  await expect(page.getByRole('textbox')).toHaveValue('A1')
  await expect(clear).toHaveCount(0)
  await host.evaluate((element) => element.removeAttribute('readonly'))
  await expect(clear).toHaveCount(1)
  await host.evaluate((element) => element.setAttribute('disabled', ''))
  await expect(clear).toHaveCount(0)
})

test("c2-text-field-clear sizes its clear button from c2-text-field's variable when its own is unset", async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-text-field-clear id="inherited" aria-label="A" value="x" style="--c2-text-field__clear-icon--size: 16px"></c2-text-field-clear>
    <c2-text-field-clear id="own" aria-label="B" value="x" style="--c2-text-field__clear-icon--size: 16px; --c2-text-field-clear__clear-icon--size: 20px"></c2-text-field-clear>
  `)
  const width = async (id: string) => Math.round((await page.locator(`#${id}`).getByRole('button', { name: 'Clear', exact: true }).boundingBox())?.width ?? 0)
  expect(await width('inherited')).toBe(16)
  expect(await width('own')).toBe(20)
})

test('Enter submits the form by the native rules for implicit submission', async ({ page, renderScenario }) => {
  await renderScenario(`
    <form id="with-button"><c2-text-field name="a" aria-label="With button"></c2-text-field><c2-text-field name="b" aria-label="Second"></c2-text-field><button>Send</button></form>
    <form id="single"><c2-text-field name="c" aria-label="Single"></c2-text-field></form>
    <form id="two"><c2-text-field name="d" aria-label="One of two"></c2-text-field><input name="e" aria-label="Native" /></form>
    <form id="disabled-button"><c2-text-field name="f" aria-label="Disabled default"></c2-text-field><button disabled>Send</button></form>
    <form id="cancelled"><c2-text-field name="g" aria-label="Cancelled"></c2-text-field></form>`)
  await page.evaluate(() => {
    const log: string[] = []
    Object.assign(window, { submits: log })
    for (const form of document.querySelectorAll('form'))
      form.addEventListener('submit', (event) => {
        event.preventDefault()
        log.push(`${form.id}:${(event as SubmitEvent).submitter?.textContent ?? ''}`)
      })
    document.querySelector('#cancelled')!.addEventListener('keydown', (event) => event.preventDefault())
  })
  const submits = () => page.evaluate(() => (window as unknown as { submits: string[] }).submits)
  // The default button is clicked, and is the submitter.
  await page.getByRole('textbox', { name: 'With button' }).press('Enter')
  await expect.poll(submits).toEqual(['with-button:Send'])
  // No button: a form with a single text field submits; with two (native or not) it does not.
  await page.getByRole('textbox', { name: 'Single' }).press('Enter')
  await expect.poll(submits).toEqual(['with-button:Send', 'single:'])
  await page.getByRole('textbox', { name: 'One of two' }).press('Enter')
  // A disabled default button, and an Enter the page cancels, submit nothing.
  await page.getByRole('textbox', { name: 'Disabled default' }).press('Enter')
  await page.getByRole('textbox', { name: 'Cancelled' }).press('Enter')
  await page.getByRole('textbox', { name: 'Single' }).press('Enter')
  await expect.poll(submits).toEqual(['with-button:Send', 'single:', 'single:'])
})

test('Enter clicks a c2-button default button: it submits its name and value, and nothing while it is running', async ({ page, renderScenario }) => {
  await renderScenario(`
    <form id="login"><c2-text-field name="user" aria-label="User"></c2-text-field><c2-text-field name="pass" aria-label="Password"></c2-text-field><c2-button type="submit" name="action" value="login">Log in</c2-button></form>`)
  await page.evaluate(() => {
    const log: string[] = []
    Object.assign(window, { submits: log })
    const form = document.querySelector('form')!
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      log.push(String(new FormData(form).get('action')))
    })
  })
  const submits = () => page.evaluate(() => (window as unknown as { submits: string[] }).submits)
  await page.getByRole('textbox', { name: 'Password' }).press('Enter')
  await expect.poll(submits).toEqual(['login'])
  // The request is in flight: another Enter sends nothing.
  await page.evaluate(() => document.querySelector('c2-button')!.toggleAttribute('running', true))
  await page.getByRole('textbox', { name: 'Password' }).press('Enter')
  // Finish the request in the same turn as the second Enter, before its deferred click.
  await page.getByRole('textbox', { name: 'User' }).evaluate((input) => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }))
    document.querySelector('c2-button')!.toggleAttribute('running', false)
  })
  await page.getByRole('textbox', { name: 'User' }).press('Enter')
  await expect.poll(submits).toEqual(['login', 'login'])
})

test('a server error arriving while read-only applies once editing resumes', async ({ page, renderScenario }) => {
  await renderScenario('<c2-text-field readonly value="sam@example.com"></c2-text-field>')
  const field = page.locator('c2-text-field')
  await field.evaluate((node) => (node as HTMLElementTagNameMap['c2-text-field']).setCustomValidity('Use another address.'))
  await props(field, { readOnly: false })
  await expect(field).toHaveJSProperty('validationMessage', 'Use another address.')
  await field.evaluate((node) => (node as HTMLElementTagNameMap['c2-text-field']).setCustomValidity(''))
  await expect(field).toHaveJSProperty('validationMessage', '')
})
