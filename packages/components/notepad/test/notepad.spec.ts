import { test, expect, props, watch, accessible, selectBack } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

const surface = (page: Page) => page.getByRole('textbox', { name: 'Notes' })
const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Formatting' })

/**
 * Pastes `data` into the writing surface. The clipboard data is defined on the event rather than passed to the
 * constructor: Firefox empties a `clipboardData` given to an untrusted `ClipboardEvent`.
 */
async function paste(page: Page, data: Record<string, string>) {
  await surface(page).evaluate((element, entries) => {
    const transfer = new DataTransfer()
    for (const [type, value] of Object.entries(entries)) transfer.setData(type, value)
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: transfer })
    element.dispatchEvent(event)
  }, data)
}

/** Waits for a chip group's first update and the measurement after it, so its "+N" chip is where it will stay. */
async function settled(group: import('@playwright/test').Locator) {
  await group.evaluate(async (element) => {
    await (element as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
}

test('a whole-editor DOM selection is valid when a key arrives before selectionchange', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('TextSelection endpoint not pointing into a node with inline content')) warnings.push(message.text())
  })
  await renderScenario('<c2-notepad label="Notes" value="First line&#10;Second line"></c2-notepad>')
  const editor = surface(page)
  await editor.click()
  await editor.evaluate((element) => {
    const root = element.getRootNode() as ShadowRoot & { getSelection?: () => Selection | null }
    const selection = root.getSelection?.() ?? document.getSelection()!
    // A native whole-editor selection can end directly on the document's DOM element.
    selection.setBaseAndExtent(element, 0, element, element.childNodes.length)
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft', bubbles: true, cancelable: true }))
  })
  await page.keyboard.type('Replacement')
  await expect(page.locator('c2-notepad')).toHaveJSProperty('value', 'Replacement')
  expect(warnings).toEqual([])
})

test('typing writes Markdown into value and fires input, then change on blur', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad><button>After</button>')
  const host = page.locator('c2-notepad')
  await watch(host, 'input')
  await expect(surface(page)).toHaveAttribute('autocorrect', 'off')
  await expect(surface(page)).toHaveAttribute('spellcheck', 'false')
  await surface(page).click()
  await page.keyboard.type('Call the bank')
  await page.keyboard.press('Enter')
  await page.keyboard.type('about **late fees** and ~~nothing~~ ==now==')
  await expect(host).toHaveJSProperty('value', 'Call the bank\nabout **late fees** and ~~nothing~~ ==now==')
  await expect(host).toHaveJSProperty('text', 'Call the bank\nabout late fees and nothing now')
  await expect(surface(page).locator('strong')).toHaveText('late fees')
  await expect(surface(page).locator('mark[data-color="1"]')).toHaveText('now')
  const inputs = JSON.parse((await host.getAttribute('data-events')) ?? '[]') as unknown[]
  expect(inputs.length).toBeGreaterThan(10)

  await watch(host, 'change')
  await page.getByRole('button', { name: 'After' }).click()
  await expect(host).toHaveAttribute('data-events', '[null]')
})

test('a web address written on the page is a link that opens in a new tab', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  // Records what would open, and keeps the test from opening tabs.
  await page.evaluate(() => {
    const opened: string[] = []
    Object.assign(window, { opened, open: (url: string, target: string, features: string) => void opened.push(`${url} ${target} ${features}`) })
  })
  const opened = () => page.evaluate(() => (window as unknown as { opened: string[] }).opened)

  await surface(page).click()
  await page.keyboard.type('Read https://example.com/guide?page=2 (or www.example.org), then **http://localhost:5173/a**. Not awww.nope.com')
  const links = surface(page).locator('a.link')
  await expect(links).toHaveText(['https://example.com/guide?page=2', 'www.example.org', 'http://localhost:5173/a'])
  await expect(links.nth(1)).toHaveAttribute('href', 'https://www.example.org/')
  await expect(links.nth(0)).toHaveAttribute('rel', 'noopener noreferrer')
  // The address stays plain text in the value.
  await expect(host).toHaveJSProperty(
    'value',
    'Read https://example.com/guide?page=2 (or www.example.org), then **http://localhost:5173/a**. Not awww.nope.com',
  )

  await watch(host, 'link-open')
  await links.nth(0).click()
  await expect(host).toHaveAttribute('data-events', '[{"href":"https://example.com/guide?page=2"}]')
  expect(await opened()).toEqual(['https://example.com/guide?page=2 _blank noopener,noreferrer'])

  // Alt+Enter opens the link the caret is in.
  await page.keyboard.press('Alt+Enter')
  expect(await opened()).toHaveLength(2)

  // A read-only page still opens its links, once.
  await host.evaluate((element: HTMLElement & { readOnly: boolean }) => (element.readOnly = true))
  await links.nth(2).click()
  expect(await opened()).toEqual([
    'https://example.com/guide?page=2 _blank noopener,noreferrer',
    'https://example.com/guide?page=2 _blank noopener,noreferrer',
    'http://localhost:5173/a _blank noopener,noreferrer',
  ])

  // A click that selects text (the second of a double click) and a click with Shift are not left to the browser,
  // which would open a tab of its own past `link-open`.
  await links.nth(2).dblclick()
  await links.nth(2).click({ modifiers: ['Shift'] })
  expect(page.context().pages()).toHaveLength(1)
  const before = (await opened()).length

  // A cancelled `link-open` opens nothing.
  await host.evaluate((element) => element.addEventListener('link-open', (event) => event.preventDefault()))
  await links.nth(1).click()
  await links.nth(1).click({ button: 'middle' })
  expect(await opened()).toHaveLength(before)
  expect(page.context().pages()).toHaveLength(1)
})

test('an address ends where the writing goes on, and a disabled page has nothing to open', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-notepad label="Notes" value="https://example.com/reset?token=YWJjZA== and (https://example.com/a_(b)).\n见https://example.com/页。然后继续写"></c2-notepad>',
  )
  const host = page.locator('c2-notepad')
  const links = page.locator('c2-notepad a.link')
  await expect(links).toHaveText(['https://example.com/reset?token=YWJjZA==', 'https://example.com/a_(b)', 'https://example.com/页'])
  await expect(links.nth(0)).toHaveAttribute('draggable', 'false')

  await host.evaluate((element: HTMLElement & { disabled: boolean }) => (element.disabled = true))
  await expect(links).toHaveCount(3)
  await expect(page.locator('c2-notepad a.link[href]')).toHaveCount(0)
  await host.evaluate((element: HTMLElement & { disabled: boolean }) => (element.disabled = false))
  await expect(page.locator('c2-notepad a.link[href]')).toHaveCount(3)
})

test('selecting text opens the tape toolbar, which formats the selection', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await page.keyboard.type('pick up the dry cleaning')
  await expect(host).toHaveJSProperty('value', 'pick up the dry cleaning')
  await expect(toolbar(page)).toBeHidden()
  await selectBack(page, 'cleaning')
  await expect(toolbar(page)).toBeVisible()

  await toolbar(page).getByRole('button', { name: 'Bold' }).click()
  await expect(host).toHaveJSProperty('value', 'pick up the dry **cleaning**')
  await expect(toolbar(page).getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true')

  // The inks share one button: hovering it shows the colours.
  await expect(toolbar(page).getByRole('button', { name: 'Red ink' })).toBeHidden()
  await toolbar(page)
    .getByRole('button', { name: /^Ink colour/ })
    .hover()
  await toolbar(page).getByRole('button', { name: 'Red ink' }).click()
  await expect(host).toHaveJSProperty('value', 'pick up the dry <span data-ink="3">**cleaning**</span>')
  await expect(toolbar(page).getByRole('button', { name: 'Ink colour: Red ink' })).toBeVisible()
  // Picking a colour closes the flyout even though the pointer is still over it.
  await expect(toolbar(page).getByRole('button', { name: 'Green ink' })).toBeHidden()

  await toolbar(page)
    .getByRole('button', { name: /^Highlighter/ })
    .hover()
  await toolbar(page).getByRole('button', { name: 'Pink highlighter' }).click()
  await expect(host).toHaveJSProperty('value', 'pick up the dry <span data-ink="3"><mark data-color="3">**cleaning**</mark></span>')
  await toolbar(page)
    .getByRole('button', { name: /^Ink colour/ })
    .hover()
  await toolbar(page).getByRole('button', { name: 'Default ink', exact: true }).click()
  await expect(host).toHaveJSProperty('value', 'pick up the dry <mark data-color="3">**cleaning**</mark>')

  // There is no clear-formatting button; the shortcut remains.
  await expect(toolbar(page).getByRole('button', { name: 'Clear formatting' })).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+Backslash')
  await expect(host).toHaveJSProperty('value', 'pick up the dry cleaning')
  // The page kept focus and the selection: the toolbar is still there for the next format.
  await expect(surface(page)).toBeFocused()
  await expect(toolbar(page)).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(toolbar(page)).toBeHidden()
  await page.keyboard.press('ArrowRight')
  await expect(toolbar(page)).toBeHidden()
})

