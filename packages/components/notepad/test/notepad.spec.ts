import { CLIPBOARDS } from '../../../../tests/clipboard-samples'
import { test, expect, props, watch, accessible, selectBack, leavesAfterPress } from '../../../../tests/component-fixture'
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

/** Where the selection starts and ends, in the text it is in. WebKit names the nodes of a shadow root only in composed ranges. */
const selectionOffsets = (page: Page) =>
  surface(page).evaluate(async (element) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const root = element.getRootNode() as ShadowRoot & { getSelection?: () => Selection }
    const selection = document.getSelection()!
    const range = selection.getComposedRanges?.({ shadowRoots: [root] })[0] ?? (root.getSelection?.() ?? selection).getRangeAt(0)
    return [range.startOffset, range.endOffset]
  })

/** Moves the caret of a page just clicked to the start of its line, or some characters in. */
async function caretAt(page: Page, offset = 0) {
  // Again until the caret is there: a key right after a click may be lost while the click settles.
  await expect(async () => {
    await page.keyboard.press('Home')
    for (let press = 0; press < offset; press++) await page.keyboard.press('ArrowRight')
    expect(await selectionOffsets(page)).toEqual([offset, offset])
  }).toPass()
}

/** Selects characters of the page's code block. */
async function selectCode(page: Page, from: number, to: number) {
  // Set again until it holds: the click may still be settling.
  await expect(async () => {
    await surface(page).evaluate(
      (element, [start, end]) => {
        const selection = (element.getRootNode() as ShadowRoot & { getSelection?: () => Selection }).getSelection?.() ?? document.getSelection()!
        const code = element.querySelector('pre code')!.firstChild!
        selection.setBaseAndExtent(code, start, code, end)
      },
      [from, to],
    )
    expect(await selectionOffsets(page)).toEqual([from, to])
  }).toPass()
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

/** Selects the whole page and copies it; returns what the clipboard gets. */
async function copyAll(page: Page) {
  await surface(page).press('ControlOrMeta+a')
  return copySelected(page)
}

/** Copies the selection; returns what the clipboard gets. */
async function copySelected(page: Page) {
  return surface(page).evaluate((element) => {
    const transfer = new DataTransfer()
    const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: transfer })
    element.dispatchEvent(event)
    return { html: transfer.getData('text/html'), text: transfer.getData('text/plain') }
  })
}

for (const [name, data, value] of [
  [
    'HTML source as what it describes',
    { 'text/plain': '<h2>Title</h2>\n<ol><li>a</li><li>b <b>c</b></li></ol>\n<script>x()</script><p><a href="javascript:x()">no</a></p>' },
    '**Title**\n1. a\n2. b **c**\nno',
  ],
  ['CSV as a list', { 'text/plain': 'Item,Qty\n"Pens, blue",4\n"say ""hi""",5' }, '- Pens, blue\n  - Qty: 4\n- say "hi"\n  - Qty: 5'],
  [
    'Markdown a code editor coloured as Markdown',
    {
      'text/plain': '## Steps\n\n- **one**',
      'text/html':
        '<meta charset="utf-8"><div style="font-family: monospace; white-space: pre"><div><span style="color: blue">## Steps</span></div><br><div>- <span>**one**</span></div></div>',
    },
    '**Steps**\n\n- **one**',
  ],
  ['text/markdown before the HTML beside it', { 'text/plain': 'x', 'text/markdown': '- **one**', 'text/html': '<p>one</p>' }, '- **one**'],
  [
    'code from VS Code as it is',
    { 'text/plain': '## note\nx = 1', 'text/html': '<div><div><span>## note</span></div><div>x = 1</div></div>', 'vscode-editor-data': '{"mode":"python"}' },
    '## note\nx = 1',
  ],
  [
    'a Google Docs list as a list',
    {
      'text/plain': 'a\nb\nc',
      'text/html': '<b style="font-weight:normal"><ul><li><p><span>a</span></p></li><li><p>b</p><ul><li><p>c</p></li></ul></li></ul></b>',
    },
    '- a\n- b\n  - c',
  ],
  [
    'merged cells and line breaks in a table',
    { 'text/plain': 'Item\tQty\n\t4', 'text/html': '<table><tr><td rowspan="2">Item</td><td>Qty<br>each</td></tr><tr><td>4</td></tr></table>' },
    '- Item\n  - Qty each\n  - 4',
  ],
  ['prose with commas as prose', { 'text/plain': 'Hello, world\nGoodbye, moon' }, 'Hello, world\nGoodbye, moon'],
  ["other Markdown's bullets and fences as lines", { 'text/plain': '* a\n  + b\n```\n* *c*\n```' }, '- a\n  - b\n```\n* *c*\n```'],
  ['blank lines and lines in a wrapper', { 'text/plain': 'a\n\nb', 'text/html': '<div><div>a</div><div><br></div><div>b<br></div></div><br>' }, 'a\n\nb'],
  ['a line break in HTML as a new line', { 'text/plain': 'a\nb', 'text/html': '<p>a<br>b</p>' }, 'a\nb'],
] as const)
  test(`pastes ${name}`, async ({ page, renderScenario }) => {
    await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
    await surface(page).click()
    await paste(page, data)
    await expect(page.locator('c2-notepad')).toHaveJSProperty('value', value)
  })

test('pasting without formatting (Shift) keeps the text as it is written', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  await surface(page).click()
  await page.keyboard.press('Shift+V')
  await page.keyboard.press('Backspace')
  await page.keyboard.down('Shift')
  await paste(page, { 'text/plain': '## <b>x</b>', 'text/html': '<h2>x</h2>' })
  await page.keyboard.up('Shift')
  await expect(surface(page)).toHaveText('## <b>x</b>')
})

test('copied lists are real lists for other applications, and paste back as they were', async ({ page, renderScenario }) => {
  const value = '# Title\n- a\n  - b\n    - [x] done\n  - [ ] todo\nend'
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  await surface(page).locator('h1').click()
  const copied = await copyAll(page)
  expect(copied.text).toBe(value)
  const shape = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    return { bullets: doc.querySelectorAll('ul > li > ul > li').length, boxes: doc.querySelectorAll('li > input[type=checkbox][checked]').length }
  }, copied.html)
  expect(shape).toEqual({ bullets: 3, boxes: 1 })
  await page.keyboard.press('Backspace')
  await expect(surface(page).locator('h1')).toHaveCount(0)
  await paste(page, { 'text/html': copied.html, 'text/plain': copied.text })
  await expect(host).toHaveJSProperty('value', value)
})

const PASTED: Record<keyof typeof CLIPBOARDS, string> = {
  word: '# Plan\nIntro **bold** text.\n\n- First\n  - Nested\n1. One\n2. Two\nEnd',
  wordListOnly: '- First\n- Second',
  wordOnline: '- First\n  - Nested',
  excel: '- Pens, blue\n  - Price: $1,200.50\n- Price: 3',
  excelOneCell: '42',
  linkedin: 'Big news!\n\nWe shipped it.\n- fast\n- small\n#launch',
  web: '**Title**\nSome link and code.\nQuote\n- one\n- two\n  1. deep\n```js\na\n  b\n```\nTerm\nDef',
  aiChatHtml: '**Plan**\nDo **this**:\n1. First\n   - sub\n2. Second\n   ```ts\n   const a = 1\n   let b\n   ```\n- **x**\n  - B: y',
  aiChatCopyButton: '**Plan**\n\nDo **this**:\n\n1. First\n   - sub\n2. Second\n\n   ```ts\n   const a = 1\n   ```\n\n- x\n  - B: y',
  slack: 'hi **bold**\n- one\n  - two',
  outlookGmail: 'Hi,\n\nSee below.\n\nLayout **one**\ntwo\nBye',
  notion: '- [ ] a\n- [x] b',
  bulletText: 'Notes\n- one\n- two',
}

