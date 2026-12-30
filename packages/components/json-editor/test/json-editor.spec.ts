import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { test, expect, accessible, props } from '../../../../tests/component-fixture'

/** The documents of the suite: a small form, a list without a schema, and four messages with a layout of their own. */
const documents: Record<string, string> = JSON.parse(readFileSync(new URL('./documents.json', import.meta.url), 'utf8'))
const example = (name: string) => documents[name]
const editor = (page: Page) => page.locator('c2-json-editor')
const mode = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function source(page: Page, text: string) {
  const content = page.locator('.cm-content, c2-code-editor textarea')
  await content.click()
  await page.keyboard.press('Control+a')
  // Inserting nothing is an error in Firefox and leaves the selection in WebKit.
  if (text) await page.keyboard.insertText(text)
  else await page.keyboard.press('Delete')
  await expect(editor(page)).toHaveJSProperty('text', text)
}

for (const name of ['Trade', 'LF', 'Table', 'Chart']) {
  test(name + ' preserves the message through form and source edits', async ({ page, renderScenario }) => {
    await renderScenario(example(name))
    const host = editor(page)
    const expected = JSON.parse((await host.getAttribute('value'))!)
    const numbers = name === 'Table' || name === 'Chart'
    const field = numbers ? host.getByRole('spinbutton').first() : host.getByRole('textbox', { name: 'Title' })
    await field.fill(numbers ? '42' : 'New ticket')
    if (numbers) expected.value[0][name === 'Table' ? 1 : 0] = 42
    else expected.title = 'New ticket'
    await expect(host).toHaveJSProperty('value', expected)
    await mode(page, 'Code').click()
    await expect(host.locator('c2-code-editor')).toHaveJSProperty('value', JSON.stringify(expected, null, 2))
    if (numbers) expected.value[0][name === 'Table' ? 1 : 0] = 55
    else expected.title = 'Updated ticket'
    expected.extra = { desk: 'London' }
    await source(page, JSON.stringify(expected))
    await mode(page, 'Form').click()
    await expect(field).toHaveValue(numbers ? '55' : 'Updated ticket')
    await expect(host).toHaveJSProperty('value', expected)
    await expect(host).toHaveJSProperty('errors', [])
    await mode(page, 'Code').click()
    await expect(host.locator('c2-code-editor')).toHaveJSProperty('value', JSON.stringify(expected))
  })
}

test('invalid drafts survive, block submission and recover without losing valid data', async ({ page, renderScenario }) => {
  await renderScenario('<form>' + example('Default').replace('<c2-json-editor', '<c2-json-editor name="payload"') + '</form>')
  const host = editor(page)
  const valid = () => page.locator('form').evaluate((form) => (form as HTMLFormElement).checkValidity())
  await mode(page, 'Code').click()
  await source(page, '{"desk":')
  await expect(host).toHaveJSProperty('value', { desk: 'Treasury', size: 25 })
  await expect(mode(page, 'Form')).toBeDisabled()
  await expect(mode(page, 'Format')).toBeDisabled()
  await expect(page.getByRole('status')).toContainText('JSON')
  expect(await valid()).toBe(false)
  await source(page, '{"size":5}')
  await expect(page.getByRole('status')).toContainText('/desk')
  expect(await valid()).toBe(false)
  await mode(page, 'Form').click()
  await page.getByRole('textbox', { name: 'Desk' }).fill('FX')
  expect(await valid()).toBe(true)
  expect(await page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('payload'))).toBe('{"size":5,"desk":"FX"}')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('value', { desk: 'Treasury', size: 25 })
  await accessible(page)
})

test('schema-free code supports arrays, strings, null, formatting and external replacement', async ({ page, renderScenario }) => {
  await renderScenario(example('Code only'))
  await expect(mode(page, 'Form')).toHaveCount(0)
  await source(page, '[1,true,null]')
  await mode(page, 'Format').click()
  await expect(editor(page)).toHaveJSProperty('text', JSON.stringify([1, true, null], null, 2))
  await source(page, '"true"')
  await expect(editor(page)).toHaveJSProperty('value', 'true')
  await source(page, 'null')
  await expect(editor(page)).toHaveJSProperty('value', null)
  await source(page, '{bad')
  await props(editor(page), { value: 'hello' })
  await expect(editor(page)).toHaveJSProperty('text', '"hello"')
  await expect(editor(page)).toHaveJSProperty('errors', [])
  await accessible(page)
})