test('keyboard shortcuts and the toolbar are reachable without a pointer', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).focus()
  await page.keyboard.type('one two')
  await expect(host).toHaveJSProperty('value', 'one two')
  await selectBack(page, 'two')
  await page.keyboard.press('ControlOrMeta+i')
  await expect(host).toHaveJSProperty('value', 'one *two*')
  await page.keyboard.press('ControlOrMeta+u')
  await expect(host).toHaveJSProperty('value', 'one *<u>two</u>*')

  await page.keyboard.press('Alt+F10')
  const bold = toolbar(page).getByRole('button', { name: 'Bold' })
  await expect(bold).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(toolbar(page).getByRole('button', { name: 'Italic' })).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Enter')
  await expect(host).toHaveJSProperty('value', 'one ***<u>two</u>***')
  await expect(bold).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(surface(page)).toBeFocused()
})

test('a colour flyout opens by tap and by keyboard', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await page.keyboard.type('ink me')
  await expect(host).toHaveJSProperty('value', 'ink me')
  await selectBack(page, 'me')
  const inks = toolbar(page).getByRole('button', { name: /^Ink colour/ })
  await expect(inks).toHaveAttribute('aria-expanded', 'false')

  // Touch screens have no hover: a tap on the button opens the flyout.
  await inks.dispatchEvent('click')
  await expect(inks).toHaveAttribute('aria-expanded', 'true')
  await expect(toolbar(page).getByRole('button', { name: 'Green ink' })).toBeVisible()
  await inks.dispatchEvent('click')
  await expect(inks).toHaveAttribute('aria-expanded', 'false')

  await page.keyboard.press('Alt+F10')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(inks).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(toolbar(page).getByRole('button', { name: 'Default ink', exact: true })).toBeFocused()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(toolbar(page).getByRole('button', { name: 'Red ink' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(host).toHaveJSProperty('value', 'ink <span data-ink="3">me</span>')
  await expect(toolbar(page).getByRole('button', { name: 'Ink colour: Red ink' })).toBeFocused()
  await expect(inks).toHaveAttribute('aria-expanded', 'false')

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(inks).toBeFocused()
  await expect(inks).toHaveAttribute('aria-expanded', 'false')
})

test('checklist lines: typed, continued with Enter, ticked by pointer and keyboard', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await page.keyboard.type('[ ] milk')
  await page.keyboard.press('Enter')
  await page.keyboard.type('eggs')
  await expect(host).toHaveJSProperty('value', '- [ ] milk\n- [ ] eggs')

  await watch(host, 'check-change')
  await surface(page).getByRole('checkbox').first().click()
  await expect(host).toHaveJSProperty('value', '- [x] milk\n- [ ] eggs')
  await expect(host).toHaveAttribute('data-events', JSON.stringify([{ line: 0, checked: true, text: 'milk' }]))
  await expect(surface(page).getByRole('checkbox').first()).toHaveAttribute('aria-checked', 'true')

  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(host).toHaveJSProperty('value', '- [x] milk\n- [x] eggs')

  // An empty item ends the list; Backspace at the start of an item turns it back into a line.
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('done')
  await expect(host).toHaveJSProperty('value', '- [x] milk\n- [x] eggs\ndone')
})

test('a key pressed before selectionchange arrives acts at the real caret', async ({ page, renderScenario }) => {
  // The browser reports a moved caret (a click, Ctrl+End) through an asynchronous selectionchange, and a fast key
  // can arrive first. Moving the caret and pressing Enter in one task reproduces that race deterministically.
  await renderScenario('<c2-notepad label="Notes" value="October goals&#10;- [ ] run"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).evaluate((element) => {
    const root = element.getRootNode() as ShadowRoot & { getSelection?: () => Selection | null }
    const selection = root.getSelection?.() ?? document.getSelection()!
    const last = element.querySelector('.task-text')!.firstChild!
    selection.collapse(last, last.textContent!.length)
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))
  })
  await page.keyboard.type('stretch')
  await expect(host).toHaveJSProperty('value', 'October goals\n- [ ] run\n- [ ] stretch')
})

test('a value set from outside renders, and writing it back keeps the caret and the ink', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="- [x] **eggs**&#10;==call== mum"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await expect(surface(page).getByRole('checkbox')).toHaveAttribute('aria-checked', 'true')
  await expect(surface(page).locator('strong')).toHaveText('eggs')
  await props(host, { value: 'Fresh <span data-ink="green">start</span>' })
  // A default colour's name, written before inks were stored by position, reads as its position.
  await expect(surface(page).locator('[data-ink="4"]')).toHaveText('start')

  // A framework binding writes the emitted value straight back (v-model); that must not reset the page.
  await host.evaluate((element: HTMLElement & { value: string }) =>
    element.addEventListener('input', () => {
      const value = element.value
      element.value = value
    }),
  )
  await surface(page).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' now')
  // The pen keeps its ink: text typed right after inked text continues in that ink.
  await expect(host).toHaveJSProperty('value', 'Fresh <span data-ink="4">start now</span>')
})