for (const [source, value] of Object.entries(PASTED) as [keyof typeof CLIPBOARDS, string][])
  test(`pastes what another application copies: ${source}`, async ({ page, renderScenario }) => {
    await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
    await surface(page).click()
    await paste(page, CLIPBOARDS[source])
    await expect(page.locator('c2-notepad')).toHaveJSProperty('value', value)
  })

test('Tab nests list items and Shift+Tab moves them out, with the items under them', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad><button>After</button>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await page.keyboard.type('- one')
  // The first item has nothing to nest under: Tab stays in the page all the same.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('two')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  // A checkbox typed in a nested bullet keeps its level.
  await page.keyboard.type('[ ] three')
  await expect(host).toHaveJSProperty('value', '- one\n  - two\n    - [ ] three')
  await expect(surface(page).locator('.task')).toHaveAttribute('data-indent', '2')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Shift+Tab')
  await expect(host).toHaveJSProperty('value', '- one\n- two\n  - [ ] three')
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '- one\n  - two\n    - [ ] three')

  // Enter on an empty item moves out a level at a time, then ends the list.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  for (let press = 0; press < 4; press++) await page.keyboard.press('Enter')
  await page.keyboard.type('text')
  await expect(host).toHaveJSProperty('value', '- one\n  - two\n    - [ ] three\ntext')

  // Outside a list Tab leaves the notepad, and in one after Escape.
  await page.keyboard.press('Tab')
  await expect(surface(page)).not.toBeFocused()
  await surface(page).locator('.task-text').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  await expect(surface(page)).not.toBeFocused()
  await expect(host).toHaveJSProperty('value', '- one\n  - two\n    - [ ] three\ntext')
})

test('nested items read back from any indentation, move out with a removed parent, and numbered lines nest too', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const levels = () => surface(page).evaluate((element) => Array.from(element.children, (line) => Number((line as HTMLElement).dataset.indent ?? 0)))
  const set = (value: string) => host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  await set('- a\n    - b\n    - c\n        - d\n- e')
  await expect.poll(levels).toEqual([0, 1, 1, 2, 0])
  const edges = await surface(page).evaluate((element) => Array.from(element.children, (line) => line.getBoundingClientRect().left))
  expect(edges[1]).toBeGreaterThan(edges[0] + 10)
  expect(edges[2]).toBe(edges[1])
  expect(edges[3]).toBeGreaterThan(edges[2] + 10)
  expect(edges[4]).toBe(edges[0])
  await set('- a\n\t- [x] b')
  await expect.poll(levels).toEqual([0, 1])

  await set('- a\n  - b\n  - c\nend')
  await surface(page).locator('p').first().click()
  await caretAt(page)
  await page.keyboard.press('Backspace')
  await expect(host).toHaveJSProperty('value', 'a\n- b\n- c\nend')

  await set('1. a\n2. b')
  await surface(page).locator('p').last().click()
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '1. a\n   2. b')
  await page.keyboard.press('Shift+Tab')
  await expect(host).toHaveJSProperty('value', '1. a\n2. b')

  // A written line that looks nested stays text.
  await set('')
  await surface(page).click()
  await page.keyboard.type('x')
  await page.keyboard.press('Enter')
  await page.keyboard.type('  - y')
  await expect(host).toHaveJSProperty('value', 'x\n  \\- y')
})

test('a pasted table is a list: a row per item, its cells named by the header', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await paste(page, { 'text/plain': '| Item | Qty | Note |\n| --- | :-: | --- |\n| **Pens** | 4 | a \\| b |\n| Ink |  | red |\nafter' })
  await expect(host).toHaveJSProperty('value', '- **Pens**\n  - Qty: 4\n  - Note: a | b\n- Ink\n  - Note: red\nafter')

  // Cells without a header row have no names to give.
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = ''))
  await surface(page).click()
  await paste(page, { 'text/plain': 'Pens\t4\nInk\t2' })
  await expect(host).toHaveJSProperty('value', '- Pens\n  - 4\n- Ink\n  - 2')
})