test('readonly, disabled and schema defaults do not change the document on mode switches', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-json-editor readonly schema='{"type":"object","properties":{"name":{"type":"string","default":"Guest"}}}' value='{}'></c2-json-editor>`,
  )
  const host = editor(page)
  await expect(host.getByRole('textbox')).toHaveValue('')
  await expect(host.getByRole('textbox')).not.toBeEditable()
  await mode(page, 'Code').click()
  await expect(host).toHaveJSProperty('text', '{}')
  await expect(host.getByRole('textbox')).not.toBeEditable()
  await expect(mode(page, 'Format')).toHaveCount(0)
  await props(host, { disabled: true })
  await expect(mode(page, 'Form')).toBeDisabled()
})

test('mode changes are silent data operations and malformed initial source can be repaired', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-json-editor schema='{"type":"object","properties":{"name":{"type":"string"}}}' value='{"name":'></c2-json-editor>`)
  const host = editor(page)
  await expect(host).toHaveJSProperty('text', '{"name":')
  await expect(mode(page, 'Form')).toBeDisabled()
  await host.evaluate((el) => {
    for (const type of ['input', 'change', 'mode-change']) {
      el.addEventListener(type, () => el.setAttribute('data-' + type, String(Number(el.getAttribute('data-' + type)) + 1)))
    }
  })
  await source(page, '{"name":"Desk"}')
  await mode(page, 'Form').click()
  await expect(host).toHaveAttribute('data-input', '1')
  await expect(host).toHaveAttribute('data-change', '1')
  await expect(host).toHaveAttribute('data-mode-change', '1')
  await expect(host.getByRole('textbox', { name: 'Name' })).toHaveValue('Desk')
  await host.getByRole('textbox', { name: 'Name' }).fill('FX')
  await mode(page, 'Code').click()
  await expect(host).toHaveAttribute('data-input', '2')
  await expect(host).toHaveAttribute('data-change', '2')
  await expect(host).toHaveAttribute('data-mode-change', '2')
})

test('binding raw source preserves whitespace, incomplete drafts and the reset baseline', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-json-editor hide-line-numbers label="JSON message" placeholder="Paste JSON"></c2-json-editor></form>')
  const host = editor(page)
  const initial = '  {"size":  25}\n'
  await host.evaluate((node, text) => {
    ;(node as HTMLElement & { text: string }).text = text
  }, initial)
  const code = host.locator('c2-code-editor')
  await expect(code).toHaveJSProperty('value', initial)
  await expect(code).toHaveJSProperty('lineNumbers', false)
  await expect(code).toHaveJSProperty('placeholder', 'Paste JSON')
  await source(page, '{"size":')
  await host.evaluate((node) => {
    const field = node as HTMLElement & { text: string }
    field.text = '{"size":'
  })
  await expect(code).toHaveJSProperty('value', '{"size":')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(code).toHaveJSProperty('value', initial)
  await host.evaluate((node) => {
    ;(node as HTMLElement & { text: string }).text = ''
  })
  await expect(code).toHaveJSProperty('value', '')
  await expect(host.getByRole('status')).toBeHidden()
})

test('input listeners see current form validity and submitted data for each draft', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-json-editor name="payload" value="1"></c2-json-editor></form>')
  const host = editor(page)
  await host.evaluate((node) => {
    const form = node.closest('form')!
    node.addEventListener('input', () => {
      node.setAttribute('data-submission', JSON.stringify([form.checkValidity(), new FormData(form).get('payload')]))
    })
  })
  await source(page, '2')
  await expect(host).toHaveAttribute('data-submission', JSON.stringify([true, '2']))
  await source(page, '{bad')
  await expect(host).toHaveAttribute('data-submission', JSON.stringify([false, null]))
  await source(page, 'null')
  await expect(host).toHaveAttribute('data-submission', JSON.stringify([true, 'null']))
})