test('a custom ink and highlighter list stores positions, and a new list recolours the page in place', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-notepad label="Notes" value="<span data-ink=&quot;2&quot;>due</span> <mark data-color=&quot;1&quot;>today</mark>"
      inks='[{"name":"Plum","value":"rgb(110, 40, 120)"},"rgb(0, 110, 110)"]'
      highlights='[{"name":"Mint","value":"rgb(180, 240, 200)"}]'></c2-notepad>`,
  )
  const host = page.locator('c2-notepad')
  const ink = surface(page).locator('[data-ink="2"]')
  const mark = surface(page).locator('mark[data-color="1"]')
  await expect(ink).toHaveCSS('color', 'rgb(0, 110, 110)')
  await expect(mark).toHaveCSS('background-image', /rgb\(180, 240, 200\)/)

  // Switching theme is a new list of the same length: the document is untouched, only the colours change.
  await props(host, {
    inks: [{ name: 'Plum', value: 'rgb(230, 180, 240)' }, 'rgb(120, 230, 230)'],
    highlights: [{ name: 'Mint', value: 'rgb(20, 90, 50)' }],
  })
  await expect(ink).toHaveCSS('color', 'rgb(120, 230, 230)')
  await expect(mark).toHaveCSS('background-image', /rgb\(20, 90, 50\)/)
  await expect(host).toHaveJSProperty('value', '<span data-ink="2">due</span> <mark data-color="1">today</mark>')

  // The toolbar offers the list's colours under their labels and applies them by position.
  await surface(page).click()
  await page.keyboard.press('End')
  await selectBack(page, 'today')
  await toolbar(page)
    .getByRole('button', { name: /^Ink colour/ })
    .hover()
  // A colour given without a name is called by its position.
  await expect(toolbar(page).getByRole('button', { name: 'Ink 2', exact: true })).toBeVisible()
  await toolbar(page).getByRole('button', { name: 'Plum' }).click()
  await expect(host).toHaveJSProperty('value', '<span data-ink="2">due</span> <span data-ink="1">==today==</span>')
  await expect(toolbar(page).getByRole('button', { name: 'Ink colour: Plum' })).toBeVisible()
  expect(await host.evaluate((element) => (element as HTMLElement & { formatSelection(mark: string, color: number): boolean }).formatSelection('ink', 3))).toBe(
    false,
  )
})

test('participates in forms: FormData, required, maxlength and reset', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-notepad label="Notes" name="notes" value="Original" maxlength="12"></c2-notepad></form>')
  const host = page.locator('c2-notepad')
  const form = page.locator('form')
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).get('notes'))).toBe('Original')
  await surface(page).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' text that is far too long')
  await expect(host).toHaveJSProperty('text', 'Original tex')
  await form.evaluate((element) => (element as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('value', 'Original')

  await props(host, { value: '', required: true })
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)
  await surface(page).click()
  await page.keyboard.type('x')
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
})

test('read-only and disabled pages cannot be written on', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="Keep" readonly></c2-notepad>')
  const host = page.locator('c2-notepad')
  await expect(surface(page)).toHaveAttribute('contenteditable', 'false')
  await expect(surface(page)).toHaveAttribute('aria-readonly', 'true')
  await surface(page).focus()
  await page.keyboard.type('x')
  await expect(host).toHaveJSProperty('value', 'Keep')
  await props(host, { readOnly: false, disabled: true })
  await expect(surface(page)).toHaveAttribute('aria-disabled', 'true')
  await expect(surface(page)).toHaveAttribute('contenteditable', 'false')
})

test('marks limits the toolbar, the shortcuts and pasted formatting', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" marks="bold"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await page.keyboard.type('plain')
  await expect(host).toHaveJSProperty('value', 'plain')
  await selectBack(page, 'plain')
  await expect(toolbar(page).getByRole('button', { name: 'Bold' })).toBeVisible()
  await expect(toolbar(page).getByRole('button', { name: 'Italic' })).toBeHidden()
  await expect(toolbar(page).getByRole('button', { name: /^Ink colour/ })).toBeHidden()
  await expect(toolbar(page).getByRole('button', { name: /^Highlighter/ })).toBeHidden()
  await page.keyboard.press('ControlOrMeta+i')
  await expect(host).toHaveJSProperty('value', 'plain')

  // ArrowRight collapses the selection to its end on every platform (End scrolls the page on macOS).
  await page.keyboard.press('ArrowRight')
  // The collapsed caret reaches the editor through an asynchronous selectionchange; the toolbar closing shows it has.
  await expect(toolbar(page)).toBeHidden()
  await paste(page, { 'text/html': '<p><em>it</em> <strong>bold</strong></p>', 'text/plain': 'it bold' })
  await expect(host).toHaveJSProperty('value', 'plainit **bold**')
})

test('pasted plain text is read as notepad Markdown', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await paste(page, { 'text/plain': '- [ ] buy **milk**\n- [x] call' })
  await expect(host).toHaveJSProperty('value', '- [ ] buy **milk**\n- [x] call')
  await expect(surface(page).getByRole('checkbox')).toHaveCount(2)
})

test('a tearable pad tears its page off, unless page-tear is cancelled', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" tearable value="To call: plumber"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await watch(host, 'page-tear')
  await page.getByRole('button', { name: 'Tear off' }).click()
  await expect(host).toHaveAttribute('data-events', JSON.stringify([{ value: 'To call: plumber', page: 1 }]))
  await expect(host).toHaveJSProperty('value', '')
  await expect(host).toHaveJSProperty('page', 2)

  await surface(page).click()
  await page.keyboard.type('keep me')
  await host.evaluate((element) => element.addEventListener('page-tear', (event) => event.preventDefault()))
  await page.getByRole('button', { name: 'Tear off' }).click()
  await expect(host).toHaveJSProperty('value', 'keep me')
  await expect(host).toHaveJSProperty('page', 2)
})

test('the paper picker changes the ruling and the paper colour', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" paper-picker value="Hello"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const button = page.getByRole('button', { name: 'Paper' })
  const sheet = host.locator('.sheet')
  const plain = await sheet.evaluate((element) => getComputedStyle(element).backgroundColor)
  await watch(host, 'paper-change')

  // From the keyboard the card opens with the focus on the current choice.
  await button.focus()
  await page.keyboard.press('Enter')
  const menu = page.getByRole('dialog', { name: 'Paper' })
  await expect(menu).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(menu.getByRole('radio', { name: 'Notebook', exact: true })).toBeFocused()
  await expect(menu.getByRole('radio', { name: 'Lined', exact: true })).toHaveAttribute('aria-checked', 'true')

  await menu.getByRole('radio', { name: 'Grid', exact: true }).click()
  await expect(host).toHaveAttribute('paper', 'grid')
  await page.keyboard.press('ArrowRight')
  await expect(host).toHaveAttribute('paper', 'dot')
  await expect(menu.getByRole('radio', { name: 'Dot grid', exact: true })).toBeFocused()

  await menu.getByRole('radio', { name: 'Yellow', exact: true }).click()
  await expect(host).toHaveAttribute('paper-color', 'yellow')
  // The colours are two rows of six. ArrowDown moves a whole row.
  await page.keyboard.press('ArrowDown')
  await expect(host).toHaveAttribute('paper-color', 'red')
  await expect(menu.getByRole('radio', { name: 'Red', exact: true })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(host).toHaveAttribute('paper-color', 'yellow')
  await expect.poll(() => sheet.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(plain)
  await expect(host).toHaveAttribute(
    'data-events',
    JSON.stringify([
      { pad: 'notebook', paper: 'grid', paperColor: 'default' },
      { pad: 'notebook', paper: 'dot', paperColor: 'default' },
      { pad: 'notebook', paper: 'dot', paperColor: 'yellow' },
      { pad: 'notebook', paper: 'dot', paperColor: 'red' },
      { pad: 'notebook', paper: 'dot', paperColor: 'yellow' },
    ]),
  )

  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(button).toBeFocused()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await accessible(page)
})

test('the paper picker opens on hover like a hover card, with an arrow at the button', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" paper-picker></c2-notepad><p>Elsewhere</p>')
  const button = page.getByRole('button', { name: 'Paper' })
  const menu = page.getByRole('dialog', { name: 'Paper' })
  await button.hover()
  await expect(menu).toBeVisible()
  // Hover does not take the focus away from wherever the writer was.
  await expect(menu.getByRole('radio', { name: 'Notebook', exact: true })).not.toBeFocused()
  // The arrow sits under the middle of the button.
  const arrow = await menu.evaluate((element) => parseFloat(getComputedStyle(element).getPropertyValue('--_arrow-x')) + element.getBoundingClientRect().left)
  const box = (await button.boundingBox())!
  expect(Math.abs(arrow - (box.x + box.width / 2))).toBeLessThan(2)

  // Moving onto the card keeps it open; leaving both closes it.
  await menu.getByRole('radio', { name: 'Pink', exact: true }).hover()
  await expect(menu).toBeVisible()
  await page.getByText('Elsewhere').hover()
  await expect(menu).toBeHidden()

  // A click pins it open, so leaving with the pointer does not close it.
  await button.click()
  await page.getByText('Elsewhere').hover()
  await page.waitForTimeout(400)
  await expect(menu).toBeVisible()
  await button.click()
  await expect(menu).toBeHidden()
})

test('the paper picker switches the pad, a preset of the paper variables', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" paper-picker value="Hello"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const sheet = host.locator('.sheet')
  await watch(host, 'paper-change')
  await page.getByRole('button', { name: 'Paper' }).click()
  const menu = page.getByRole('dialog', { name: 'Paper' })
  await expect(menu.getByRole('radio', { name: 'Notebook', exact: true })).toHaveAttribute('aria-checked', 'true')
  await expect(menu.getByRole('radio', { name: 'White', exact: true })).toHaveAttribute('aria-checked', 'true')

  await menu.getByRole('radio', { name: 'Legal pad', exact: true }).click()
  await expect(host).toHaveAttribute('pad', 'legal')
  await expect(sheet).toHaveCSS('background-color', 'rgb(251, 241, 166)')
  await expect(host.locator('.glue')).toBeVisible()
  await expect(host.locator('.spiral')).toBeHidden()
  // The default colour is named after the pad's own colour.
  await expect(menu.getByRole('radio', { name: 'Canary', exact: true })).toHaveAttribute('aria-checked', 'true')

  // Pads sit in rows of three: ArrowDown from Notebook lands on Index card.
  await menu.getByRole('radio', { name: 'Notebook', exact: true }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(host).toHaveAttribute('pad', 'index-card')

  // A paper colour still applies over the pad.
  await menu.getByRole('radio', { name: 'Pink', exact: true }).click()
  await expect(sheet).toHaveCSS('background-color', 'rgb(251, 230, 234)')
  await expect(host).toHaveAttribute(
    'data-events',
    JSON.stringify([
      { pad: 'legal', paper: 'lined', paperColor: 'default' },
      { pad: 'index-card', paper: 'lined', paperColor: 'default' },
      { pad: 'index-card', paper: 'lined', paperColor: 'pink' },
    ]),
  )
  await accessible(page)
})

test('switching pad presets updates default ruling and keeps a custom ruling', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" pad="memo" paper="blank" paper-picker value="Hello"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await watch(host, 'paper-change')
  await page.getByRole('button', { name: 'Paper' }).click()
  const radio = (name: string) => page.getByRole('dialog', { name: 'Paper' }).getByRole('radio', { name, exact: true })
  await radio('Index card').click()
  await expect(host).toHaveAttribute('paper', 'lined')
  await expect(radio('Lined')).toHaveAttribute('aria-checked', 'true')
  await radio('Memo').click()
  await expect(host).toHaveAttribute('paper', 'blank')
  await radio('Grid').click()
  await radio('Legal pad').click()
  await expect(host).toHaveAttribute('paper', 'grid')
  await expect(radio('Grid')).toHaveAttribute('aria-checked', 'true')
  expect(JSON.parse((await host.getAttribute('data-events'))!).map(({ pad, paper }: { pad: string; paper: string }) => ({ pad, paper }))).toEqual([
    { pad: 'index-card', paper: 'lined' },
    { pad: 'memo', paper: 'blank' },
    { pad: 'memo', paper: 'grid' },
    { pad: 'legal', paper: 'grid' },
  ])
  await expect(host).toHaveJSProperty('value', 'Hello')
})

test('a sticky note leans by a random angle, picked again each time it becomes one, unless the rotation is set', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-notepad label="A" pad="sticky"></c2-notepad><c2-notepad label="B" pad="sticky" style="--c2-notepad__sheet--rotate: 0deg"></c2-notepad><c2-notepad label="C"></c2-notepad>',
  )
  const rotate = (index: number) =>
    page
      .locator('c2-notepad .sheet')
      .nth(index)
      .evaluate((element) => getComputedStyle(element).rotate)
  await expect.poll(async () => Math.abs(parseFloat(await rotate(0)))).toBeGreaterThanOrEqual(1)
  expect(Math.abs(parseFloat(await rotate(0)))).toBeLessThanOrEqual(4)
  expect(await rotate(1)).toMatch(/^(none|0deg)$/)
  expect(await rotate(2)).toMatch(/^(none|0deg)$/)
  // The angle lives inside the shadow root: the host carries no attribute or style it was not given.
  await expect(page.locator('c2-notepad').first()).not.toHaveAttribute('style')

  // Switching to another pad and back picks a new angle (twenty switches never all land on the same one).
  const first = page.locator('c2-notepad').first()
  const angles = new Set<string>()
  for (let i = 0; i < 20; i++) {
    await props(first, { pad: 'notebook' })
    await expect.poll(() => rotate(0)).toMatch(/^(none|0deg)$/)
    await props(first, { pad: 'sticky' })
    await expect.poll(() => rotate(0)).not.toMatch(/^(none|0deg)$/)
    const angle = parseFloat(await rotate(0))
    expect(Math.abs(angle)).toBeGreaterThanOrEqual(1)
    expect(Math.abs(angle)).toBeLessThanOrEqual(4)
    angles.add(String(angle))
  }
  expect(angles.size).toBeGreaterThan(1)
})

test('a variable set on the element wins over the pad preset', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-notepad label="Notes" pad="sticky" style="--c2-notepad__pad-sticky--background: #ccffcc; --c2-notepad__writing--font-size: 14px"></c2-notepad>',
  )
  const sheet = page.locator('c2-notepad .sheet')
  await expect(sheet).toHaveCSS('background-color', 'rgb(204, 255, 204)')
  await expect(page.locator('c2-notepad .writing')).toHaveCSS('font-size', '14px')
  await expect(page.locator('c2-notepad .spiral')).toBeHidden()
})

test('only a pad with a spiral keeps room for it above the sheet', async ({ page, renderScenario }) => {
  await renderScenario(
    ['notebook', 'legal', 'sticky', 'index-card']
      .map((pad) => `<c2-notepad label="${pad}" pad="${pad}" tearable style="--c2-notepad__sheet--rotate: 0deg"></c2-notepad>`)
      .join('') + '<c2-notepad label="bare" tearable style="--c2-notepad__spiral--display: none; --c2-notepad__pad--padding-top: 0px"></c2-notepad>',
  )
  const offsets = await page.locator('c2-notepad').evaluateAll((hosts) =>
    hosts.map((host) => {
      const top = host.getBoundingClientRect().top
      const sheet = host.shadowRoot!.querySelector('.sheet')!.getBoundingClientRect().top
      const stack = host.shadowRoot!.querySelector('.stack')!.getBoundingClientRect().top
      return [host.getAttribute('label'), Math.round(sheet - top), Math.round(stack - top)]
    }),
  )
  // The legal pad's glued top, 18px less its 3px overlap, sits above its sheet.
  expect(offsets).toEqual([
    ['notebook', 12, 12],
    ['legal', 15, 0],
    ['sticky', 0, 0],
    ['index-card', 0, 0],
    ['bare', 0, 0],
  ])
})

test('the sheets under a tearable pad stay inside the element, so a scrolling container does not scroll', async ({ page, renderScenario }) => {
  await renderScenario(
    [320, 800].map((width) => `<div class="box" style="width:${width}px;overflow:auto"><c2-notepad label="w${width}" tearable></c2-notepad></div>`).join(''),
  )
  await expect(page.locator('c2-notepad .stack').first()).toBeVisible()
  const overflow = await page
    .locator('.box')
    .evaluateAll((boxes) => boxes.map((box) => [box.scrollWidth - box.clientWidth, box.scrollHeight - box.clientHeight]))
  expect(overflow).toEqual([
    [0, 0],
    [0, 0],
  ])
})

test('a tearable pad can show its page alone, without the sheets underneath or room for them', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-notepad label="stack" tearable></c2-notepad><c2-notepad label="alone" tearable style="--c2-notepad__stack--display: none; --c2-notepad__pad--padding-bottom: 0px"></c2-notepad>',
  )
  const below = (label: string) =>
    page.locator(`c2-notepad[label="${label}"]`).evaluate((host) => {
      const sheet = host.shadowRoot!.querySelector('.sheet')!.getBoundingClientRect()
      return Math.round(host.getBoundingClientRect().bottom - sheet.bottom)
    })
  expect(await below('stack')).toBe(8)
  await expect(page.locator('c2-notepad[label="stack"] .stack')).toBeVisible()
  expect(await below('alone')).toBe(0)
  await expect(page.locator('c2-notepad[label="alone"] .stack')).toBeHidden()
})

test('the toolbar and the paper card follow the page when it scrolls', async ({ page, renderScenario }) => {
  await renderScenario('<div style="height:300px"></div><c2-notepad label="Notes" paper-picker></c2-notepad><div style="height:2000px"></div>')
  await surface(page).click()
  await page.keyboard.type('scroll me')
  await expect(page.locator('c2-notepad')).toHaveJSProperty('value', 'scroll me')
  await selectBack(page, 'me')
  await expect(toolbar(page)).toBeVisible()
  const sheet = page.locator('c2-notepad .sheet')
  const gap = async (popover: import('@playwright/test').Locator) => (await popover.boundingBox())!.y - (await sheet.boundingBox())!.y
  const toolbarGap = await gap(toolbar(page))
  await page.evaluate(() => window.scrollBy(0, 120))
  await expect.poll(() => gap(toolbar(page))).toBeCloseTo(toolbarGap, -1)

  await page.getByRole('button', { name: 'Paper' }).click()
  const menu = page.getByRole('dialog', { name: 'Paper' })
  await expect(menu).toBeVisible()
  const menuGap = await gap(menu)
  await page.evaluate(() => window.scrollBy(0, 60))
  await expect.poll(() => gap(menu)).toBeCloseTo(menuGap, -1)
})

test('paper and paper-color work without the picker', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" paper="blank" paper-color="green"></c2-notepad>')
  await expect(page.getByRole('button', { name: 'Paper' })).toHaveCount(0)
  const sheet = page.locator('c2-notepad .sheet')
  await expect.poll(() => sheet.evaluate((element) => getComputedStyle(element).getPropertyValue('--_rule-c').trim())).toBe('transparent')
  await expect(sheet).toHaveCSS('background-color', 'rgb(232, 243, 228)')
})

test('the ruling, margin and paper colour variables reach the sheet, the writing and the paper picker', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-notepad label="Notes" paper-picker paper-color="yellow" style="--c2-notepad__paper-yellow--background: rgb(250, 240, 200); --c2-notepad__paper-yellow--color: rgb(60, 30, 10); --c2-notepad__rule--spacing: 40px; --c2-notepad__margin--inset: 80px"></c2-notepad>',
  )
  const host = page.locator('c2-notepad')
  await expect(host.locator('.sheet')).toHaveCSS('background-color', 'rgb(250, 240, 200)')
  await expect(host.locator('.writing')).toHaveCSS('line-height', '40px')
  await expect(host.locator('.margin')).toHaveCSS('width', '80px')
  await page.getByRole('button', { name: 'Paper' }).click()
  const swatch = page.getByRole('dialog', { name: 'Paper' }).getByRole('radio', { name: 'Yellow', exact: true }).locator('.swatch')
  await expect(swatch).toHaveCSS('background-color', 'rgb(250, 240, 200)')
  await expect(swatch).toHaveCSS('color', 'rgb(60, 30, 10)')
})

test('the bundled handwriting face is registered only when the page uses it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="Hello"></c2-notepad>')
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].some((face) => face.family.replace(/"/g, '') === 'C2 Notepad Hand' && face.status === 'loaded')))
    .toBe(true)
  await expect(surface(page)).toHaveCSS('font-family', /C2 Notepad Hand/)
})

test('representative states pass an accessibility scan', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-notepad label="Notes" value="- [ ] milk&#10;**bold** note"><span slot="header">Groceries</span></c2-notepad>
    <c2-notepad aria-label="Archived" value="Old" disabled></c2-notepad>
    <c2-notepad aria-label="Signed" value="Signed" readonly></c2-notepad>
    <c2-notepad aria-label="Required" required error error-text="Write something first"></c2-notepad>
  `)
  await expect(page.getByRole('alert')).toHaveText('Write something first')
  await surface(page).click()
  // The click lands on either line of the note; the end of the document is the last word of the last line.
  await page.keyboard.press('ControlOrMeta+End')
  await selectBack(page, 'note')
  await expect(toolbar(page)).toBeVisible()
  await accessible(page)
})