for (const [name, data, value] of [
  ['rows of names as data, dropping none', { 'text/plain': 'Apple\tRed\nBanana\tYellow' }, '- Apple\n  - Red\n- Banana\n  - Yellow'],
  ['a table with only its header filled in', { 'text/plain': 'Name\tQty\n \t ' }, '- Name\n  - Qty'],
  ['amounts as they are', { 'text/plain': '$1,200\n$2,500' }, '$1,200\n$2,500'],
  ['a list with a tab after each marker', { 'text/plain': '1.\tone\n2.\ttwo' }, '1. one\n2. two'],
  ['loose text with a line break before a list', { 'text/html': 'Hi<br>there<ul><li>one</li></ul>', 'text/plain': 'x' }, 'Hi\nthere\n- one'],
  ['a line break between blocks', { 'text/html': '<p>a</p><br><p>b</p>', 'text/plain': 'x' }, 'a\n\nb'],
  ['loose text with a line break after a block', { 'text/html': '<p>a</p>one<br>two', 'text/plain': 'x' }, 'a\none\ntwo'],
  ['code inside preformatted text', { 'text/html': '<pre>run <code>npm i</code> first</pre>', 'text/plain': 'x' }, '```\nrun npm i first\n```'],
  ['HTML with a table that has no cells', { 'text/html': '<p>Hello</p><table><tbody></tbody></table>', 'text/plain': 'x' }, 'Hello'],
  ['prices with a decimal comma', { 'text/plain': 'Pain 2,50 €\nLait 1,20 €' }, 'Pain 2,50 €\nLait 1,20 €'],
  [
    'an address with a line break in the source too',
    { 'text/html': '<p>12 Main St<br>\nParis<br>\nFrance</p>', 'text/plain': 'x' },
    '12 Main St\nParis\nFrance',
  ],
  [
    'two Word lists in a row',
    {
      'text/html': ['l0 level1 lfo1|1.|a', 'l0 level1 lfo1|2.|b', 'l1 level1 lfo2|1.|c']
        .map((item) => item.split('|'))
        .map(([list, marker, text]) => `<p style="mso-list:${list}"><span style="mso-list:Ignore">${marker}</span>${text}</p>`)
        .join(''),
      'text/plain': 'x',
    },
    '1. a\n2. b\n1. c',
  ],
  [
    'a Word outline',
    {
      'text/html': ['l0 level1 lfo1|2.|Terms', 'l0 level2 lfo1|2.1.|Payment', 'l0 level2 lfo1|2.2.|Delay']
        .map((item) => item.split('|'))
        .map(([list, marker, text]) => `<p style="mso-list:${list}"><span style="mso-list:Ignore">${marker}</span>${text}</p>`)
        .join(''),
      'text/plain': 'x',
    },
    '2. Terms\n   1. Payment\n   2. Delay',
  ],
  ['a checklist in a numbered list', { 'text/html': '<ol><li><label><input type="checkbox" checked> done</label></li></ol>', 'text/plain': 'x' }, '- [x] done'],
  [
    'highlighted code with a line break after each line',
    { 'text/html': '<pre><code><span style="display:block">a</span>\n<span style="display:block">b</span></code></pre>', 'text/plain': 'x' },
    '```\na\nb\n```',
  ],
  [
    'a table with a picture beside a name, and its caption',
    {
      'text/html':
        '<table><caption>People</caption><tr><th>Country</th><th>Pop</th></tr><tr><td><img width="20" src="https://x.com/f.png"> France</td><td>67M</td></tr></table>',
      'text/plain': 'x',
    },
    'People\n- France\n  - Pop: 67M',
  ],
  [
    'a table that lays out lists',
    { 'text/html': '<table><tr><td>One</td><td>Two</td></tr><tr><td><ul><li>a</li></ul></td><td>b</td></tr></table>', 'text/plain': 'x' },
    'One\nTwo\n- a\nb',
  ],
  [
    'numbered steps with a title',
    { 'text/html': '<ol><li><h3>Install</h3><p>Run it</p></li><li><h3>Go</h3><p>Do</p></li></ol>', 'text/plain': 'x' },
    '1. **Install**\nRun it\n2. **Go**\nDo',
  ],
  [
    'a checklist from TipTap',
    {
      'text/html':
        '<ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked><span></span></label><div><p>Done</p></div></li></ul>',
      'text/plain': 'x',
    },
    '- [x] Done',
  ],
  [
    'content from a page that sets a ProseMirror context',
    { 'text/html': '<p data-pm-slice="2 2 [&quot;bullet&quot;,{&quot;indent&quot;:2}]">x</p>', 'text/plain': 'x' },
    'x',
  ],
  [
    'a table under a title that spans it',
    { 'text/html': '<table><tr><th colspan="3">Q3 budget</th></tr><tr><td>Pens</td><td>4</td><td>12</td></tr></table>', 'text/plain': 'x' },
    '- Q3 budget\n- Pens\n  - 4\n  - 12',
  ],
  ['a list that goes on after code', { 'text/plain': '1. a\n   - b\n     ```\n     x\n     ```\n   - d' }, '1. a\n   - b\n     ```\n     x\n     ```\n   - d'],
  ['a query as it is', { 'text/plain': 'SELECT a,b\nFROM t,u' }, 'SELECT a,b\nFROM t,u'],
  ['a numbered line beside an indented bullet', { 'text/plain': '    - a\n    2) z' }, '- a\n2) z'],
  ['one line with a tab in it', { 'text/plain': 'Total\t5' }, 'Total\t5'],
  [
    'a table with photos',
    {
      'text/html':
        '<table><tr><th>Name</th><th>Price</th></tr><tr><td><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="200" height="200"> Chair</td><td>40</td></tr></table>',
      'text/plain': 'x',
    },
    'Name\nPrice\n![|200](data:image/gif;base64,R0lGODlhAQABAAAAACw=)\nChair\n40',
  ],
  [
    'the words of a button in a sentence',
    { 'text/html': '<div><pre>x</pre><p>press <button>OK</button></p></div>', 'text/plain': 'x' },
    '```\nx\n```\npress OK',
  ],
  ['a divider as text', { 'text/plain': 'Intro\n* * *\n- a' }, 'Intro\n\\* \\* \\*\n- a'],
  ['a list numbered from zero', { 'text/html': '<ol start="0"><li>a</li><li>b</li></ol>', 'text/plain': 'x' }, '0. a\n1. b'],
  [
    'a picture in a button',
    { 'text/html': '<p>a</p><button><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="200"></button><p>b</p>', 'text/plain': 'x' },
    'a\n![|200](data:image/gif;base64,R0lGODlhAQABAAAAACw=)\nb',
  ],
  ['a smaller heading with an asterisk', { 'text/plain': '## 2*3 rule' }, '**2\\*3 rule**'],
  ['a checklist whose first item has no bullet', { 'text/plain': '[ ] Trip\n  - [ ] Passport' }, '- [ ] Trip\n  - [ ] Passport'],
  [
    "a code block without its copy button's icon and name",
    { 'text/html': '<div><pre>x</pre><button><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="16">Copy</button></div>', 'text/plain': 'x' },
    '```\nx\n```',
  ],
  [
    'code in a list item',
    { 'text/html': '<ul><li>a<ol><li>b<pre><code>x</code></pre></li></ol></li><li>c<pre><code>y</code></pre></li></ul>', 'text/plain': 'x' },
    '- a\n  1. b\n     ```\n     x\n     ```\n- c\n  ```\n  y\n  ```',
  ],
  [
    'a Markdown table in a list',
    { 'text/plain': '- a\n\n  | A | B |\n  |---|---|\n  | x | y |\n\n  - child\n- b' },
    '- a\n\n  - x\n    - B: y\n\n  - child\n- b',
  ],
  ['words around an icon', { 'text/html': '<p>Done<img src="https://example.com/e.png" width="16"> next step</p>', 'text/plain': 'x' }, 'Done next step'],
  [
    'a numbered step that is only code',
    { 'text/html': '<ol><li>Install<ol><li><pre><code>npm i</code></pre></li></ol></li></ol>', 'text/plain': 'x' },
    '1. Install\n   1. \n      ```\n      npm i\n      ```',
  ],
  [
    'steps that start with code',
    { 'text/plain': '1. ```bash\n   npm i\n   ```\n2. Then **run** it:\n\n```js\nx\n```\nend' },
    '1. \n   ```bash\n   npm i\n   ```\n2. Then **run** it:\n\n```js\nx\n```\nend',
  ],
  ['a table a heading follows', { 'text/plain': '| a | b |\n|---|---|\n| 1 | 2 |\n## Next | part\n- x | y' }, '- 1\n  - b: 2\n**Next | part**\n- x | y'],
  [
    'code from VS Code',
    {
      'text/html':
        '<meta charset="utf-8"><div style="color:#000;font-family:Menlo, Monaco, monospace;white-space:pre;"><div><span>if (a) {</span></div><div><span>  b</span></div><br><div><span>    c()</span></div></div>',
      'text/plain': 'if (a) {\n  b\n\n    c()',
      'vscode-editor-data': '{"mode":"typescript"}',
    },
    '```\nif (a) {\n  b\n\n    c()\n```',
  ],
  [
    'lines that keep their white space',
    { 'text/html': '<div style="white-space:pre-wrap"><div>a</div><div>  b<br>  c</div></div>', 'text/plain': 'x' },
    'a\n  b\n  c',
  ],
  [
    'the words of a button in a line beside code',
    { 'text/html': '<div><div><pre>x</pre></div><div>Press <button>Save</button> to go</div></div>', 'text/plain': 'x' },
    '```\nx\n```\nPress Save to go',
  ],
  [
    'HTML source of an image no page can open, as it is',
    { 'text/plain': '<p><img src="/logo.png" alt="Logo"></p>' },
    '\\<p>\\<img src="/logo.png" alt="Logo">\\</p>',
  ],
  [
    'titled bullets',
    { 'text/html': '<ul><li><h3>Install</h3><p>Run it</p></li><li><h3>Go</h3></li></ul>', 'text/plain': 'x' },
    '- **Install**\nRun it\n- **Go**',
  ],
  [
    'prose from VS Code',
    {
      'text/html': '<div style="font-family:monospace;white-space:pre;"><div>Call the bank</div><div>Buy milk</div></div>',
      'text/plain': 'Call the bank\nBuy milk',
      'vscode-editor-data': '{"mode":"plaintext"}',
    },
    'Call the bank\nBuy milk',
  ],
  [
    'code with a language and one line marked as code',
    { 'text/html': '<pre class="language-js"><div>one</div><div><code>two</code></div></pre>', 'text/plain': 'x' },
    '```js\none\ntwo\n```',
  ],
  [
    'code with a copy button and one line marked as code',
    { 'text/html': '<pre><button>Copy</button><div>one</div><div><code>two</code></div></pre>', 'text/plain': 'x' },
    '```\none\ntwo\n```',
  ],
  [
    'code under a title bar with its language',
    { 'text/html': '<pre><div>bash<button>Copy</button></div><div><code class="language-bash">npm i</code></div></pre>', 'text/plain': 'x' },
    '```bash\nnpm i\n```',
  ],
  [
    'a sentence that ends with a button',
    { 'text/html': '<div><pre>x</pre><div>Press <button>Save</button></div></div>', 'text/plain': 'x' },
    '```\nx\n```\nPress Save',
  ],
  ['a title bar beside the code', { 'text/html': '<div><div>bash<button>Copy</button></div><pre>x</pre></div>', 'text/plain': 'x' }, 'bash\n```\nx\n```'],
  ['code with one line marked as code', { 'text/html': '<pre><div>one</div><div><code>two</code></div></pre>', 'text/plain': 'x' }, '```\none\ntwo\n```'],
  [
    'a table in a list item',
    { 'text/html': '<ul><li>k<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table></li></ul>', 'text/plain': 'x' },
    '- k\n  - 1\n    - B: 2',
  ],
  [
    'numbered lists from Slack',
    {
      'text/html':
        '<ol data-indent="0"><li data-stringify-indent="0">a</li></ol><ol data-indent="1"><li data-stringify-indent="1">s</li></ol><ol data-indent="0"><li data-stringify-indent="0">b</li></ol>',
      'text/plain': 'x',
    },
    '1. a\n   1. s\n2. b',
  ],
  ['HTML source with colours', { 'text/plain': '<h2 style="color: #fff" title="by @john">Hi</h2><p>x</p>' }, '**Hi**\nx'],
  ['cells with a gap above figures', { 'text/plain': 'Alice\tN/A\nBob\t3\nCarl\t4' }, '- Alice\n  - N/A\n- Bob\n  - 3\n- Carl\n  - 4'],
  [
    'a table with a list in a cell',
    {
      'text/html': '<table><tr><th>Name</th><th>Notes</th></tr><tr><td>A</td><td><ul><li>n1</li><li>n2</li></ul></td></tr></table>',
      'text/plain': 'x',
    },
    '- A\n  - Notes: n1 n2',
  ],
  ['cells that start with a row of words', { 'text/plain': 'Coffee\tlarge\nTea\t3\nMilk\t4' }, '- Coffee\n  - large\n- Tea\n  - 3\n- Milk\n  - 4'],
  ['figures under years', { 'text/plain': '2024\t2025\n1\t2\n3\t4' }, '- 2024\n  - 2025\n- 1\n  - 2\n- 3\n  - 4'],
  [
    'emphasis written as styles',
    {
      'text/html': '<div><span style="font-weight:700">To do:</span></div><div>1. Call</div><div>- later</div>',
      'text/plain': 'To do:\n1. Call\n- later',
    },
    '**To do:**\n1. Call\n\\- later',
  ],
  [
    'a to-do whose native box is hidden',
    { 'text/html': '<ul><li><label><input type="checkbox" class="sr-only" checked></label> Passport</li></ul>', 'text/plain': 'x' },
    '- [x] Passport',
  ],
  [
    'formats in cells',
    { 'text/html': '<table><tr><th>Item</th><th>Qty</th></tr><tr><td><i>a</i></td><td><b>1</b> kg</td></tr></table>', 'text/plain': 'x' },
    '- *a*\n  - Qty: **1** kg',
  ],
  ['code with a line separator in it', { 'text/html': '<pre>x\u2028y</pre>', 'text/plain': 'x' }, '```\nx\u2028y\n```'],
  [
    'items with a title before their text',
    { 'text/html': '<ul><li><div>Title</div><span>desc</span></li><li>b</li></ul>', 'text/plain': 'x' },
    '- Title desc\n- b',
  ],
  [
    'the source of a badge, as it is',
    { 'text/plain': '<p><img src="https://example.com/x.svg" height="20"></p>' },
    '\\<p>\\<img src="https://example.com/x.svg" height="20">\\</p>',
  ],
  [
    'numbers that start again after a bullet',
    {
      'text/html': '<ol><li data-indent="0">a</li><li data-indent="0">b</li></ol><ul><li data-indent="0">c</li></ul><ol><li data-indent="0">d</li></ol>',
      'text/plain': 'x',
    },
    '1. a\n2. b\n- c\n1. d',
  ],
  ['a to-do whose box is wrapped', { 'text/html': '<ul><li><span><input type="checkbox" checked></span>x</li></ul>', 'text/plain': 'x' }, '- [x] x'],
  [
    'code with a prompt before it',
    { 'text/html': '<pre><span>$ </span><code class="language-bash">npm i</code></pre>', 'text/plain': 'x' },
    '```bash\n$ npm i\n```',
  ],
  ['a bullet with a title before its text', { 'text/html': '<ul><li><h3>Fast</h3>Loads quickly</li></ul>', 'text/plain': 'x' }, '- **Fast** Loads quickly'],
  [
    'a step that names a checkbox',
    { 'text/html': '<ol><li>Open Settings</li><li>Tick <span><input type="checkbox"></span> Remember me</li></ol>', 'text/plain': 'x' },
    '1. Open Settings\n2. Tick Remember me',
  ],
  ['a loose to-do', { 'text/html': '<ul><li>\n<p>[ ] Call the bank</p>\n</li></ul>', 'text/plain': 'x' }, '- [ ] Call the bank'],
  ['a Word level no list has', { 'text/html': '<p style="mso-list:l0 level99999999999 lfo1">x</p>', 'text/plain': 'x' }, '- x'],
  [
    'a lettered Word outline',
    {
      'text/html': ['level1|a.|Scope', 'level2|i.|Detail', 'level1|b.|Price']
        .map((item) => item.split('|'))
        .map(([level, marker, text]) => `<p style="mso-list:l0 ${level} lfo1"><span style="mso-list:Ignore">${marker}</span>${text}</p>`)
        .join(''),
      'text/plain': 'x',
    },
    '1. Scope\n   1. Detail\n2. Price',
  ],
  ['names and values as data', { 'text/plain': 'Status\tOpen\nCount\t5' }, '- Status\n  - Open\n- Count\n  - 5'],
  ['a list with blank lines between its items', { 'text/plain': '- a\n\n  - b\n\n  - c' }, '- a\n\n  - b\n\n  - c'],
  ['the questions of a FAQ', { 'text/html': '<h3><button aria-expanded="true">Why?</button></h3><p>Because.</p>', 'text/plain': 'x' }, '**Why?**\nBecause.'],
  ['preformatted lines a line break ends', { 'text/html': '<pre>npm i<br>npm test</pre>', 'text/plain': 'x' }, '```\nnpm i\nnpm test\n```'],
  ['code whose lines are elements', { 'text/html': '<pre><code><div>a</div><div>b</div></code></pre>', 'text/plain': 'x' }, '```\na\nb\n```'],
  ['a line that starts with code in three backticks', { 'text/plain': '```npm i``` installs\n- a **b**' }, '```npm i``` installs\n- a **b**'],
  [
    'what another ProseMirror editor copied',
    {
      'text/html':
        '<p data-pm-slice="1 1 []">x</p><table><tr><td>Item</td><td>Qty</td></tr><tr><td>Pen</td><td>4</td></tr><tr><td>Ink</td><td>2</td></tr></table><ol><li><p>k</p></li></ol>',
      'text/plain': 'x',
    },
    'x\n- Pen\n  - Qty: 4\n- Ink\n  - Qty: 2\n1. k',
  ],
] as const)
  test(`pastes ${name}`, async ({ page, renderScenario }) => {
    await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
    await surface(page).click()
    await paste(page, data)
    await expect(page.locator('c2-notepad')).toHaveJSProperty('value', value)
  })