type Editor = HTMLElement & { value: unknown; text: string }

test('echoing value back on input keeps the draft, the caret, change and the reset value', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-json-editor value='{"a":"x"}'></c2-json-editor></form>`)
  const host = editor(page)
  await host.evaluate((node) => {
    const el = node as Editor
    // A copy, as a Vue proxy or an immutable store hands back.
    el.addEventListener('input', () => (el.value = structuredClone(el.value)))
    el.addEventListener('change', () => el.setAttribute('data-change', JSON.stringify(el.value)))
  })
  await source(page, '{"a":"y"}')
  await page.keyboard.press('ArrowLeft')
  // Incomplete until the string is closed: each character must survive its echo.
  await page.keyboard.insertText(',"b":')
  await expect(host).toHaveJSProperty('text', '{"a":"y","b":}')
  await page.keyboard.insertText('1')
  await expect(host).toHaveJSProperty('text', '{"a":"y","b":1}')
  await page.locator('.cm-content, c2-code-editor textarea').blur()
  await expect(host).toHaveAttribute('data-change', '{"a":"y","b":1}')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('value', { a: 'x' })
  // A new document still replaces the draft, and becomes the one a reset restores.
  await props(host, { value: { a: 'z' } })
  await expect(host).toHaveJSProperty('text', JSON.stringify({ a: 'z' }, null, 2))
  // So does an empty one over a broken draft, as the Angular accessor writes on reset.
  await host.evaluate((node) => ((node as Editor).text = '{"a":'))
  await props(host, { value: {} })
  await expect(host).toHaveJSProperty('text', '{}')
  // Also when it is the very document the draft was broken from: that is a reload, not an echo.
  await source(page, '{"a":')
  await expect(host).toHaveJSProperty('text', '{"a":')
  await props(host, { value: {} })
  await expect(host).toHaveJSProperty('text', '{}')
  await expect(host).toHaveJSProperty('validationMessage', '')
  // Assigning the saved document makes it the one a reset restores, without touching the draft.
  await source(page, '{"a":"saved"}')
  await props(host, { value: { a: 'saved' } })
  await expect(host).toHaveJSProperty('text', '{"a":"saved"}')
  await source(page, '{"a":"later"}')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('value', { a: 'saved' })
  // Not an echo when the application changed the current object in place.
  await host.evaluate((node) => {
    ;((node as Editor).value as { a: string }).a = 'mutated'
    ;(node as Editor).value = { a: 'saved' }
  })
  await expect(host).toHaveJSProperty('value', { a: 'saved' })
  // The source, when its value would round a number.
  await source(page, '{"id":12345678901234567890}')
  await host.evaluate((node) => setTimeout(() => Object.assign(node, { value: (node as Editor).value })))
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)))
  await source(page, '{}')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('text', '{"id":12345678901234567890}')
})

test('a rounded number is a notice, not an error, and never hides one', async ({ page, renderScenario }) => {
  const schema = { type: 'object', required: ['name'], properties: { id: { type: 'integer' }, name: { type: 'string' } } }
  await renderScenario(`<c2-json-editor schema='${JSON.stringify(schema)}' value='{"id":12345678901234567890}'></c2-json-editor>`)
  const error = editor(page).locator('[part="error"]')
  const notice = editor(page).getByText('too precise')
  await expect(error).toContainText('/name')
  await expect(notice).toBeHidden()
  await source(page, '{"id":12345678901234567890,"name":"A"}')
  await expect(notice).toBeVisible()
  await expect(error).toBeHidden()
  await expect(editor(page).locator('c2-code-editor')).toHaveJSProperty('error', false)
})

test('echoing value back in Form mode still commits the edit', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-json-editor schema='{"type":"object","properties":{"name":{"type":"string"}}}' value='{"name":"A"}'></c2-json-editor>`)
  const host = editor(page)
  await host.evaluate((node) => {
    const el = node as Editor
    el.addEventListener('input', () => (el.value = structuredClone(el.value)))
    el.addEventListener('change', () => el.setAttribute('data-change', JSON.stringify(el.value)))
  })
  await host.getByRole('textbox', { name: 'Name' }).fill('B')
  await host.getByRole('textbox', { name: 'Name' }).blur()
  await expect(host).toHaveAttribute('data-change', '{"name":"B"}')
})