test('the actions slot puts buttons in the row of the Paper and Tear off buttons, on their left', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" paper-picker tearable><button slot="actions" aria-label="Delete note">×</button></c2-notepad>')
  const host = page.locator('c2-notepad')
  await expect(host.locator('.paper-button')).toHaveText('Paper', { useInnerText: true })
  await expect(host.locator('.tear')).toHaveText('Tear off', { useInnerText: true })
  const actions = host.locator('[part="actions"]')
  await expect(actions).toBeVisible()
  const paper = (await host.locator('[part="paper-button"]').boundingBox())!
  const tear = (await host.locator('[part="tear-button"]').boundingBox())!
  const slotted = (await page.getByRole('button', { name: 'Delete note' }).boundingBox())!
  expect(slotted.x + slotted.width).toBeLessThan(paper.x + 1)
  expect(paper.x + paper.width).toBeLessThan(tear.x + 1)
  // One row: the buttons share a vertical centre.
  const middle = (box: { y: number; height: number }) => box.y + box.height / 2
  expect(Math.abs(middle(slotted) - middle(paper))).toBeLessThan(1.5)
  expect(Math.abs(middle(tear) - middle(paper))).toBeLessThan(1.5)
  // A slotted button is reachable with the keyboard and keeps its own click handler.
  await page.getByRole('button', { name: 'Delete note' }).evaluate((button) => button.addEventListener('click', () => button.setAttribute('data-clicked', '')))
  await page.getByRole('button', { name: 'Delete note' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Delete note' })).toHaveAttribute('data-clicked', '')
})

test('actions-placement="end" puts the actions after the Paper and Tear off buttons, in keyboard order too', async ({ page, renderScenario, tab }) => {
  await renderScenario(
    '<c2-notepad label="Notes" paper-picker tearable actions-placement="end"><button slot="actions" aria-label="Delete note">×</button></c2-notepad>',
  )
  const host = page.locator('c2-notepad')
  const paper = (await host.locator('[part="paper-button"]').boundingBox())!
  const tear = (await host.locator('[part="tear-button"]').boundingBox())!
  const slotted = (await page.getByRole('button', { name: 'Delete note' }).boundingBox())!
  expect(paper.x + paper.width).toBeLessThan(tear.x + 1)
  expect(tear.x + tear.width).toBeLessThan(slotted.x + 1)
  await host.locator('[part="tear-button"]').focus()
  await tab()
  await expect(page.getByRole('button', { name: 'Delete note' })).toBeFocused()
  // Back to the default: the actions move before the Paper button again.
  await host.evaluate((element) => element.removeAttribute('actions-placement'))
  const moved = (await page.getByRole('button', { name: 'Delete note' }).boundingBox())!
  const paperAfter = (await host.locator('[part="paper-button"]').boundingBox())!
  expect(moved.x + moved.width).toBeLessThan(paperAfter.x + 1)
})

test('without slotted actions the actions region takes no room', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" paper-picker></c2-notepad>')
  await expect(page.locator('c2-notepad [part="actions"]')).toBeHidden()
})

