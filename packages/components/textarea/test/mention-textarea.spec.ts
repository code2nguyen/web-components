import { test, expect, accessible } from '../../../../tests/component-fixture'

const people = JSON.stringify([
  { value: '@maya', label: 'Maya Chen', description: 'Design', trigger: '@' },
  { value: '@marc', label: 'Marc Dubois', description: 'Support', trigger: '@' },
  { value: '@olu', label: 'Olu Adeyemi', description: 'Sales', trigger: '@', disabled: true },
  { value: '#bug', trigger: '#' },
])
const field = (attributes = '') => `<c2-mention-textarea aria-label="Comment" triggers="@ #" suggestions='${people}' ${attributes}></c2-mention-textarea>`

test('typing a trigger lists its suggestions, and Enter writes the active one', async ({ page, renderScenario }) => {
  await renderScenario(field())
  const input = page.getByRole('textbox', { name: 'Comment' })
  await input.click()
  await expect(input).toHaveAttribute('aria-autocomplete', 'list')
  await input.pressSequentially('Ask @ma')
  const list = page.getByRole('listbox', { name: 'Suggestions' })
  await expect(list).toBeVisible()
  await expect(page.getByRole('option')).toHaveCount(2)
  await expect(input).toHaveAttribute('aria-controls', 'text-suggestions')
  await expect(input).toHaveAttribute('aria-activedescendant', 'text-suggestions-0')
  await accessible(page)
  await input.press('ArrowDown')
  await expect(input).toHaveAttribute('aria-activedescendant', 'text-suggestions-1')
  await input.press('Enter')
  await expect(input).toHaveValue('Ask @marc ')
  await expect(page.locator('c2-mention-textarea')).toHaveJSProperty('value', 'Ask @marc ')
  await expect(list).toBeHidden()
  await input.pressSequentially('today')
  await expect(input).toHaveValue('Ask @marc today')
})

test('the list opens under the trigger', async ({ page, renderScenario }) => {
  await renderScenario(field('style="width: 400px"'))
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('Ask @')
  const list = page.getByRole('listbox')
  await expect(list).toBeVisible()
  const box = (await input.boundingBox())!
  // Past "Ask ", about 28px wide, and on the first line: not at the field's corner, nor under the whole field.
  await expect.poll(async () => (await list.boundingBox())!.x - box.x).toBeGreaterThan(20)
  await expect.poll(async () => (await list.boundingBox())!.x - box.x).toBeLessThan(70)
  await expect.poll(async () => (await list.boundingBox())!.y - box.y).toBeLessThan(50)
})

test('a click chooses, a disabled row does not, and focus stays in the text', async ({ page, renderScenario }) => {
  await renderScenario(field())
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@')
  await page.getByRole('option', { name: 'Olu Adeyemi' }).click({ force: true })
  await expect(input).toHaveValue('@')
  await expect(input).toBeFocused()
  await page.getByRole('option', { name: 'Marc Dubois' }).click()
  await expect(input).toHaveValue('@marc ')
  await expect(input).toBeFocused()
})

test('Escape closes the list and leaves the word alone until the next trigger', async ({ page, renderScenario }) => {
  await renderScenario(field())
  const input = page.getByRole('textbox')
  const list = page.getByRole('listbox')
  await input.click()
  await input.pressSequentially('@m')
  await expect(list).toBeVisible()
  await input.press('Escape')
  await expect(list).toBeHidden()
  await input.pressSequentially('a')
  await expect(list).toBeHidden()
  await input.pressSequentially(' #')
  await expect(page.getByRole('option', { name: '#bug' })).toBeVisible()
})

test('a choice can be undone', async ({ page, renderScenario }) => {
  await renderScenario(field())
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@may')
  await expect(page.getByRole('listbox')).toBeVisible()
  await input.press('Tab')
  await expect(input).toHaveValue('@maya ')
  await input.press('ControlOrMeta+z')
  await expect(input).not.toHaveValue('@maya ')
  await expect(page.locator('c2-mention-textarea')).toHaveJSProperty('value', await input.inputValue())
})

test('completing before text that is there keeps one space', async ({ page, renderScenario }) => {
  await renderScenario(field('value="Ask @ma today"'))
  const host = page.locator('c2-mention-textarea')
  const input = page.getByRole('textbox')
  await input.focus()
  await input.evaluate((node) => (node as HTMLInputElement).setSelectionRange(7, 7))
  await input.dispatchEvent('click')
  await page.getByRole('option', { name: 'Maya Chen' }).click()
  await expect(host).toHaveJSProperty('value', 'Ask @maya today')
  await expect(page.getByRole('listbox')).toBeHidden()
  await input.press('x')
  await expect(host).toHaveJSProperty('value', 'Ask @maya xtoday')
})