test('nested items keep their level when ticked, turned into a checklist, or moved with everything selected', async ({ page, renderScenario }) => {
  await renderScenario('<button>Before</button><c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const set = (value: string) => host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  await set('- a\n  - [ ] b')
  await surface(page).getByRole('checkbox').click()
  await expect(host).toHaveJSProperty('value', '- a\n  - [x] b')

  await set('- a\n  - b\n  - c')
  await surface(page).locator('p').first().click()
  // The item cannot move out: its nested ones stay, and focus goes to the previous control.
  await page.keyboard.press('Shift+Tab')
  await expect(host).toHaveJSProperty('value', '- a\n  - b\n  - c')
  await expect(surface(page)).not.toBeFocused()

  await surface(page).locator('p').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('ControlOrMeta+Shift+l')
  await expect(host).toHaveJSProperty('value', '- [ ] a\n  - [ ] b\n  - [ ] c')

  await set('- a\n- b\n- c')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '- a\n  - b\n  - c')

  await host.evaluate((element) => (element as HTMLElement).style.setProperty('--c2-notepad__item--indent', '40px'))
  await expect(surface(page).locator('p').last()).toHaveCSS('margin-left', '40px')

  // Siblings stay siblings when the first of them can go no deeper.
  await surface(page).locator('p').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '- a\n  - b\n  - c')

  // A number retyped keeps the items under it.
  await set('1. A\n  - sub\n    - deep')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Delete')
  await page.keyboard.type('2')
  await expect(host).toHaveJSProperty('value', '2. A\n   - sub\n     - deep')

  // Outside a list, the white space before a number is text.
  await set('see\n    1. x')
  expect(await surface(page).locator('p').nth(1).textContent()).toBe('    1. x')

  // Under a numbered line indented by four spaces, a bullet stays nested after an edit.
  await set('- a\n    1. n\n        - c')
  await surface(page).locator('p').last().click()
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await expect(host).toHaveJSProperty('value', '- a\n  1. n\n     - c!')
})