test('controls--opacity hides the controls until the notepad is hovered or focused', async ({ page, renderScenario }) => {
  await renderScenario(
    '<p>Elsewhere</p><c2-notepad label="Notes" paper-picker style="--c2-notepad__controls--opacity: 0"><button slot="actions">Delete</button></c2-notepad>',
  )
  const host = page.locator('c2-notepad')
  const controls = host.locator('.controls')
  const opacity = () => controls.evaluate((element) => getComputedStyle(element).opacity)
  await expect.poll(opacity).toBe('0')
  await host.locator('[part="sheet"]').hover()
  await expect.poll(opacity).toBe('1')
  await page.getByText('Elsewhere').hover()
  await expect.poll(opacity).toBe('0')
  // Keyboard users see them as soon as focus is inside.
  await surface(page).focus()
  await expect.poll(opacity).toBe('1')
})

test('controls stay visible by default', async ({ page, renderScenario }) => {
  await renderScenario('<p>Elsewhere</p><c2-notepad label="Notes" paper-picker></c2-notepad>')
  await page.getByText('Elsewhere').hover()
  await expect.poll(() => page.locator('c2-notepad .controls').evaluate((element) => getComputedStyle(element).opacity)).toBe('1')
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  test('hidden controls show once the page is tapped', async ({ page, renderScenario }) => {
    await renderScenario(
      '<p>Elsewhere</p><c2-notepad label="Notes" paper-picker style="--c2-notepad__controls--opacity: 0"><button slot="actions">Delete</button></c2-notepad>',
    )
    const opacity = () => page.locator('c2-notepad .controls').evaluate((element) => getComputedStyle(element).opacity)
    await expect.poll(opacity).toBe('0')
    await surface(page).tap()
    await expect.poll(opacity).toBe('1')
  })
})
test('the tape of the toolbar is cut from the paper it sits on, unless its colour is set', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="pick up the dry cleaning"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await page.keyboard.press('End')
  await selectBack(page, 'cleaning')
  await expect(toolbar(page)).toBeVisible()
  const tape = () => toolbar(page).evaluate((element) => getComputedStyle(element, '::before').backgroundColor)

  const cream = await tape()
  await host.evaluate((element) => element.setAttribute('paper-color', 'night'))
  await expect.poll(tape).not.toBe(cream)
  const night = await tape()
  // Dark tape on night paper: its red, green and blue are all low.
  const channels = await page.evaluate((colour) => {
    const probe = document.createElement('div')
    probe.style.color = colour
    document.body.append(probe)
    const canvas = document.createElement('canvas').getContext('2d')!
    canvas.fillStyle = getComputedStyle(probe).color
    canvas.fillRect(0, 0, 1, 1)
    probe.remove()
    return [...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)]
  }, night)
  expect(Math.max(...channels)).toBeLessThan(110)
  // A shade off the page, so it still reads as tape.
  const sheet = await host.evaluate((element) => getComputedStyle(element.shadowRoot!.querySelector('.sheet')!).backgroundColor)
  expect(sheet).not.toBe(night)

  await host.evaluate((element) => element.style.setProperty('--c2-notepad__toolbar--background', 'rgb(200, 30, 30)'))
  await expect.poll(tape).toBe('rgb(200, 30, 30)')
})

