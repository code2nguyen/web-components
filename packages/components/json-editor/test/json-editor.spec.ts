import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { test, expect, accessible, props } from '../../../../tests/component-fixture'

const gallery = readFileSync(new URL('../../../../apps/ui/src/content/gallery/json-editor.mdx', import.meta.url), 'utf8')
function example(name: string) {
  return gallery
    .split('label=' + name + '\n')[1]
    .split('```')[0]
    .trim()
}
const editor = (page: Page) => page.locator('c2-json-editor')
const mode = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function source(page: Page, text: string) {
  const content = page.locator('.cm-content, c2-code-editor textarea')
  await content.click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(text)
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