test('pasting a table with nothing in it leaves the notepad working', async ({ page, renderScenario }) => {
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  await surface(page).click()
  await paste(page, { 'text/markdown': '| | |\n|---|---|', 'text/html': '<p>x</p>', 'text/plain': 'x' })
  await paste(page, { 'text/plain': ' \t ' })
  await page.keyboard.type('after')
  await expect(surface(page)).toContainText('after')
  expect(errors).toEqual([])
})

test('Tab nests again after Escape and a click, and nested items paste and copy at their level', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="- a&#10;- b&#10;- c"></c2-notepad>')
  const host = page.locator('c2-notepad')
  // Escape, then a click in the list: Tab is the list's again.
  await surface(page).locator('p').nth(1).click()
  await page.keyboard.press('Escape')
  await surface(page).locator('p').nth(2).click()
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '- a\n- b\n  - c')

  // A list pasted on an empty nested item is nested there, and one copied from inside a list starts at the margin.
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await paste(page, { 'text/plain': '- x\n  - y' })
  await expect(host).toHaveJSProperty('value', '- a\n- b\n  - c\n  - x\n    - y')
  // What a notepad copied keeps its levels in its HTML: pasted beside its own copy, it is beside it.
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await paste(page, { 'text/html': '<ul data-c2-clipboard="notepad"><li data-indent="2" data-pm-slice="1 1 []">z</li></ul>', 'text/plain': 'z' })
  await expect(host).toHaveJSProperty('value', '- a\n- b\n  - c\n  - x\n    - y\n    - z')
  const copied = await surface(page).evaluate((element) => {
    const lines = element.querySelectorAll('p')
    ;(element.getRootNode() as ShadowRoot & { getSelection?: () => Selection }).getSelection?.()?.setBaseAndExtent(lines[3], 0, lines[4], 1)
    const clipboardData = new DataTransfer()
    return new Promise<string>((resolve) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true })
          // Firefox empties one given to the constructor.
          Object.defineProperty(event, 'clipboardData', { value: clipboardData })
          element.dispatchEvent(event)
          resolve(clipboardData.getData('text/plain'))
        }),
      ),
    )
  })
  expect(copied).toBe('- x\n  - y')
})

const FENCED = '```ts\nconst a = 1\n\n  - b **c** #d https://x.com\n```'

test('a code block reads, saves and shows its lines as they are', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const set = (value: string) => host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  const edit = async () => {
    await surface(page).locator('p').first().click()
    await page.keyboard.press('Home')
    await page.keyboard.type('!')
  }
  for (const code of [FENCED, '```ts title="a.ts" {1,3}\nx\n```', '~~~~a`b\n~~~\n~~~~', '```\n```', '````\n```\nx\n```\n````']) {
    await set(`a\n${code}\nb`)
    await expect(surface(page).locator('pre')).toHaveCount(1)
    await edit()
    await expect(host).toHaveJSProperty('value', `!a\n${code}\nb`)
  }
  // Nothing in it is formatted, and a fence nothing closes is text.
  await set(`a\n${FENCED}`)
  await expect(surface(page).locator('pre :is(a, strong, .hashtag)')).toHaveCount(0)
  await expect(host).toHaveJSProperty('text', 'a\nconst a = 1\n\n  - b **c** #d https://x.com')
  await edit()
  await expect(host).toHaveJSProperty('value', `!a\n${FENCED}`)
  await set('a\n```\n- b')
  await expect(surface(page).locator('pre')).toHaveCount(0)
  await edit()
  await set(await host.evaluate((element) => (element as HTMLElement & { value: string }).value + '\n```'))
  await expect(surface(page).locator('pre')).toHaveCount(0)
})

test('three backticks start a code block, which the keyboard writes in and leaves', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await page.keyboard.type('```js')
  await page.keyboard.press('Enter')
  await page.keyboard.type('if (a) {')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('- **b**')
  await expect(host).toHaveJSProperty('value', '```js\nif (a) {\n  - **b**\n```')
  await page.keyboard.press('Shift+Tab')
  await expect(host).toHaveJSProperty('value', '```js\nif (a) {\n- **b**\n```')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('after')
  await expect(host).toHaveJSProperty('value', '```js\nif (a) {\n- **b**\n```\nafter')

  await surface(page)
    .locator('pre')
    .click({ position: { x: 12, y: 8 } })
  await page.keyboard.press('ControlOrMeta+Enter')
  await page.keyboard.type('next')
  await expect(host).toHaveJSProperty('value', '```js\nif (a) {\n- **b**\n```\nnext\nafter')

  await surface(page)
    .locator('pre')
    .click({ position: { x: 12, y: 8 } })
  await caretAt(page)
  await page.keyboard.press('Backspace')
  await expect(host).toHaveJSProperty('value', 'if (a) {\n\\- \\*\\*b\\*\\*\nnext\nafter')
})

test('Tab indents the selected lines of code and keeps them selected, and Ctrl+Enter adds no empty line', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="```&#10;aa&#10;bb&#10;cc&#10;```"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).locator('pre').click()
  await selectCode(page, 0, 3)
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '```\n  aa\nbb\ncc\n```')
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '```\n    aa\nbb\ncc\n```')
  await page.keyboard.press('ControlOrMeta+Enter')
  await page.keyboard.type('x')
  await expect(host).toHaveJSProperty('value', '```\n    aa\nbb\ncc\n```\nx')

  // On an empty first line, the line below is left alone.
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = '```\n\n  foo\n```'))
  await surface(page).evaluate((element) => {
    const code = element.querySelector('pre code')!.firstChild!
    ;(element.getRootNode() as ShadowRoot & { getSelection?: () => Selection }).getSelection?.()?.setBaseAndExtent(code, 0, code, 0)
  })
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.type('a')
  await expect(host).toHaveJSProperty('value', '```\na\n  foo\n```')
})

test('code pasted in a code block stays text, and a line joined with code has no line break in it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="```&#10;x&#10;```"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).locator('pre').click()
  await page.keyboard.press('End')
  await paste(page, { 'text/plain': '## y\n- z', 'text/html': '<h2>y</h2><ul><li>z</li></ul>' })
  await expect(host).toHaveJSProperty('value', '```\nx## y\n- z\n```')

  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = 'ab\n```\none\ntwo\nthree\n```\nend'))
  await surface(page).evaluate((element) => {
    const code = element.querySelector('pre code')!.firstChild!
    ;(element.getRootNode() as ShadowRoot & { getSelection?: () => Selection })
      .getSelection?.()
      ?.setBaseAndExtent(element.querySelector('p')!.firstChild!, 1, code, 2)
  })
  await page.keyboard.press('Backspace')
  await expect(host).toHaveJSProperty('value', 'ae\ntwo\nthree\nend')
  await expect(surface(page).locator('p')).toHaveText(['ae', 'two', 'three', 'end'])
})

