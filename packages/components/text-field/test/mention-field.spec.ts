import { test, expect, accessible } from '../../../../tests/component-fixture'

const people = JSON.stringify([
  { value: '@maya', label: 'Maya Chen', description: 'Design', trigger: '@' },
  { value: '@marc', label: 'Marc Dubois', description: 'Support', trigger: '@' },
  { value: '@olu', label: 'Olu Adeyemi', description: 'Sales', trigger: '@', disabled: true },
  { value: '#bug', trigger: '#' },
])
const field = (attributes = '') => `<c2-mention-field aria-label="Comment" triggers="@ #" suggestions='${people}' ${attributes}></c2-mention-field>`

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
  await expect(page.locator('c2-mention-field')).toHaveJSProperty('value', 'Ask @marc ')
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
  await expect(page.locator('c2-mention-field')).toHaveJSProperty('value', await input.inputValue())
})

test('completing before text that is there keeps one space', async ({ page, renderScenario }) => {
  await renderScenario(field('value="Ask @ma today"'))
  const host = page.locator('c2-mention-field')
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
  await renderScenario(`<c2-mention-field aria-label="Comment" triggers="/" suggestions='[{"value":"/close","label":"Close ticket"}]'></c2-mention-field>`)
  const host = page.locator('c2-mention-field')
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
  await renderScenario('<c2-mention-field aria-label="Comment" triggers="@"></c2-mention-field>')
  const host = page.locator('c2-mention-field')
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
  await renderScenario('<c2-mention-field aria-label="Comment" triggers="@"></c2-mention-field>')
  const host = page.locator('c2-mention-field')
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
  await expect(page.locator('c2-mention-field').getByText('Suggestions could not be loaded.').first()).toBeVisible()
  await input.press('Escape')
  await expect(input).toHaveValue('@max')
})

test('a renderer draws the rows', async ({ page, renderScenario }) => {
  await renderScenario(field())
  await page.locator('c2-mention-field').evaluate((node) =>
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
  const host = page.locator('c2-mention-field')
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
  await renderScenario(`<c2-mention-field aria-label="Comment" suggestions='[{ "value": "@maya" }]'></c2-mention-field>`)
  const input = page.getByRole('textbox')
  const list = page.getByRole('listbox')
  await input.pressSequentially('@')
  await expect(list).toBeVisible()
  const host = page.locator('c2-mention-field')
  await host.evaluate((element: HTMLElement & { triggers: string }) => (element.triggers = ''))
  await expect(list).toBeHidden()
  await expect(input).not.toHaveAttribute('aria-autocomplete')
  await host.evaluate((element: HTMLElement & { triggers: string }) => (element.triggers = '/'))
  await input.pressSequentially(' @')
  await expect(list).toBeHidden()
  await input.pressSequentially(' /')
  await expect(list).toBeVisible()
})

test('Enter submits the form only once the list is closed', async ({ page, renderScenario }) => {
  await renderScenario(`<form>${field('name="comment"')}<button>Send</button></form>`)
  await page.locator('form').evaluate((form) =>
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      ;(form as HTMLElement).dataset.sent = String(new FormData(form as HTMLFormElement).get('comment'))
    }),
  )
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@may')
  await expect(page.getByRole('listbox')).toBeVisible()
  await input.press('Enter')
  await expect(input).toHaveValue('@maya ')
  await expect(page.locator('form')).not.toHaveAttribute('data-sent')
  await input.press('Enter')
  await expect(page.locator('form')).toHaveAttribute('data-sent', '@maya ')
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
    .map(([variable, value]) => `--c2-text-field${variable}: ${value}`)
    .join('; ')
  await renderScenario(field(`style="${style}"`))
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@')
  await expect(page.getByRole('listbox')).toBeVisible()
  // What is painted, wherever in the list a value ends up.
  const painted = () =>
    page.locator('c2-mention-field').evaluate((element) => {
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
  await renderScenario('<c2-mention-field aria-label="Comment" triggers="@"></c2-mention-field>')
  await page.locator('c2-mention-field').evaluate((node) =>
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
  const host = page.locator('c2-mention-field')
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

test('a field with triggers is as high as one without, and stays where it is', async ({ page, renderScenario }) => {
  await renderScenario(field())
  const input = page.getByRole('textbox')
  await input.click()
  await input.pressSequentially('@')
  await expect(page.getByRole('listbox')).toBeVisible()
  const offsets = await page.locator('c2-mention-field').evaluate((host) => {
    const box = host.getBoundingClientRect()
    const row = host.shadowRoot!.querySelector('.c2-text-field-row')!.getBoundingClientRect()
    return [row.top - box.top, box.bottom - row.bottom]
  })
  expect(offsets).toEqual([0, 0])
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
  await page.evaluate(() => document.querySelector('section')!.append(document.querySelector('c2-mention-field')!))
  const input = page.getByRole('textbox')
  await input.pressSequentially('@ma')
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.locator('c2-mention-field').evaluate((element) => element.removeAttribute('triggers'))
  await input.pressSequentially('y @')
  await expect(page.getByRole('listbox')).toBeHidden()
  expect(errors).toEqual([])
})

test('the list opens under the border of the field, and stays at the caret near the edge of the screen', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="position: fixed; top: 20px; right: 0">${field('style="width: 200px"')}</div>`)
  const input = page.getByRole('textbox')
  await input.pressSequentially('A word, then @')
  const list = page.locator('c2-mention-field [part=suggestions], c2-mention-field .suggestions').first()
  await expect(list).toBeVisible()
  const box = (await page.locator('c2-mention-field').boundingBox())!
  const width = page.viewportSize()!.width
  await expect.poll(async () => (await list.boundingBox())!.y).toBeGreaterThanOrEqual(box.y + box.height + 2)
  // Moved back only as far as the screen asks.
  const { x, width: listWidth } = (await list.boundingBox())!
  expect(x + listWidth).toBeGreaterThan(width - 24)
  expect(x + listWidth).toBeLessThanOrEqual(width)
})

test('every row takes the color of the list', async ({ page, renderScenario }) => {
  await renderScenario(field('style="--c2-text-field__suggestions--color: rgb(250, 250, 250); --c2-text-field__suggestions--background: rgb(30, 27, 75)"'))
  await page.getByRole('textbox').pressSequentially('@ma')
  const second = page.getByRole('option').nth(1)
  await expect(second).toHaveCSS('color', 'rgb(250, 250, 250)')
  await second.hover()
  await expect(page.getByRole('option').first()).toHaveCSS('color', 'rgb(250, 250, 250)')
})