test('submission preserves integer IDs whose shortest decimal spelling changes', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-json-editor name="p"></c2-json-editor></form>')
  for (const id of ['72057594037927936', '36028797018963968']) {
    const text = `{"id":${id}}`
    await source(page, text)
    expect(await page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('p'))).toBe(text)
  }
})

test('null replaces an overflowing number even after a binding echo', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-json-editor name="p"></c2-json-editor></form>')
  const host = editor(page)
  await source(page, '{"id":1e400}')
  await host.evaluate((node) => ((node as Editor).value = structuredClone((node as Editor).value)))
  await expect(host).toHaveJSProperty('text', '{"id":1e400}')
  await host.evaluate((node) => ((node as Editor).value = { id: null }))
  await expect(host).toHaveJSProperty('value', { id: null })
  expect(await page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('p'))).toBe('{"id":null}')
})

test('numbers a double cannot hold are submitted, formatted and kept out of Form as written', async ({ page, renderScenario }) => {
  await renderScenario(
    `<form><c2-json-editor name="p" schema='{"type":"object","properties":{"id":{"type":"integer"}}}' value='{"id":12345678901234567890}'></c2-json-editor></form>`,
  )
  const host = editor(page)
  const submitted = () => page.locator('form').evaluate((form) => String(new FormData(form as HTMLFormElement).get('p')))
  await expect(host).toHaveJSProperty('text', '{\n  "id": 12345678901234567890\n}')
  expect(await submitted()).toContain('12345678901234567890')
  await expect(mode(page, 'Form')).toBeDisabled()
  await expect(page.getByRole('status')).toContainText('too precise')
  await source(page, '{"id":9007199254740993}')
  await mode(page, 'Format').click()
  await expect(host).toHaveJSProperty('text', '{\n  "id": 9007199254740993\n}')
  await source(page, '{"id":42}')
  await expect(mode(page, 'Form')).toBeEnabled()
  expect(await submitted()).toBe('{"id":42}')
  await accessible(page)
})

test('a required field that a rule hides does not block the form in either mode', async ({ page, renderScenario }) => {
  const schema = { type: 'object', required: ['vat'], properties: { company: { type: 'boolean' }, vat: { type: 'string' } } }
  const rule = { effect: 'SHOW', condition: { scope: '#/properties/company', schema: { const: true } } }
  const layout = {
    type: 'VerticalLayout',
    elements: [
      { type: 'Control', scope: '#/properties/company' },
      { type: 'Control', scope: '#/properties/vat', rule },
    ],
  }
  await renderScenario(
    `<form><c2-json-editor name="p" schema='${JSON.stringify(schema)}' ui-schema='${JSON.stringify(layout)}' value='{"company":false}'></c2-json-editor></form>`,
  )
  const valid = () => page.locator('form').evaluate((form) => (form as HTMLFormElement).checkValidity())
  await expect(editor(page)).toHaveJSProperty('errors', [])
  expect(await valid()).toBe(true)
  await mode(page, 'Code').click()
  expect(await valid()).toBe(true)
  await source(page, '{"company":true}')
  expect(await valid()).toBe(false)
  await expect(page.getByRole('status')).toContainText('/vat')
})