test('its text follows the nearest lang, and a lang change, without re-creating the element', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-notepad label="Notes" paper-picker required value="- [ ] Lait"></c2-notepad></div>')
  const lang = page.locator('div[lang]')
  const host = page.locator('c2-notepad')
  const box = host.locator('.task .box')
  const validation = () => host.evaluate((element: HTMLElement & { validationMessage: string }) => element.validationMessage)
  await expect(host.locator('.toolbar')).toHaveAttribute('aria-label', 'Mise en forme')
  await expect(host.locator('.toolbar .group[data-group="ink"] .trigger')).toHaveAttribute('aria-label', 'Couleur d’encre : Encre par défaut')
  await expect(host.locator('.toolbar [data-mark="ink"][data-color="1"]')).toHaveAttribute('aria-label', 'Encre bleue')
  await expect(page.getByRole('button', { name: 'Papier' })).toBeVisible()
  await expect(host.locator('#paper-lines')).toHaveText('Réglure')
  // The checkbox is drawn by ProseMirror, outside Lit.
  await expect(box).toHaveAttribute('aria-label', 'Terminé')

  await lang.evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(host.locator('.toolbar')).toHaveAttribute('aria-label', 'Định dạng')
  await expect(page.getByRole('button', { name: 'Giấy' })).toBeVisible()
  await expect(host.locator('#paper-lines')).toHaveText('Dòng kẻ')
  await expect(box).toHaveAttribute('aria-label', 'Xong')
  await host.evaluate((element: HTMLElement & { value: string }) => (element.value = ''))
  await expect.poll(validation).toBe('Vui lòng viết gì đó.')

  // A language the library does not ship falls back to English.
  await lang.evaluate((el) => el.setAttribute('lang', 'de'))
  await expect(host.locator('.toolbar')).toHaveAttribute('aria-label', 'Formatting')
  await expect(page.getByRole('button', { name: 'Paper' })).toBeVisible()
  await expect.poll(validation).toBe('Please write something.')
})

test('in forced colors, focus draws a system-colour outline round the sheet, whose lift shadow is dropped there', async ({ page, renderScenario }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const sheet = page.locator('c2-notepad').locator('.sheet')
  await expect(sheet).toHaveCSS('outline-style', 'none')
  await surface(page).click()
  await expect(sheet).toHaveCSS('outline-style', 'solid')
})

test('floating controls leave the header the whole row; hidden, they let clicks through to it', async ({ page, renderScenario }) => {
  const markup = (attributes: string) => `
    <c2-notepad label="Notes" style="width: 320px; --c2-notepad__controls--opacity: 0" paper-picker actions-placement="end" tearable ${attributes}>
      <c2-chip-group slot="header" aria-label="Tags"><c2-chip>work</c2-chip><c2-chip>ideas</c2-chip><c2-chip>later</c2-chip></c2-chip-group>
      <button slot="actions">Move</button><button slot="actions">More</button>
    </c2-notepad><button>Elsewhere</button>`
  const header = () => page.locator('c2-notepad').evaluate((pad) => pad.shadowRoot!.querySelector('.header')!.getBoundingClientRect().width)
  // The header row's content box: what the header gets when nothing shares the row.
  const row = () =>
    page.locator('c2-notepad').evaluate((pad) => {
      const top = pad.shadowRoot!.querySelector('.top')!
      const style = getComputedStyle(top)
      return top.clientWidth - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd)
    })

  // As it ships, the controls take their width from the header, even while a page hides them.
  await renderScenario(markup(''))
  expect(await header()).toBeLessThan(120)

  await renderScenario(markup('floating-controls'))
  expect(await header()).toBeGreaterThanOrEqual((await row()) - 1)
  const group = page.locator('c2-chip-group')
  await settled(group)
  await expect(group.locator('c2-chip').last()).toBeVisible()
  await expect(group.locator('[part~="overflow"]')).toBeHidden()

  // Hidden, a click on the Paper button's spot reaches the header under it.
  await page.getByRole('button', { name: 'Elsewhere' }).hover()
  const hit = await page.locator('c2-notepad').evaluate((pad) => {
    const root = pad.shadowRoot!
    const box = root.querySelector('.controls button')!.getBoundingClientRect()
    const inner = root.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    return inner?.closest('.header, c2-chip-group') && !inner.closest('.controls, [slot="actions"]') ? 'header' : (inner?.outerHTML.slice(0, 60) ?? 'nothing')
  })
  expect(hit).toBe('header')

  // Pointed at from the writing area, they show over the end of the header and take clicks.
  await page.locator('c2-notepad').hover({ position: { x: 60, y: 140 } })
  const clicked = page
    .getByRole('button', { name: 'More' })
    .evaluate((button) => new Promise<boolean>((resolve) => button.addEventListener('click', () => resolve(true), { once: true })))
  await page.getByRole('button', { name: 'More' }).click()
  expect(await clicked).toBe(true)
})

test('floating controls step aside for the header under them, and cover it whole while shown', async ({ page, renderScenario, tab }) => {
  await renderScenario(`
    <c2-notepad label="Notes" style="width: 360px" pad="index-card" paper-picker tearable floating-controls>
      <c2-chip-group slot="header" aria-label="Tags">
        <c2-chip>work</c2-chip><c2-chip>ideas</c2-chip><c2-chip selectable>later</c2-chip><c2-chip selectable>someday</c2-chip>
      </c2-chip-group>
    </c2-notepad><button>Elsewhere</button>`)
  const pad = page.locator('c2-notepad')
  const last = page.locator('c2-chip', { hasText: 'someday' })
  const controls = () =>
    pad.evaluate((pad) => {
      const box = pad.shadowRoot!.querySelector('.controls')!
      return { opacity: Number(getComputedStyle(box).opacity), ...box.getBoundingClientRect().toJSON() }
    })
  await settled(page.locator('c2-chip-group'))
  // Hidden at rest, and the last tag sits under them.
  expect((await controls()).opacity).toBe(0)
  const tag = await last.boundingBox()
  const box = await controls()
  expect(tag!.x + tag!.width).toBeGreaterThan(box.x)

  // Pointed at from the writing area, they show and cover the tags under them from top to bottom.
  await pad.hover({ position: { x: 40, y: 140 } })
  await expect.poll(async () => (await controls()).opacity).toBe(1)
  const shown = await controls()
  expect(shown.y).toBeLessThanOrEqual(tag!.y)
  expect(shown.y + shown.height).toBeGreaterThanOrEqual(tag!.y + tag!.height)
  // Their paper ends above the index card's headline, which runs under the whole row.
  const paper = await pad.evaluate((pad) => {
    const top = pad.shadowRoot!.querySelector('.top')!.getBoundingClientRect()
    const controls = pad.shadowRoot!.querySelector('.controls')!.getBoundingClientRect()
    return { top: top.bottom, controls: controls.bottom - parseFloat(getComputedStyle(pad.shadowRoot!.querySelector('.controls')!, '::before').bottom) }
  })
  expect(paper.controls).toBeLessThanOrEqual(paper.top - 1.5)

  // On the header, they step aside: the tag under them takes the click.
  await page.locator('c2-chip', { hasText: 'work' }).hover()
  await expect.poll(async () => (await controls()).opacity).toBe(0)
  const clicked = last.evaluate((chip) => new Promise<boolean>((resolve) => chip.addEventListener('click', () => resolve(true), { once: true })))
  await last.click()
  expect(await clicked).toBe(true)

  // A tag the keyboard focuses under them is not hidden by them, wherever the pointer rests on the note.
  await pad.hover({ position: { x: 40, y: 140 } })
  await page.locator('c2-chip', { hasText: 'later' }).focus()
  await tab()
  await expect(last).toBeFocused()
  await expect.poll(async () => (await controls()).opacity).toBe(0)

  // The focused tag removed, the focus falls back to the page: the controls come back.
  await last.evaluate((chip) => chip.remove())
  await pad.hover({ position: { x: 60, y: 150 } })
  await expect.poll(async () => (await controls()).opacity).toBe(1)
})