test('suggestion-select can be cancelled to run a command, which removes its text', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-mention-textarea aria-label="Comment" triggers="/" suggestions='[{"value":"/close","label":"Close ticket"}]'></c2-mention-textarea>`,
  )
  const host = page.locator('c2-mention-textarea')
  await host.evaluate((node) => {
    node.addEventListener('suggestion-select', (event) => {
      event.preventDefault()
      node.dataset.ran = (event as CustomEvent).detail.suggestion.value
      ;(node as unknown as { completeTrigger(text: string): boolean }).completeTrigger('')
    })
  })
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('Done /cl')
  await expect(page.getByRole('listbox')).toBeVisible()
  await input.press('Enter')
  await expect(host).toHaveAttribute('data-ran', '/close')
  await expect(input).toHaveValue('Done ')
})

test('without suggestions, trigger events let the app draw its own picker', async ({ page, renderScenario }) => {
  await renderScenario('<c2-mention-textarea aria-label="Comment" triggers="@"></c2-mention-textarea>')
  const host = page.locator('c2-mention-textarea')
  await host.evaluate((node) => {
    const log: unknown[] = []
    node.addEventListener('trigger', (event) => {
      const { active, char, query, rect } = (event as CustomEvent).detail
      log.push([active, char, query, !!rect, (node as unknown as { value: string }).value])
      node.dataset.log = JSON.stringify(log)
    })
  })
  const input = page.getByRole('textbox')
  await input.click()
  await expect(input).not.toHaveAttribute('aria-autocomplete')
  await input.pressSequentially('@m')
  await expect(host).toHaveAttribute('data-log', '[[true,"@","",true,"@"],[true,"@","m",true,"@m"]]')
  expect(await host.evaluate((node) => (node as unknown as { completeTrigger(text: string): boolean }).completeTrigger('@maya'))).toBe(true)
  await expect(input).toHaveValue('@maya ')
  await expect
    .poll(async () =>
      JSON.parse((await host.getAttribute('data-log'))!)
        .at(-1)
        .slice(0, 4),
    )
    .toEqual([false, '@', 'm', false])
  expect(await host.evaluate((node) => (node as unknown as { completeTrigger(text: string): boolean }).completeTrigger('again'))).toBe(false)
  await expect(page.locator('c2-overlay')).toHaveCount(0)
})

test('a source shows loading, drops a superseded answer, and says when it failed', async ({ page, renderScenario }) => {
  await renderScenario('<c2-mention-textarea aria-label="Comment" triggers="@"></c2-mention-textarea>')
  const host = page.locator('c2-mention-textarea')
  await host.evaluate((node) => {
    const pending: Record<string, { resolve(rows: unknown[]): void; reject(error: Error): void; signal: AbortSignal }> = {}
    Object.assign(window, { pending })
    Object.assign(node, {
      suggestionSource: ({ query, signal }: { query: string; signal: AbortSignal }) =>
        new Promise((resolve, reject) => {
          pending[query] = { resolve, reject, signal }
        }),
    })
  })
  type Pending = Record<string, { resolve(rows: unknown[]): void; reject(error: Error): void; signal: AbortSignal }>
  const pendingOf = () => page.evaluate(() => Object.keys((window as unknown as { pending: Pending }).pending))
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@')
  await expect(page.getByText('Loading suggestions…').first()).toBeVisible()
  await input.pressSequentially('ma')
  await expect.poll(pendingOf).toContain('ma')
  await page.evaluate(() => {
    const { pending } = window as unknown as { pending: Pending }
    pending.ma.resolve([{ value: '@maya' }])
    pending[''].resolve([{ value: '@stale' }])
  })
  await expect(page.getByRole('option')).toContainText(['@maya'])
  await input.pressSequentially('x')
  await expect.poll(pendingOf).toContain('max')
  await page.evaluate(() => (window as unknown as { pending: Pending }).pending.max.reject(new Error('offline')))
  await expect(page.locator('c2-mention-textarea').getByText('Suggestions could not be loaded.').first()).toBeVisible()
  await input.press('Escape')
  await expect(input).toHaveValue('@max')
})

test('a renderer draws the rows', async ({ page, renderScenario }) => {
  await renderScenario(field())
  await page.locator('c2-mention-textarea').evaluate((node) =>
    Object.assign(node, {
      renderSuggestion: ({ suggestion, query }: { suggestion: { label: string }; query: string }) => `${suggestion.label} (${query})`,
    }),
  )
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@may')
  await expect(page.getByRole('option')).toContainText(['Maya Chen (may)'])
})

test('a value the app sets ends the trigger, and a read-only field has none', async ({ page, renderScenario }) => {
  await renderScenario(field())
  const host = page.locator('c2-mention-textarea')
  const input = page.getByRole('textbox')
  const list = page.getByRole('listbox')
  await input.click()
  await input.pressSequentially('@m')
  await expect(list).toBeVisible()
  await host.evaluate((node) => Object.assign(node, { value: '' }))
  await expect(list).toBeHidden()
  await input.pressSequentially('@m')
  await expect(list).toBeVisible()
  await page.mouse.click(700, 500)
  await expect(list).toBeHidden()
  await host.evaluate((node) => Object.assign(node, { readOnly: true }))
  await input.click()
  await expect(list).toBeHidden()
})

test('@ starts a suggestion unless `triggers` names other characters, and none do when it is empty', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-mention-textarea aria-label="Comment" suggestions='[{ "value": "@maya" }]'></c2-mention-textarea>`)
  const input = page.getByRole('textbox')
  const list = page.getByRole('listbox')
  await input.pressSequentially('@')
  await expect(list).toBeVisible()
  const host = page.locator('c2-mention-textarea')
  await host.evaluate((element: HTMLElementTagNameMap['c2-mention-textarea']) => (element.triggers = ''))
  await expect(list).toBeHidden()
  await expect(input).not.toHaveAttribute('aria-autocomplete')
  await host.evaluate((element: HTMLElementTagNameMap['c2-mention-textarea']) => (element.triggers = '/'))
  await input.pressSequentially(' @')
  await expect(list).toBeHidden()
  await input.pressSequentially(' /')
  await expect(list).toBeVisible()
})