test('Code and Form agree on which fields the rules hide', async ({ page, renderScenario }) => {
  const text = { type: 'string' }
  const on = (field: string) => ({ scope: `#/properties/${field}`, schema: { const: true } })
  const rule = (type: string) => ({ effect: 'SHOW', condition: { type, conditions: [on('a'), on('b')] } })
  const schema = {
    type: 'object',
    required: ['and', 'or', 'nested', 'rest', 'twice', 'place', 'home'],
    properties: {
      a: { type: 'boolean' },
      b: { type: 'boolean' },
      and: text,
      or: text,
      nested: text,
      rest: text,
      twice: text,
      size: { type: 'array', prefixItems: [text, text], minItems: 2, maxItems: 2 },
      home: { type: 'object', required: ['city'], properties: { city: text } },
      place: { type: 'object', required: ['city', 'zip'], properties: { city: text, zip: text } },
      rows: { type: 'array', items: { type: 'object', required: ['why'], properties: { other: { type: 'boolean' }, why: text } } },
    },
  }
  const control = (field: string, extra = {}) => ({ type: 'Control', scope: `#/properties/${field}`, ...extra })
  const why = { effect: 'HIDE', condition: { scope: '#/properties/other', schema: { const: false } } }
  const layout = {
    type: 'VerticalLayout',
    elements: [
      control('a'),
      control('b'),
      control('and', { rule: rule('AND') }),
      control('or', { rule: rule('OR') }),
      { type: 'Group', rule: { effect: 'HIDE', condition: on('b') }, elements: [{ type: 'VerticalLayout', elements: [control('nested')] }] },
      control('rows', { options: { detail: { type: 'VerticalLayout', elements: [control('other'), control('why', { rule: why })] } } }),
      control('twice', { rule: { effect: 'SHOW', condition: on('a') } }),
      control('twice', { rule: { effect: 'HIDE', condition: on('a') } }),
      control('place', { rule: { effect: 'HIDE', condition: { scope: '#', schema: {} } } }),
      control('place/properties/city'),
      control('home'),
      control('size', {
        options: {
          detail: {
            type: 'VerticalLayout',
            elements: [
              { type: 'Control', scope: '#/prefixItems/0' },
              { type: 'Control', scope: '#/prefixItems/1', rule: { effect: 'HIDE', condition: { scope: '#', schema: {} } } },
            ],
          },
        },
      }),
      control('home/properties/city', { rule: { effect: 'HIDE', condition: { scope: '#', schema: {} } } }),
      { type: 'Control', scope: '*', rule: { effect: 'SHOW', condition: on('a') } },
    ],
  }
  await renderScenario(`<c2-json-editor schema='${JSON.stringify(schema)}' ui-schema='${JSON.stringify(layout)}'></c2-json-editor>`)
  const paths = (value: unknown) =>
    editor(page).evaluate(async (node, value) => {
      const el = node as Editor & { errors: { path: string }[]; updateComplete: Promise<unknown> }
      el.value = value
      await el.updateComplete
      const form = el.shadowRoot!.querySelector('c2-json-form')! as HTMLElement & { errors: { path: string }[]; updateComplete: Promise<unknown> }
      await form.updateComplete
      const list = (errors: { path: string }[]) => errors.map((error) => error.path).sort()
      return { editor: list(el.errors), form: list(form.errors) }
    }, value)
  const rows = [{ other: false }, { other: true }]
  for (const [value, expected] of [
    [
      { a: true, b: false, rows, place: {}, home: {}, size: [1, 2] },
      ['/home/city', '/nested', '/or', '/place/city', '/rest', '/rows/1/why', '/size/0', '/twice'],
    ],
    [{ a: true, b: true, rows: [] }, ['/and', '/home', '/or', '/rest', '/twice']],
    [{ a: false, b: false }, ['/home', '/nested', '/twice']],
  ] as const) {
    const result = await paths(value)
    expect(result.editor).toEqual(expected)
    expect(result.editor).toEqual(result.form)
  }
})

test('submitting an emptied editor says what is wrong and focuses the source', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-json-editor name="p" value='{"a":1}'></c2-json-editor><button>Send</button></form>`)
  await source(page, '')
  await expect(page.locator('c2-json-editor [part=error]')).toBeHidden()
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('status')).toContainText('JSON')
  await expect(page.locator('.cm-content, c2-code-editor textarea')).toBeFocused()
  await source(page, '{}')
  await expect(page.locator('c2-json-editor [part=error]')).toBeHidden()
})

test('a broken document stays invalid when the syntax message has an empty translation', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="es"><c2-json-editor mode="code" value=\'{"a":1}\'></c2-json-editor></div>')
  await source(page, '{"a":')
  await expect.poll(() => editor(page).evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)
})