test('without floating-controls, the controls keep their look and stay up on the header', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-notepad label="Notes" style="width: 360px; --c2-notepad__controls--opacity: 0" paper-picker>
      <span slot="header">Thursday sync</span>
    </c2-notepad>`)
  const controls = () =>
    page.locator('c2-notepad').evaluate((pad) => {
      const style = getComputedStyle(pad.shadowRoot!.querySelector('.controls')!)
      return { opacity: Number(style.opacity), background: style.backgroundColor, position: style.position }
    })
  expect(await controls()).toEqual({ opacity: 0, background: 'rgba(0, 0, 0, 0)', position: 'static' })
  // Pointed at on the header, the controls show as before.
  await page.getByText('Thursday sync').hover()
  await expect.poll(async () => (await controls()).opacity).toBe(1)
})

test('floating controls keep the header row open when the header is empty', async ({ page, renderScenario }) => {
  const measure = async (attributes: string) => {
    await renderScenario(`<c2-notepad label="Notes" style="width: 360px" paper-picker tearable ${attributes}></c2-notepad>`)
    const pad = page.locator('c2-notepad')
    await pad.hover({ position: { x: 40, y: 140 } })
    return pad.evaluate((pad) => {
      const root = pad.shadowRoot!
      const controls = root.querySelector('.controls')!.getBoundingClientRect()
      const button = root.querySelector('.controls button')!.getBoundingClientRect()
      return {
        top: root.querySelector('.top')!.getBoundingClientRect().height,
        controls: { top: controls.top, bottom: controls.bottom },
        button: { top: button.top, bottom: button.bottom },
      }
    })
  }
  const ships = await measure('')
  const floating = await measure('floating-controls')
  // The writing starts where it did, and the controls' paper holds the whole Paper button.
  expect(Math.abs(floating.top - ships.top)).toBeLessThanOrEqual(2)
  expect(floating.controls.top).toBeLessThanOrEqual(floating.button.top)
  expect(floating.controls.bottom).toBeGreaterThanOrEqual(floating.button.bottom)
})

test('floating controls show while one of them has the focus, and after a click on a tag once the pointer leaves the header', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(`
    <c2-notepad label="Notes" style="width: 360px" paper-picker floating-controls>
      <c2-chip-group slot="header" aria-label="Tags"><c2-chip tabindex="0">work</c2-chip><c2-chip>ideas</c2-chip></c2-chip-group>
    </c2-notepad>`)
  const pad = page.locator('c2-notepad')
  const opacity = () => pad.evaluate((pad) => Number(getComputedStyle(pad.shadowRoot!.querySelector('.controls')!).opacity))
  const work = page.locator('c2-chip', { hasText: 'work' })

  // The pointer rests on the tags while the focus moves to the Paper button: the focused button shows.
  await work.hover()
  await work.focus()
  await page.getByRole('button', { name: 'Paper' }).focus()
  await expect.poll(opacity).toBe(1)

  // A click on a tag leaves the focus in the header; pointed at from the writing area, the controls still show and
  // take clicks.
  await work.click()
  await pad.hover({ position: { x: 60, y: 140 } })
  await expect.poll(opacity).toBe(1)
  await page.getByRole('button', { name: 'Paper' }).click()
  await expect(page.getByRole('button', { name: 'Paper' })).toHaveAttribute('aria-expanded', 'true')
})

test('floating controls are reached by a pointer moving up from the writing area', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-notepad label="Notes" style="width: 360px" pad="index-card" paper-picker floating-controls>
      <c2-chip-group slot="header" aria-label="Tags"><c2-chip>work</c2-chip><c2-chip>ideas</c2-chip><c2-chip>later</c2-chip></c2-chip-group>
    </c2-notepad>`)
  const paper = page.getByRole('button', { name: 'Paper' })
  const box = (await paper.boundingBox())!
  const x = box.x + box.width / 2
  // From the writing area below the button, straight up onto it, one pixel at a time.
  await page.mouse.move(x, box.y + box.height + 60)
  await page.mouse.move(x, box.y + box.height / 2, { steps: 240 })
  await expect.poll(() => page.locator('c2-notepad').evaluate((pad) => Number(getComputedStyle(pad.shadowRoot!.querySelector('.controls')!).opacity))).toBe(1)
  await page.mouse.down()
  await page.mouse.up()
  await expect(paper).toHaveAttribute('aria-expanded', 'true')
})

test('the toolbar separator and colour carets are parts, and the paper arrow a variable, that leave no space when hidden', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" paper-picker value="Pick up the cleaning"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await page.getByRole('textbox', { name: 'Notes' }).click()
  await page.keyboard.press('ControlOrMeta+End')
  await selectBack(page, 'cleaning')
  await expect(toolbar(page)).toBeVisible()
  const separator = host.locator('.toolbar .sep')
  const carets = host.locator('.toolbar .caret')
  const trigger = host.locator('.toolbar .trigger').first()
  await expect(separator).toBeVisible()
  await expect(carets).toHaveCount(2)
  await expect(carets.first()).toBeVisible()
  const [bar, button] = [(await toolbar(page).boundingBox())!.width, (await trigger.boundingBox())!.width]
  await page.addStyleTag({ content: 'c2-notepad::part(separator), c2-notepad::part(color-caret) { display: none }' })
  await expect(separator).toBeHidden()
  for (const caret of await carets.all()) await expect(caret).toBeHidden()
  // Each trigger shrinks to the size of the other buttons, and the bar loses the separator and its margins too.
  const bold = (await toolbar(page).getByRole('button', { name: 'Bold' }).boundingBox())!.width
  await expect.poll(async () => (await trigger.boundingBox())!.width).toBeCloseTo(bold, 0)
  expect((await trigger.boundingBox())!.width).toBeLessThan(button - 6)
  await expect.poll(async () => (await toolbar(page).boundingBox())!.width).toBeLessThan(bar - 20)

  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Paper' }).click()
  const menu = page.getByRole('dialog', { name: 'Paper' })
  await expect(menu).toBeVisible()
  const arrow = () => menu.evaluate((element) => getComputedStyle(element, '::after').display)
  expect(await arrow()).toBe('block')
  await page.addStyleTag({ content: 'c2-notepad { --c2-notepad__paper-menu-arrow--display: none }' })
  await expect.poll(arrow).toBe('none')
})

test('memo title and bullets share one editable Markdown document', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" pad="memo" paper-picker placeholder="Write"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const editor = surface(page)
  await expect(host).toHaveJSProperty('paper', 'blank')
  await expect(host.locator('.memo-icon')).toHaveText('💡')
  await expect(host.getByRole('button', { name: 'Title' })).toBeVisible()
  await host.getByRole('button', { name: 'Title' }).click()
  await expect(host).toHaveJSProperty('value', '')
  await page.keyboard.type('AI Readiness')
  await expect(editor.locator('h1')).toHaveText('AI Readiness')
  await expect(host.locator('.memo-icon')).toBeVisible()
  await expect(editor.locator('h1')).toHaveCSS('padding-inline-start', '40px')
  await page.keyboard.press('Enter')
  await page.keyboard.type('- First')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Second')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Body')
  await expect(editor.locator('[data-bullet]')).toHaveText(['First', 'Second'])
  await expect(host).toHaveJSProperty('value', '# AI Readiness\n- First\n- Second\nBody')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await expect(host).toHaveJSProperty('value', '')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(host).toHaveJSProperty('value', '# AI Readiness\n- First\n- Second\nBody')
})

test('an untitled memo keeps its body and lets the user add a title directly', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" pad="memo" value="Existing note&#10;More text"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const editor = surface(page)
  const title = host.getByRole('button', { name: 'Title' })
  await expect(title).toBeVisible()
  await expect(editor.locator('p')).toHaveText(['Existing note', 'More text'])
  await title.click()
  await expect(editor.locator('h1')).toBeVisible()
  await expect(host).toHaveJSProperty('value', 'Existing note\nMore text')
  await page.keyboard.type('Project')
  await expect(editor.locator('h1')).toHaveText('Project')
  await expect(host).toHaveJSProperty('value', '# Project\nExisting note\nMore text')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(host).toHaveJSProperty('value', 'Existing note\nMore text')
  await host.evaluate((element) => element.setAttribute('pad', 'notebook'))
  await expect(editor.locator('h1')).toHaveCount(0)
  await expect(host).toHaveJSProperty('value', 'Existing note\nMore text')
  await host.evaluate((element) => element.setAttribute('pad', 'memo'))
  await expect(title).toBeVisible()
})