test('Delete above a code block keeps its lines apart', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="q&#10;```&#10;ab&#10;cd&#10;```&#10;z"></c2-notepad>')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('End')
  await page.keyboard.press('Delete')
  await expect(page.locator('c2-notepad')).toHaveJSProperty('value', 'qab\ncd\nz')

  // On an empty line, it takes that line away.
  await page.locator('c2-notepad').evaluate((element) => ((element as HTMLElement & { value: string }).value = 'q\n\n```ts\nab\n```'))
  await surface(page).locator('p').nth(1).click()
  await page.keyboard.press('Delete')
  await expect(page.locator('c2-notepad')).toHaveJSProperty('value', 'q\n```ts\nab\n```')
})

test('check-change counts the lines a code block takes in the value', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="```&#10;a&#10;b&#10;```&#10;- [ ] c"></c2-notepad>')
  const line = page
    .locator('c2-notepad')
    .evaluate(
      (element) =>
        new Promise<number>((resolve) =>
          element.addEventListener('check-change', (event) => resolve((event as CustomEvent<{ line: number }>).detail.line), { once: true }),
        ),
    )
  await surface(page).getByRole('checkbox').click()
  expect(await line).toBe(4)
})

test('a table pasted in a written line goes after it, whole', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="hello"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).click()
  await page.keyboard.press('End')
  await paste(page, { 'text/plain': 'Name,Qty\nBread,2\nMilk,1' })
  await expect(host).toHaveJSProperty('value', 'hello\n- Bread\n  - Qty: 2\n- Milk\n  - Qty: 1')
  await page.keyboard.type('!')
  await expect(host).toHaveJSProperty('value', 'hello\n- Bread\n  - Qty: 2\n- Milk\n  - Qty: 1!')
})

test('words copied from code join an empty line as text, and line breaks in code count for no character', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="```&#10;word&#10;```&#10;&#10;end"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).locator('p').first().click()
  await paste(page, { 'text/html': '<pre data-c2-clipboard="notepad" data-pm-slice="1 1 []"><code>word</code></pre>', 'text/plain': 'word' })
  await expect(host).toHaveJSProperty('value', '```\nword\n```\nword\nend')
  // From a page editor too.
  await paste(page, { 'text/html': '<pre data-pm-slice="1 1 []"><code>s</code></pre>', 'text/plain': 's' })
  await expect(host).toHaveJSProperty('value', '```\nword\n```\nwords\nend')

  await host.evaluate((element) => Object.assign(element, { value: '', maxLength: 6 }))
  await surface(page).click()
  await page.keyboard.type('```')
  await page.keyboard.press('Enter')
  await page.keyboard.type('ab')
  await page.keyboard.press('Enter')
  await page.keyboard.type('cd')
  await page.keyboard.press('Enter')
  await page.keyboard.type('efgh')
  await expect(host).toHaveJSProperty('value', '```\nab\ncd\nef\n```')
})

test('a pasted list replaces what is selected whole, numbered ones too, and undoing code leaves no line', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const set = (value: string) => host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  const list = { 'text/plain': '- a\n- b' }
  await set('old\ntwo')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await paste(page, list)
  await expect(host).toHaveJSProperty('value', '- a\n- b')

  await set('- one\n- two')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await expect(toolbar(page)).toBeVisible()
  await paste(page, list)
  await expect(host).toHaveJSProperty('value', '- a\n- b\n- two')

  const numbered = { 'text/html': '<ol><li>a</li><li>b</li></ol>', 'text/plain': 'x' }
  await set('one')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('End')
  await paste(page, numbered)
  await expect(host).toHaveJSProperty('value', 'one\n1. a\n2. b')
  await set('- p\n  - q')
  await surface(page).locator('p').last().click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await paste(page, numbered)
  await expect(host).toHaveJSProperty('value', '- p\n  - q\n  1. a\n  2. b')

  await set('one')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await paste(page, { 'text/plain': '```\nx\n```' })
  await expect(host).toHaveJSProperty('value', '```\nx\n```')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(host).toHaveJSProperty('value', 'one')

  // On an empty line between others, the caret ends after what was pasted.
  await set('top\n\nnext')
  await surface(page).locator('p').nth(1).click()
  await paste(page, numbered)
  await page.keyboard.type('!')
  await expect(host).toHaveJSProperty('value', 'top\n1. a\n2. b!\nnext')

  // Without formatting, numbered lines are as written.
  await set('- [ ] ')
  await surface(page).click()
  await page.keyboard.press('End')
  await page.keyboard.down('Shift')
  await paste(page, { 'text/plain': '1. foo' })
  await page.keyboard.up('Shift')
  await expect(host).toHaveJSProperty('value', '- [ ] 1. foo')
  await set('- [ ] ')
  await surface(page).click()
  await page.keyboard.press('End')
  await paste(page, { 'text/plain': '1. foo' })
  await expect(host).toHaveJSProperty('value', '- [ ] 1. foo')
})

test('a list pasted on a selected image takes its place alone', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const set = (value: string) => host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  const list = { 'text/plain': '- a\n- b' }
  // The first click in a page puts the caret in it.
  const select = async () => {
    await surface(page).getByText('text').click()
    await surface(page).locator('img').first().click()
    await expect(surface(page).locator('.is-selected')).toHaveCount(1)
  }
  // Over an image with another beside it.
  const image = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 80, height: 60 })
    return `![|80](${canvas.toDataURL()})`
  })
  await set(`${image}\n${image}\n\ntext`)
  await select()
  await paste(page, list)
  await expect(host).toHaveJSProperty('value', `- a\n- b\n${image}\n\ntext`)
  await set(`${image}\n\ntext`)
  await select()
  await paste(page, list)
  await expect(host).toHaveJSProperty('value', '- a\n- b\n\ntext')
})

test('the value nests items and code under the text of the item they are in, as other Markdown readers need', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const set = (value: string) => host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  const nested = '10. a\n    - b\n      1. c\n         - d\n    ```sh\n    x\n\n      y\n    ```\n11. e'
  // Saved with two spaces a level, it reads the same.
  for (const value of [nested, '10. a\n  - b\n    1. c\n      - d\n  ```sh\n  x\n\n    y\n  ```\n11. e']) {
    await set(value)
    await surface(page).locator('p').last().click()
    await page.keyboard.press('End')
    await page.keyboard.type('!')
    await expect(host).toHaveJSProperty('value', nested + '!')
  }

  // Numbered lines indented alike stay side by side, and one in bold still holds its items.
  for (const value of ['  1. foo\n  2. bar\nend', '    1. foo\n    2. bar\n    3. c\nend', '**1. Step**\n   - sub\nend', '- a\n  **1. b**\n     - c\nend']) {
    await set(value)
    await surface(page).locator('p').last().click()
    await page.keyboard.press('End')
    await page.keyboard.type('!')
    await expect(host).toHaveJSProperty('value', value + '!')
  }
  await set('  1. foo\n  2. bar')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '  1. foo\n  2. bar')

  // A nested numbered line gives its level to what is pasted in it and to the checklist item it becomes.
  await set('- a\n  1. b\n  2. c')
  await surface(page).locator('p', { hasText: 'b' }).click()
  await page.keyboard.press('End')
  await paste(page, { 'text/plain': '- x\n- y' })
  await expect(host).toHaveJSProperty('value', '- a\n  1. b\n  - x\n  - y\n  2. c')
  await surface(page).locator('p', { hasText: 'b' }).click()
  await page.keyboard.press('ControlOrMeta+Shift+l')
  await expect(host).toHaveJSProperty('value', '- a\n  - [ ] 1. b\n  - x\n  - y\n  2. c')

  // Code goes with the item it is in, at the deepest level too.
  await set('- a\n- b\n  ```\n  x\n  ```\n- c')
  await surface(page).locator('p', { hasText: 'b' }).click()
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '- a\n  - b\n    ```\n    x\n    ```\n- c')
  await page.keyboard.press('Shift+Tab')
  await expect(host).toHaveJSProperty('value', '- a\n- b\n  ```\n  x\n  ```\n- c')
  const deep = '- a\n  - b\n    - c\n      - d\n        ```\n        x\n        ```\nend'
  await set(deep)
  await surface(page).locator('p').last().click()
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await expect(host).toHaveJSProperty('value', deep + '!')

  // A numbered line moved out past an empty line leaves the page as its value reads.
  await set('- a\n  1. b\n\n     - c')
  await surface(page).locator('p', { hasText: 'b' }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(toolbar(page)).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(host).toHaveJSProperty('value', '- a\n1. b\n\n   - c')
  await expect(surface(page).locator('p', { hasText: 'c' })).toHaveAttribute('data-indent', '1')
})