test('the list follows the line of the trigger, and Escape leaves an enclosing dialog open', async ({ page, renderScenario }) => {
  await renderScenario(`<dialog style="overflow: visible">${field('rows="4" style="width: 300px"')}</dialog>`)
  await page.locator('dialog').evaluate((node) => (node as HTMLDialogElement).showModal())
  const input = page.getByRole('textbox')
  const list = page.getByRole('listbox')
  await input.click()
  await input.pressSequentially('One\nTwo\n@')
  await expect(list).toBeVisible()
  const box = (await input.boundingBox())!
  await expect.poll(async () => (await list.boundingBox())!.y - box.y).toBeGreaterThan(65)
  await input.press('Escape')
  await expect(list).toBeHidden()
  await expect(page.locator('dialog')).toHaveJSProperty('open', true)
  await input.press('Escape')
  await expect(page.locator('dialog')).toHaveJSProperty('open', false)
})

test('the list takes its look from the variables of the field', async ({ page, renderScenario }) => {
  const look = {
    '__suggestions--background': 'rgb(1, 2, 3)',
    '__suggestions--color': 'rgb(250, 251, 252)',
    '__suggestions--border': '3px solid rgb(4, 5, 6)',
    '__suggestions--border-radius': '11px',
    '__suggestions--box-shadow': 'none',
    '__suggestions--width': '333px',
    '__suggestions--max-height': '77px',
    '__suggestion__active--background': 'rgb(7, 8, 9)',
    '__suggestion__active--color': 'rgb(240, 241, 242)',
  }
  const style = Object.entries(look)
    .map(([variable, value]) => `--c2-textarea${variable}: ${value}`)
    .join('; ')
  await renderScenario(field(`style="${style}"`))
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@')
  await expect(page.getByRole('listbox')).toBeVisible()
  // What is painted, wherever in the list a value ends up.
  const painted = () =>
    page.locator('c2-mention-textarea').evaluate((element) => {
      const seen = new Set<string>()
      const walk = (root: ShadowRoot | Element) => {
        for (const node of root.querySelectorAll('*')) {
          const css = getComputedStyle(node)
          for (const value of [css.backgroundColor, css.color, css.borderTop, css.borderTopLeftRadius, css.width, css.maxHeight, css.height]) seen.add(value)
          if (node.shadowRoot) walk(node.shadowRoot)
        }
      }
      walk(element.shadowRoot!)
      return [...seen]
    })
  for (const value of ['rgb(1, 2, 3)', 'rgb(250, 251, 252)', '3px solid rgb(4, 5, 6)', '11px', '333px', '77px', 'rgb(7, 8, 9)', 'rgb(240, 241, 242)'])
    await expect.poll(painted, value).toContain(value)
})