test('memo picker changes the icon independently of the page and keeps it across pad changes', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-notepad style="width:440px" label="Notes" paper-picker tearable value="# AI Readiness&#10;- https://docs.factory.com/factory-app/quickstart&#10;- https://walkinglabs.github.io/learn-harness-engineering/fr/&#10;- https://github.com/napetrov/agentready?utm_source=chatgpt.com"></c2-notepad>',
  )
  const host = page.locator('c2-notepad')
  const value = await host.getAttribute('value')
  await watch(host, 'paper-change')
  await page.getByRole('button', { name: 'Paper' }).click()
  const menu = page.getByRole('dialog', { name: 'Paper' })
  const radio = (name: string) => menu.getByRole('radio', { name, exact: true })
  await expect(radio('💡')).toHaveCount(0)
  await radio('Memo').click()
  await expect(radio('Blank')).toHaveAttribute('aria-checked', 'true')
  await radio('Yellow').click()
  await expect(radio('💡')).toHaveAttribute('aria-checked', 'true')
  await radio('📋').click()
  await expect(host).toHaveJSProperty('paperIcon', '📋')
  expect(JSON.parse((await host.getAttribute('data-events'))!).at(-1)).toEqual({ pad: 'memo', paper: 'blank', paperColor: 'yellow', paperIcon: '📋' })
  await radio('Notebook').click()
  await expect(host).toHaveJSProperty('paper', 'lined')
  await radio('Memo').click()
  await expect(host).toHaveAttribute('paper', 'blank')
  await expect(radio('📋')).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  const icon = host.locator('.memo-icon')
  await expect(icon).toHaveText('📋')
  await icon.click()
  await expect(radio('📋')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(radio('📌')).toBeFocused()
  await radio('No icon').click()
  await expect(icon).toHaveCount(0)
  await expect(host).toHaveJSProperty('value', value)
  await accessible(page)
})

test('pasted headings and bullets preserve tasks, links and literal prefixes', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" pad="memo"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  const value = '# Title\n- https://example.com\n- [ ] task\n\\# literal\n\\- literal'
  await paste(page, { 'text/plain': value })
  await expect(host).toHaveJSProperty('value', value)
  await expect(host).toHaveJSProperty('text', 'Title\nhttps://example.com\ntask\n# literal\n- literal')
  await watch(host, 'link-open')
  await host.evaluate((el) => el.addEventListener('link-open', (event) => event.preventDefault()))
  const link = host.locator('a.link')
  await expect(link).toHaveCSS('text-decoration-line', 'underline')
  await expect(link).toHaveCSS('text-decoration-style', 'dotted')
  await expect(link).toHaveCSS('font-weight', '500')
  await link.hover()
  await expect(link).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await link.click()
  await expect(host).not.toHaveAttribute('data-events', /example/)
  await link.click({ modifiers: ['ControlOrMeta'] })
  await expect(host).toHaveAttribute('data-events', /example/)
})

test('a title-only memo accepts a click in the blank body and Backspace removes the heading', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" pad="memo" paper="grid" value="# Draft"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click({ position: { x: 50, y: 80 } })
  await page.keyboard.type('Next')
  await expect(host).toHaveJSProperty('value', '# Draft\nNext')
  await surface(page)
    .locator('h1')
    .evaluate((el) => window.getSelection()!.collapse(el.firstChild, 0))
  await page.keyboard.press('Backspace')
  await expect(host).toHaveJSProperty('value', 'Draft\nNext')
  await expect(host).toHaveJSProperty('paper', 'grid')
  await expect(host.locator('.memo-icon')).toBeVisible()
  await expect(host.getByRole('button', { name: 'Title' })).toBeVisible()
})

test('hashtags stay editable and distinct from headings and URL fragments on every pad', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-notepad label="Notes" value="# Draft&#10;#AI #équipe #lịch_hẹn #AI (#follow-up) https://example.com/#topic C# ##test"></c2-notepad>',
  )
  const host = page.locator('c2-notepad')
  const tags = surface(page).locator('.hashtag')
  await expect(tags).toHaveText(['#AI', '#équipe', '#lịch_hẹn', '#AI', '#follow-up'])
  await expect(host).toHaveJSProperty('hashtags', ['#AI', '#équipe', '#lịch_hẹn', '#follow-up'])
  await expect(surface(page).locator('a.link')).toHaveText('https://example.com/#topic')
  await expect(surface(page).locator('h1')).toHaveText('Draft')
  await host.evaluate((el) => el.setAttribute('pad', 'memo'))
  await expect(tags).toHaveCount(5)
  await surface(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('#ideas')
  await expect(tags).toHaveText('#ideas')
  await expect(host).toHaveJSProperty('value', '#ideas')
  await page.keyboard.press('Backspace')
  await expect(tags).toHaveText('#idea')
  await expect(host).toHaveJSProperty('hashtags', ['#idea'])
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('# Title')
  await expect(tags).toHaveCount(0)
  await expect(host).toHaveJSProperty('hashtags', [])
  await expect(surface(page).locator('h1')).toHaveText('Title')
})

test('the ten memo swatches match light titles and switch to softer backgrounds with white ink in dark mode', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" pad="memo" paper-picker value="# Draft&#10;Keep this"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const title = surface(page).locator('h1')
  await page.getByRole('button', { name: 'Paper' }).click()
  const colors = host.locator('.colors')
  await expect(colors.getByRole('radio')).toHaveCount(12)
  const dark = new Set<string>()
  for (const name of ['Yellow', 'Pink', 'Orange', 'Green', 'Blue', 'Violet', 'Red', 'Teal', 'Mint', 'Lavender']) {
    const option = colors.getByRole('radio', { name, exact: true })
    await option.click()
    await expect(host).toHaveAttribute('paper-color', name.toLowerCase())
    const light = await title.evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(await option.locator('.swatch').evaluate((el) => getComputedStyle(el, '::before').backgroundColor)).toBe(light)
    await host.evaluate((el) => (el.style.colorScheme = 'dark'))
    await expect(title).toHaveCSS('color', 'rgb(255, 255, 255)')
    await expect(surface(page)).toHaveCSS('color', 'rgb(244, 244, 245)')
    await expect(title).not.toHaveCSS('background-color', light)
    dark.add(await title.evaluate((el) => getComputedStyle(el).backgroundColor))
    await host.evaluate((el) => (el.style.colorScheme = 'light'))
  }
  expect(dark.size).toBe(10)
  await expect(host).toHaveJSProperty('value', '# Draft\nKeep this')
})

test('memo keeps a usable intrinsic width in a flex row and fits a narrow parent', async ({ page, renderScenario }) => {
  await renderScenario('<div style="display:flex"><c2-notepad label="Notes" pad="memo" value="# A reading list&#10;Some text"></c2-notepad></div>')
  const host = page.locator('c2-notepad')
  expect((await host.boundingBox())!.width).toBeGreaterThan(200)
  await host.evaluate((el) => (el.parentElement!.style.width = '170px'))
  await expect(host).toHaveCSS('width', '170px')
})

test('every pad shares paper tints and link styling across colour schemes', async ({ page, renderScenario }) => {
  const pads = ['notebook', 'legal', 'sticky', 'index-card', 'memo']
  await renderScenario(pads.map((pad) => `<c2-notepad pad="${pad}" label="${pad}" paper-color="blue" value="https://example.com"></c2-notepad>`).join(''))
  const notes = page.locator('c2-notepad')
  const samples = []
  for (const scheme of ['light', 'dark']) {
    await page.evaluate((s) => (document.documentElement.style.colorScheme = s), scheme)
    const colors = await notes.evaluateAll((els) =>
      els.map((el) => {
        const style = (selector: string) => getComputedStyle(el.shadowRoot!.querySelector(selector)!)
        const link = style('.link')
        return {
          paper: style('.sheet').backgroundColor,
          ink: style('.writing').color,
          link: link.color,
          decoration: link.textDecorationLine,
          decorationStyle: link.textDecorationStyle,
        }
      }),
    )
    expect(colors).toEqual(pads.map(() => colors[0]))
    expect(colors[0].decoration).toBe('underline')
    expect(colors[0].decorationStyle).toBe('dotted')
    expect(colors[0].link).not.toBe(colors[0].ink)
    samples.push(colors[0])
  }
  expect(samples[0].paper).not.toBe(samples[1].paper)
  expect(samples[0].link).not.toBe(samples[1].link)
  await notes.first().evaluate((el) => el.style.setProperty('--c2-notepad__link--text-decoration', 'underline'))
  await expect(notes.first().locator('.link')).toHaveCSS('text-decoration-line', 'underline')
})