test('a list pasted inside a title or a ticked item leaves one title and one tick', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  for (const [value, result, text = '- x\n- y'] of [
    ['# ab', '# a\n- x\n- y\nb'],
    ['- [x] ab', '- [x] a\n- x\n- y\n- [ ] b'],
    ['# ab', '# a\n```\nx\ny\n```\nb', '```\nx\ny\n```'],
    ['- [x] ab', '- [x] a\n```\nx\ny\n```\n- [ ] b', '```\nx\ny\n```'],
  ] as [string, string, string?][]) {
    await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
    await surface(page).click()
    await caretAt(page, 1)
    await paste(page, { 'text/plain': text })
    await expect(host).toHaveJSProperty('value', result)
  }
})

test('Escape in a list hands Tab back without closing the dialog around the notepad', async ({ page, renderScenario }) => {
  await renderScenario('<dialog><c2-notepad label="Notes" value="- item"></c2-notepad><button>Save</button></dialog>')
  const dialog = page.locator('dialog')
  await dialog.evaluate((element) => (element as HTMLDialogElement).showModal())
  await surface(page).locator('p').click()
  await page.keyboard.press('Tab')
  await expect(surface(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveJSProperty('open', true)
  await page.keyboard.press('Tab')
  await expect(surface(page)).not.toBeFocused()
})

test('a written line and a bullet that hold a fence stay what they are', async ({ page, renderScenario }) => {
  const value = '1. \\```\n- \\```\n```'
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value + '\nend')
  await surface(page).locator('p').last().click()
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await expect(surface(page).locator('pre')).toHaveCount(0)
  await expect(host).toHaveJSProperty('value', '1. \\```\n- \\```\n\\```\nend!')
})

test('Tab moves the selected lines, not the one the selection only reaches, and keeps them selected', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  for (const [value, once, line] of [
    ['- p\n- a\n- b\n- c', '- p\n  - a\n- b\n- c', 'a'],
    ['- p\n1. a\n1. b\n1. c', '- p\n  1. a\n1. b\n1. c', '1. a'],
  ]) {
    await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
    await surface(page).locator('p', { hasText: line }).click()
    await page.keyboard.press('Home')
    await page.keyboard.press('Shift+ArrowDown')
    await expect(toolbar(page)).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(host).toHaveJSProperty('value', once)
    await expect(toolbar(page)).toBeVisible()
    await page.keyboard.press('Shift+Tab')
    await expect(host).toHaveJSProperty('value', value)
  }
})

test('Tab nests an item under a numbered line typed with spaces before it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = 'x'))
  await surface(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('  1. Pack')
  await page.keyboard.press('Enter')
  await page.keyboard.type('- socks')
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '1. Pack\n   - socks')
})

test('lines of code dragged within a code block stay in it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="```&#10;aaa&#10;bbb&#10;ccc&#10;ddd&#10;```"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await surface(page).locator('pre').click()
  await selectCode(page, 0, 8)
  const at = (offset: number) =>
    surface(page).evaluate((element, position) => {
      const range = document.createRange()
      const code = element.querySelector('pre code')!.firstChild!
      range.setStart(code, position)
      range.setEnd(code, position + 1)
      const box = range.getBoundingClientRect()
      return { x: box.left + 1, y: box.top + box.height / 2 }
    }, offset)
  const [from, to] = [await at(1), await at(12)]
  await page.mouse.move(from.x + 2, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y - 3, { steps: 4 })
  await page.mouse.move(to.x, to.y)
  await page.mouse.up()
  await expect(host).toHaveJSProperty('value', '```\nccc\naaa\nbbb\nddd\n```')
})

test('an item whose numbered parent became text still moves out with Shift+Tab', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes" value="1. Pack&#10;   - x"></c2-notepad>')
  await surface(page).locator('p').first().click()
  await caretAt(page)
  for (let press = 0; press < 3; press++) await page.keyboard.press('Delete')
  await expect(page.locator('c2-notepad')).toHaveJSProperty('value', 'Pack\n- x')
  const item = surface(page).locator('p[data-bullet]')
  await expect(item).toHaveAttribute('data-indent', '1')
  // Once the page is left, it is drawn as it is saved.
  await surface(page).evaluate((element) => (element as HTMLElement).blur())
  await expect(item).not.toHaveAttribute('data-indent')

  await page.locator('c2-notepad').evaluate((element) => ((element as HTMLElement & { value: string }).value = '1. Pack\n   - x'))
  await surface(page).locator('p').first().click()
  await caretAt(page)
  for (let press = 0; press < 3; press++) await page.keyboard.press('Delete')
  await expect(item).toHaveAttribute('data-indent', '1')
  await item.click()
  await page.keyboard.press('Shift+Tab')
  await expect(item).not.toHaveAttribute('data-indent')
  await expect(surface(page)).toBeFocused()
})

test('Shift+Tab takes only the white space of a numbered line in no list', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = 'Steps:\n    1. Mix the flour\n    2. Bake'))
  await surface(page).locator('p').last().click()
  await page.keyboard.press('Shift+Tab')
  await expect(host).toHaveJSProperty('value', 'Steps:\n1. Mix the flour\n2. Bake')
})

test('formats of a selection that covers code are those of its text, and code with a no-break space before a fence stays whole', async ({
  page,
  renderScenario,
}) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const set = (value: string) => host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  await set('a\n```\nx\n```\nb')
  await surface(page).locator('p').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('ControlOrMeta+Shift+h')
  await expect(host).toHaveJSProperty('value', '==a==\n```\nx\n```\n==b==')
  await page.keyboard.press('ControlOrMeta+Shift+h')
  await expect(host).toHaveJSProperty('value', 'a\n```\nx\n```\nb')

  await set('```\na\n\u00a0```\nb\n```\nend')
  await expect(surface(page).locator('pre')).toHaveText('a\n\u00a0```\nb', { useInnerText: true })
})

test('Tab on a selection that ends in the code of an item takes the items under it along', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = '- x\n- a\n  ```\n  one\n  ```\n  - b'))
  await surface(page).locator('p', { hasText: 'a' }).click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+End')
  await page.keyboard.press('Tab')
  await expect(host).toHaveJSProperty('value', '- x\n  - a\n    ```\n    one\n    ```\n    - b')
})

test('code in a list and code with an odd fence are saved as they are', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  for (const [value, saved] of [
    ['- a\n  ```\n  x\u2028y\n  ```\nend', '- a\n  ```\n  x\u2028y\n  ```\nend!'],
    ['~~~ ~`\ncode\n~~~\nend', '~~~ ~`\ncode\n~~~\nend!'],
  ]) {
    await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
    await surface(page).locator('p').last().click()
    await page.keyboard.press('End')
    await page.keyboard.type('!')
    await expect(host).toHaveJSProperty('value', saved)
  }
})