test('Enter does not choose a row of the query before while the source is still answering', async ({ page, renderScenario }) => {
  await renderScenario('<c2-mention-textarea aria-label="Comment" triggers="@"></c2-mention-textarea>')
  await page.locator('c2-mention-textarea').evaluate((node) =>
    Object.assign(node, {
      suggestionSource: ({ query }: { query: string }) =>
        new Promise((resolve) => (query ? Object.assign(window, { answer: resolve }) : resolve([{ value: '@maya', label: 'Maya Chen' }]))),
    }),
  )
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@')
  await expect(page.getByRole('option', { name: 'Maya Chen' })).toBeVisible()
  await input.pressSequentially('olu')
  await input.press('Enter')
  await expect(input).toHaveValue('@olu')
  await page.waitForFunction(() => 'answer' in window)
  await page.evaluate(() => (window as unknown as { answer(rows: unknown[]): void }).answer([{ value: '@olu', label: 'Olu Adeyemi' }]))
  await expect(page.getByRole('option', { name: 'Olu Adeyemi' })).toBeVisible()
  await input.press('Enter')
  await expect(input).toHaveValue('@olu ')
})

test('a list or a source written again on every render keeps the rows and the active one', async ({ page, renderScenario }) => {
  await renderScenario(field())
  const host = page.locator('c2-mention-textarea')
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@ma')
  await expect(page.getByRole('option')).toHaveCount(2)
  await input.press('ArrowDown')
  await expect(input).toHaveAttribute('aria-activedescendant', 'text-suggestions-1')
  await host.evaluate(async (node) => {
    const element = node as HTMLElement & { suggestions: unknown[]; updateComplete: Promise<unknown> }
    element.suggestions = [...element.suggestions]
    for (let update = 0; update < 3; update += 1) await element.updateComplete
  })
  await expect(input).toHaveAttribute('aria-activedescendant', 'text-suggestions-1')

  const asked = () => page.evaluate(() => (window as unknown as { asked: string[] }).asked)
  await host.evaluate((node) => {
    const asked: string[] = []
    const write = () =>
      Object.assign(node, { suggestionSource: ({ query }: { query: string }) => (asked.push(query), [{ value: `@${query}` }, { value: '@other' }]) })
    Object.assign(window, { asked })
    write()
    node.addEventListener('input', write)
  })
  await expect.poll(asked).toEqual(['ma'])
  await input.pressSequentially('ya')
  await expect(page.getByRole('option')).toHaveCount(2)
  // One request for the pause after typing, not one per render.
  await expect(page.getByRole('option', { name: '@maya' })).toBeVisible()
  expect(await asked()).toEqual(['ma', 'maya'])
})

test('a suggestion chosen at the end of a line leaves the caret on that line', async ({ page, renderScenario }) => {
  await renderScenario(field())
  const input = page.getByRole('textbox')
  await input.fill('Hello \nNext line')
  await input.evaluate((node: HTMLTextAreaElement) => node.setSelectionRange(6, 6))
  await input.pressSequentially('@may')
  await input.press('Enter')
  await input.pressSequentially('hi')
  await expect(input).toHaveValue('Hello @maya hi\nNext line')
})

test('a pointer that rests where the list opens lights no second row', async ({ page, renderScenario }) => {
  await renderScenario(field('style="width: 400px"'))
  const input = page.getByRole('textbox')
  const box = (await input.boundingBox())!
  await page.mouse.click(box.x + 60, box.y + 50)
  await input.pressSequentially('@ma')
  await expect(page.getByRole('option')).toHaveCount(2)
  await input.press('ArrowDown')
  const lit = () =>
    page.locator('c2-mention-textarea c2-list-item').evaluateAll(
      (rows) =>
        rows.filter((row) => {
          const surface = row.shadowRoot!.querySelector('.c2-list-item')!
          return getComputedStyle(surface).backgroundColor !== 'rgba(0, 0, 0, 0)'
        }).length,
    )
  await expect.poll(lit).toBe(1)
})

test('the list is named in the language of the page, once the app translates it', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${field()}</div>`)
  await page.evaluate(async () => {
    // Not a literal: the module is served by the test server.
    const url: string = '/packages/core/src/localize.ts'
    const { addTranslations } = await import(url)
    addTranslations({ fr: { 'text-suggestions': { suggestions: 'Propositions' } } })
  })
  await page.getByRole('textbox').pressSequentially('@')
  await expect(page.getByRole('listbox', { name: 'Propositions' })).toBeVisible()
})

test('a field that is moved, or loses its `triggers`, still works', async ({ page, renderScenario }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await renderScenario(`${field()}<section></section>`)
  await page.evaluate(() => document.querySelector('section')!.append(document.querySelector('c2-mention-textarea')!))
  const input = page.getByRole('textbox')
  await input.pressSequentially('@ma')
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.locator('c2-mention-textarea').evaluate((element) => element.removeAttribute('triggers'))
  await input.pressSequentially('y @')
  await expect(page.getByRole('listbox')).toBeHidden()
  expect(errors).toEqual([])
})