for (const source of [
  '<div v-if="x">{{ y }}</div>',
  '<div class="a">\n  <c2-button>Go</c2-button>\n</div>',
  '<div>{% if a %}<p>x</p>{% endif %}</div>',
  '<li *ngFor="let a of b"><p>x</p></li>',
])
  test(`template code is kept as it is written: ${source.slice(0, 20)}`, async ({ page, renderScenario }) => {
    await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
    await surface(page).click()
    await paste(page, { 'text/plain': source })
    await expect.poll(() => page.locator('c2-notepad').evaluate((element) => (element as HTMLElement & { text: string }).text)).toBe(source)
  })

test('a further line or a picture in an item keeps what is nested after it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  for (const value of ['- a\n  text\n  - b\nend', '- a\n![x](data:image/gif;base64,R0lGODlhAQABAAAAACw=)\n  - b\nend']) {
    await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
    await surface(page).locator('p').last().click()
    await page.keyboard.press('End')
    await page.keyboard.type('!')
    await expect(host).toHaveJSProperty('value', value + '!')
  }
})

test('Shift+Enter starts a new line in code', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  await surface(page).click()
  await page.keyboard.type('```')
  await page.keyboard.press('Enter')
  await page.keyboard.type('a')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('b')
  await expect(page.locator('c2-notepad')).toHaveJSProperty('value', '```\na\nb\n```')
})

test('code moves out with the item it was in when that becomes text', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = '- a\n  ```\n  x\n  ```\ntext'))
  await expect(surface(page).locator('pre')).toHaveAttribute('data-indent', '1')
  await surface(page).locator('p').first().click()
  await caretAt(page)
  await page.keyboard.press('Backspace')
  await expect(host).toHaveJSProperty('value', 'a\n```\nx\n```\ntext')
  await expect(surface(page).locator('pre')).not.toHaveAttribute('data-indent')
})

test('Shift+Tab takes a tab off code, and Backspace below code goes into it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = '```\n\tx\n```\n**z**'))
  await surface(page).locator('pre').click()
  await page.keyboard.press('Shift+Tab')
  await expect(host).toHaveJSProperty('value', '```\nx\n```\n**z**')

  await surface(page).locator('p').click()
  await caretAt(page)
  await page.keyboard.press('Backspace')
  await page.keyboard.type('y')
  await expect(host).toHaveJSProperty('value', '```\nxy\n```\n**z**')
})

test('Delete at the end of code goes to the text below, which keeps its formats', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  for (const line of ['**end**', '- item']) {
    await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = `\`\`\`\nab\n\`\`\`\n${text}`), line)
    await surface(page).locator('pre').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Delete')
    await expect(host).toHaveJSProperty('value', `\`\`\`\nab\n\`\`\`\n${line}`)
  }
})

test('the empty lines a value ends with after code are kept', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  for (const end of ['', '\n', '\n\n']) {
    await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), 'a\n```\nx\n```' + end)
    await surface(page).locator('p').first().click()
    await page.keyboard.press('End')
    await page.keyboard.type('!')
    await expect(host).toHaveJSProperty('value', 'a!\n```\nx\n```' + end)
  }
})

test('code in an item that becomes text again keeps what is nested after it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const value = '- a\n  ```\n  x\n  y\n  ```\n  - b\n    - c'
  await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  await surface(page).locator('pre').click()
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.press('ArrowDown')
  await caretAt(page)
  await page.keyboard.press('Backspace')
  await expect(host).toHaveJSProperty('value', '- a\n  x\n  y\n  - b\n    - c')

  await host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  await surface(page).locator('p').first().click()
  await page.keyboard.press('End')
  await page.keyboard.press('Delete')
  await expect(host).toHaveJSProperty('value', '- ax\n  y\n  - b\n    - c')
})

test('items copied in the notepad take the level of the item they are pasted in', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const set = (value: string) => host.evaluate((element, text) => ((element as HTMLElement & { value: string }).value = text), value)
  await set('- a\n- b')
  await surface(page).locator('p').first().click()
  const whole = await copyAll(page)
  await expect(async () => {
    await surface(page).locator('p').first().click()
    await page.keyboard.press('Home')
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Shift+End')
    expect((await copySelected(page)).html).toMatch(/data-pm-slice="1 1[^]*b/)
  }).toPass()
  const copied = await copySelected(page)
  await set('- p\n  - q\n- z')
  await surface(page).locator('p', { hasText: 'q' }).click()
  await page.keyboard.press('End')
  await paste(page, { 'text/html': copied.html, 'text/plain': copied.text })
  await expect(host).toHaveJSProperty('value', '- p\n  - qa\n  - b\n- z')

  await set('- p\n  - q\n- z')
  await surface(page).locator('p', { hasText: 'q' }).click()
  await page.keyboard.press('End')
  await paste(page, { 'text/html': whole.html, 'text/plain': whole.text })
  await expect(host).toHaveJSProperty('value', '- p\n  - q\n  - a\n  - b\n- z')
})

test('a numbered line whose parent becomes text keeps what is nested in it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = '- a\n  1. n\n     - d\n     - e'))
  await surface(page).locator('p').first().click()
  await caretAt(page)
  await page.keyboard.press('Backspace')
  await expect(host).toHaveJSProperty('value', 'a\n1. n\n   - d\n   - e')
  await surface(page).evaluate((element) => (element as HTMLElement).blur())
  await expect(host).toHaveJSProperty('value', 'a\n1. n\n   - d\n   - e')
})

test('a list dropped in the page goes in whole', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  for (const [value, text, expected] of [
    ['', 'Item,Qty\nTea,2\nMilk,3', '- Tea\n  - Qty: 2\n- Milk\n  - Qty: 3'],
    ['hello', '- a\n  - b', 'hello\n- a\n  - b'],
  ]) {
    await host.evaluate((element, content) => ((element as HTMLElement & { value: string }).value = content), value)
    await surface(page).evaluate((element, content) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.setData('text/plain', content)
      const line = element.querySelector('p')!.getBoundingClientRect()
      const at = { clientX: line.right - 4, clientY: line.top + line.height / 2 }
      element.querySelector('p')!.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true, composed: true, ...at }))
    }, text)
    await expect(host).toHaveJSProperty('value', expected)
  }
})

test('an image at either end of pasted Markdown source stays', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  const image = '![a](data:image/gif;base64,R0lGODlhAQABAAAAACw=)'
  for (const text of [`${image}\ntext`, `text\n${image}`]) {
    await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = 'hello\nend'))
    await surface(page).locator('p').first().click()
    await page.keyboard.press('End')
    await paste(page, { 'text/markdown': text, 'text/html': '<div>x</div>', 'text/plain': text })
    await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { value: string }).value)).toContain(image)
  }
})

test('one Backspace in the indentation of a numbered line leaves the items after it where they are', async ({ page, renderScenario }) => {
  await renderScenario('<c2-notepad label="Notes"></c2-notepad>')
  const host = page.locator('c2-notepad')
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = '- a\n  1. b\n  - d'))
  const last = surface(page).locator('p').last()
  await surface(page).locator('p', { hasText: '1. b' }).click()
  await caretAt(page, 1)
  await page.keyboard.press('Backspace')
  await expect(surface(page).locator('p').nth(1)).toHaveText(/^ 1\. b$/, { useInnerText: false })
  await expect(host).toHaveJSProperty('value', '- a\n  1. b\n  - d')
  await surface(page).evaluate((element) => (element as HTMLElement).blur())
  await expect(last).toHaveAttribute('data-indent', '1')
})

test('Tab and Shift+Tab leave the text after a click in it', async ({ page, renderScenario, tab }) => {
  await renderScenario('<c2-notepad label="Notes" value="First line&#10;Second line"></c2-notepad>')
  await leavesAfterPress(page.getByRole('textbox', { name: 'Notes' }), page.getByText('Second line'), tab)
})
