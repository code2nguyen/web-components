import { test, expect, accessible, watch } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
import type { SelectionToolbar } from '../src/selection-toolbar'

const host = (page: Page) => page.locator('c2-selection-toolbar')
const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Selection actions' })
const events = async (page: Page) => JSON.parse((await host(page).getAttribute('data-events'))!)

const SCENARIO = `<c2-selection-toolbar>
  <p id="text">The quick brown fox jumps over the lazy dog.</p>
  <button slot="toolbar" data-action="ask">Ask AI</button>
  <button slot="toolbar" data-action="comment">Comment</button>
</c2-selection-toolbar>
<p id="outside">Text outside the toolbar's content.</p>`

/** Selects `word` inside the paragraph with `id`, as a keyboard selection would. */
const select = (page: Page, id: string, word: string) =>
  page.evaluate(
    ({ id, word }) => {
      const node = document.getElementById(id)!.firstChild!
      const start = node.textContent!.indexOf(word)
      const range = document.createRange()
      range.setStart(node, start)
      range.setEnd(node, start + word.length)
      const selection = document.getSelection()!
      selection.removeAllRanges()
      selection.addRange(range)
    },
    { id, word },
  )

test('a selection inside the content shows the toolbar above it and fires selection-change', async ({ page, renderScenario }) => {
  // Room above the text, so the toolbar has no reason to flip below it.
  await renderScenario(`<div style="padding-top: 120px">${SCENARIO}</div>`)
  await watch(host(page), 'selection-change')
  await expect(toolbar(page)).toBeHidden()
  await select(page, 'text', 'brown fox')
  await expect(toolbar(page)).toBeVisible()
  expect(await events(page)).toEqual([{ text: 'brown fox' }])
  const [bar, word] = await Promise.all([
    toolbar(page).boundingBox(),
    page.evaluate(() => {
      const rect = document.getSelection()!.getRangeAt(0).getBoundingClientRect()
      return { top: rect.top }
    }),
  ])
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(word.top)
  expect(await host(page).evaluate((element: SelectionToolbar) => element.selection?.text)).toBe('brown fox')
  await accessible(page)
})

test('pressing a control keeps the selection and fires selection-action with its action', async ({ page, renderScenario }) => {
  await renderScenario(SCENARIO)
  await watch(host(page), 'selection-action')
  await select(page, 'text', 'lazy dog')
  await page.getByRole('button', { name: 'Comment' }).click()
  expect(await events(page)).toEqual([{ action: 'comment', text: 'lazy dog' }])
  expect(await page.evaluate(() => document.getSelection()!.toString())).toBe('lazy dog')
  await expect(toolbar(page)).toBeVisible()
})

test('it hides when the selection collapses or is outside the content, and stays hidden below minlength', async ({ page, renderScenario }) => {
  await renderScenario(SCENARIO.replace('<c2-selection-toolbar>', '<c2-selection-toolbar minlength="5">'))
  await expect(host(page)).toHaveJSProperty('minLength', 5)
  await watch(host(page), 'toggle')
  await select(page, 'text', 'quick')
  await expect(toolbar(page)).toBeVisible()
  await page.evaluate(() => document.getSelection()!.collapseToStart())
  await expect(toolbar(page)).toBeHidden()
  await select(page, 'outside', 'Text outside')
  await page.waitForTimeout(400)
  await expect(toolbar(page)).toBeHidden()
  expect(await events(page)).toEqual([{ open: true }, { open: false }])
  await host(page).evaluate((element: SelectionToolbar) => (element.minLength = 10))
  await select(page, 'text', 'quick')
  await page.waitForTimeout(400)
  await expect(toolbar(page)).toBeHidden()
})

test('a mouse selection shows it on pointer up', async ({ page, renderScenario }) => {
  await renderScenario(SCENARIO)
  const box = (await page.locator('#text').boundingBox())!
  await page.mouse.move(box.x + 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 })
  await expect(toolbar(page)).toBeHidden()
  await page.mouse.up()
  await expect(toolbar(page)).toBeVisible()
})

test('Alt+F10 moves focus into the toolbar; the arrows move between controls; Escape returns focus and hides it', async ({ page, renderScenario }) => {
  await renderScenario(`<button id="before">Before</button>${SCENARIO}`)
  await page.locator('#before').focus()
  await select(page, 'text', 'jumps')
  await expect(toolbar(page)).toBeVisible()
  await expect(host(page).locator('[role="status"]')).toHaveText('Actions available, press Alt+F10')
  await page.keyboard.press('Alt+F10')
  await expect(page.getByRole('button', { name: 'Ask AI' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Comment' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Ask AI' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(toolbar(page)).toBeHidden()
  await expect(page.locator('#before')).toBeFocused()
})

test('disabled never shows; text follows the language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${SCENARIO.replace('<c2-selection-toolbar>', '<c2-selection-toolbar disabled>')}</div>`)
  await select(page, 'text', 'fox')
  await page.waitForTimeout(400)
  await expect(page.getByRole('toolbar')).toBeHidden()
  await host(page).evaluate((element: SelectionToolbar) => (element.disabled = false))
  await select(page, 'text', 'brown')
  await expect(page.getByRole('toolbar', { name: 'Actions sur la sélection' })).toBeVisible()
})

test('a selection across two paragraphs shows it; one in a form field does not; disabling hides it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-selection-toolbar>
    <p id="one">First paragraph.</p>
    <p id="two">Second paragraph.</p>
    <textarea id="field">Text in a field</textarea>
    <button slot="toolbar">Comment</button>
  </c2-selection-toolbar>`)
  await page.evaluate(() => {
    const range = document.createRange()
    range.setStart(document.getElementById('one')!.firstChild!, 6)
    range.setEnd(document.getElementById('two')!.firstChild!, 6)
    document.getSelection()!.removeAllRanges()
    document.getSelection()!.addRange(range)
  })
  await expect(toolbar(page)).toBeVisible()
  await host(page).evaluate((element: SelectionToolbar) => (element.disabled = true))
  await expect(toolbar(page)).toBeHidden()
  await host(page).evaluate((element: SelectionToolbar) => (element.disabled = false))
  await page.locator('#field').focus()
  await page.locator('#field').evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(0, 4))
  await page.waitForTimeout(400)
  await expect(toolbar(page)).toBeHidden()
})

const PROMPT = `<div style="padding-top: 160px"><c2-selection-toolbar>
  <p id="text">The quick brown fox jumps over the lazy dog.</p>
  <button slot="toolbar" data-prompt>Ask AI</button>
  <button slot="toolbar" data-action="comment">Comment</button>
  <input slot="prompt" aria-label="Instruction" value="Make it shorter" />
  <button slot="prompt" data-action="improve">Improve</button>
</c2-selection-toolbar></div>`

const prompt = (page: Page, name = 'Ask about the selection') => page.getByRole('dialog', { name })

/** The panel sits above the anchor and spans it horizontally (it is wider, and shifted to stay on screen). */
const above = (panel: { x: number; y: number; width: number; height: number }, anchor: { left: number; right: number; top: number }) => {
  expect(panel.y + panel.height).toBeLessThanOrEqual(anchor.top)
  expect(panel.x).toBeLessThanOrEqual(anchor.left)
  expect(panel.x + panel.width).toBeGreaterThanOrEqual(anchor.right)
}

const rangeRect = (page: Page) =>
  host(page).evaluate((element: SelectionToolbar) => {
    const { left, right, top } = element.selection!.range.getBoundingClientRect()
    return { left, right, top, text: element.selection!.text }
  })

test('a data-prompt control turns the toolbar into a prompt at the same anchor, which keeps the selection until Escape', async ({ page, renderScenario }) => {
  await renderScenario(`<button id="before">Before</button>${PROMPT}`)
  await page.locator('#before').focus()
  await watch(host(page), 'toggle')
  await select(page, 'text', 'brown fox')
  await expect(toolbar(page)).toBeVisible()
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await expect(prompt(page)).toBeVisible()
  expect(await host(page).evaluate((element: SelectionToolbar) => element.prompting)).toBe(true)
  // The component writes no attribute on its host.
  await expect(host(page)).not.toHaveAttribute('prompting')
  await expect(page.getByRole('button', { name: 'Comment' })).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toBeFocused()
  above((await prompt(page).boundingBox())!, await rangeRect(page))
  // Typing and moving the caret in the field neither hides the prompt nor moves focus out of the field.
  await page.keyboard.press('End')
  await page.keyboard.type(' please')
  await page.keyboard.press('ArrowLeft')
  await page.waitForTimeout(400)
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toBeFocused()
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toHaveValue('Make it shorter please')
  await expect(prompt(page)).toBeVisible()
  expect(await host(page).evaluate((element: SelectionToolbar) => element.selection?.text)).toBe('brown fox')
  await accessible(page)
  await page.keyboard.press('Escape')
  await expect(prompt(page)).toBeHidden()
  await expect(page.locator('#before')).toBeFocused()
  expect(await host(page).evaluate((element: SelectionToolbar) => element.prompting)).toBe(false)
  expect(await events(page)).toEqual([{ open: true }, { open: false }])
})

test('the result slot shows once filled; its actions fire selection-action with the frozen text, and the app closes it', async ({ page, renderScenario }) => {
  await renderScenario(PROMPT)
  await watch(host(page), 'selection-action')
  await select(page, 'text', 'lazy dog')
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await expect(prompt(page)).toBeVisible()
  await expect(host(page).locator('[part="result"]')).toBeHidden()
  await page.getByRole('button', { name: 'Improve' }).click()
  await host(page).evaluate((element: SelectionToolbar) => {
    const answer = Object.assign(document.createElement('p'), { slot: 'result', id: 'answer', textContent: 'sleepy hound' })
    const replace = Object.assign(document.createElement('button'), { slot: 'result', textContent: 'Replace' })
    replace.dataset.action = 'replace'
    element.append(answer, replace)
    element.addEventListener('selection-action', (event) => {
      if (event.detail.action !== 'replace') return
      const range = element.selection!.range
      range.deleteContents()
      range.insertNode(document.createTextNode(answer.textContent!))
      element.prompting = false
    })
  })
  await expect(page.locator('#answer')).toBeVisible()
  await page.getByRole('button', { name: 'Replace' }).click()
  expect(await events(page)).toEqual([
    { action: 'improve', text: 'lazy dog' },
    { action: 'replace', text: 'lazy dog' },
  ])
  await expect(prompt(page)).toBeHidden()
  await expect(page.locator('#text')).toHaveText('The quick brown fox jumps over the sleepy hound.')
})

test('prompting with a caret anchors to the caret, and with no selection to the content; disabled never prompts', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="padding-top: 160px"><c2-selection-toolbar>
    <div id="editor" contenteditable="true">Write here and ask for help.</div>
    <input slot="prompt" aria-label="Instruction" />
  </c2-selection-toolbar></div>`)
  await page.locator('#editor').focus()
  await page.evaluate(() => document.getSelection()!.collapse(document.getElementById('editor')!.firstChild!, 10))
  await host(page).evaluate((element: SelectionToolbar) => (element.prompting = true))
  await expect(prompt(page)).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toBeFocused()
  const caret = await rangeRect(page)
  expect(caret.text).toBe('')
  above((await prompt(page).boundingBox())!, caret)
  await page.keyboard.press('Escape')
  await expect(prompt(page)).toBeHidden()
  await expect(page.locator('#editor')).toBeFocused()

  await page.locator('#editor').evaluate((editor) => editor.blur())
  await page.evaluate(() => document.getSelection()!.removeAllRanges())
  await host(page).evaluate((element: SelectionToolbar) => (element.prompting = true))
  await expect(prompt(page)).toBeVisible()
  const content = (await host(page).boundingBox())!
  const middle = content.x + content.width / 2
  above((await prompt(page).boundingBox())!, { left: middle, right: middle, top: content.y })
  expect(await host(page).evaluate((element: SelectionToolbar) => element.selection)).toBeNull()
  await host(page).evaluate((element: SelectionToolbar) => (element.disabled = true))
  await expect(prompt(page)).toBeHidden()
  await host(page).evaluate((element: SelectionToolbar) => (element.prompting = true))
  await page.waitForTimeout(100)
  await expect(prompt(page)).toBeHidden()
  expect(await host(page).evaluate((element: SelectionToolbar) => element.prompting)).toBe(false)
})

test('Alt+F10 then Enter on a data-prompt control opens the prompt from the keyboard; its name follows the language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${PROMPT}</div>`)
  await select(page, 'text', 'jumps')
  await expect(page.getByRole('toolbar', { name: 'Actions sur la sélection' })).toBeVisible()
  await page.keyboard.press('Alt+F10')
  await expect(page.getByRole('button', { name: 'Ask AI' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(prompt(page, 'Demander à propos de la sélection')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Improve' })).toBeFocused()
})

test('in the prompt, Escape during an IME composition stays, and Alt+F10 keeps where focus returns to', async ({ page, renderScenario }) => {
  await renderScenario(`<button id="before">Before</button>${PROMPT}`)
  await page.locator('#before').focus()
  await select(page, 'text', 'lazy')
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toBeFocused()
  await page
    .getByRole('textbox', { name: 'Instruction' })
    .evaluate((field) => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, composed: true })))
  await expect(prompt(page)).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Alt+F10')
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(prompt(page)).toBeHidden()
  await expect(page.locator('#before')).toBeFocused()
})

test('a caret survives focus moving to a form-associated control in the content before prompting', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="padding-top: 160px"><c2-selection-toolbar>
    <div id="editor" contenteditable="true">Write here and ask for help.</div>
    <fa-control aria-label="Ask AI at the caret" role="button"></fa-control>
    <input slot="prompt" aria-label="Instruction" />
  </c2-selection-toolbar></div>`)
  await page.evaluate(() =>
    customElements.define(
      'fa-control',
      // Like c2-button: form-associated, with its focusable button in its shadow root.
      class extends HTMLElement {
        static formAssociated = true
        connectedCallback() {
          this.attachShadow({ mode: 'open', delegatesFocus: true }).append(Object.assign(document.createElement('button'), { textContent: 'Ask' }))
        }
      },
    ),
  )
  await page.locator('#editor').focus()
  await page.evaluate(() => document.getSelection()!.collapse(document.getElementById('editor')!.firstChild!, 5))
  await page.locator('fa-control').focus()
  await host(page).evaluate((element: SelectionToolbar) => (element.prompting = true))
  await expect(prompt(page)).toBeVisible()
  const caret = await rangeRect(page)
  expect(caret.text).toBe('')
  above((await prompt(page).boundingBox())!, caret)
})

/** A component that draws its text in an open shadow root, as `c2-text-annotator` does. */
const SHADOW_SCENARIO = (composed: boolean) => `<div style="padding-top: 120px"><c2-selection-toolbar ${composed ? 'composed' : ''}>
  <shadow-text></shadow-text>
  <button slot="toolbar" data-action="tag">Tag</button>
</c2-selection-toolbar></div>`

const defineShadowText = (page: Page) =>
  page.evaluate(() => {
    if (customElements.get('shadow-text')) return
    customElements.define(
      'shadow-text',
      class extends HTMLElement {
        constructor() {
          super()
          const paragraph = document.createElement('p')
          paragraph.id = 'inner'
          paragraph.textContent = 'The quick brown fox jumps over the lazy dog.'
          this.attachShadow({ mode: 'open' }).append(paragraph)
        }
      },
    )
  })

/** Selects `word` in the shadow root of `shadow-text`, as a mouse selection there would. */
const selectInShadow = (page: Page, word: string) =>
  page.evaluate((word) => {
    const node = document.querySelector('shadow-text')!.shadowRoot!.getElementById('inner')!.firstChild!
    const start = node.textContent!.indexOf(word)
    document.getSelection()!.setBaseAndExtent(node, start, node, start + word.length)
  }, word)

test('composed shows the toolbar for a selection inside a shadow root of its content', async ({ page, renderScenario }) => {
  await renderScenario(SHADOW_SCENARIO(true))
  await defineShadowText(page)
  await watch(host(page), 'selection-action')
  await selectInShadow(page, 'brown fox')
  await expect(toolbar(page)).toBeVisible()
  expect(await host(page).evaluate((element: SelectionToolbar) => element.selection?.text)).toBe('brown fox')
  const [bar, word] = await Promise.all([
    toolbar(page).boundingBox(),
    page.evaluate(() => {
      const node = document.querySelector('shadow-text')!.shadowRoot!.getElementById('inner')!.firstChild!
      const range = document.createRange()
      range.setStart(node, 10)
      range.setEnd(node, 19)
      return range.getBoundingClientRect().top
    }),
  ])
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(word)
  await page.getByRole('button', { name: 'Tag' }).click()
  expect(await events(page)).toEqual([{ action: 'tag', text: 'brown fox' }])
  // Collapsing the selection hides it again.
  await page.evaluate(() => document.getSelection()!.collapseToStart())
  await expect(toolbar(page)).toBeHidden()
})

test('without composed, a selection inside a shadow root of the content is left to that component', async ({ page, renderScenario }) => {
  await renderScenario(SHADOW_SCENARIO(false))
  await defineShadowText(page)
  await selectInShadow(page, 'brown fox')
  await page.waitForTimeout(500)
  await expect(toolbar(page)).toBeHidden()
})

test('composed reads a selection bounded by the shadow root itself, and works with the toolbar inside a shadow root', async ({ page, renderScenario }) => {
  await renderScenario(SHADOW_SCENARIO(true))
  await defineShadowText(page)
  // Select All in the component: the range's containers are the shadow root.
  await page.evaluate(() => {
    const root = document.querySelector('shadow-text')!.shadowRoot!
    document.getSelection()!.setBaseAndExtent(root, 0, root, root.childNodes.length)
  })
  await expect(toolbar(page)).toBeVisible()
  expect(await host(page).evaluate((element: SelectionToolbar) => element.selection?.text)).toBe('The quick brown fox jumps over the lazy dog.')

  // The same toolbar, moved into an app's shadow root.
  await page.evaluate(() => {
    const toolbarElement = document.querySelector('c2-selection-toolbar')!
    const app = document.createElement('div')
    app.style.paddingTop = '120px'
    document.body.append(app)
    app.attachShadow({ mode: 'open' }).append(toolbarElement)
    document.getSelection()!.removeAllRanges()
  })
  const inShadow = page.locator('div >> c2-selection-toolbar')
  await expect(inShadow.getByRole('toolbar')).toBeHidden()
  await page.evaluate(() => {
    const app = [...document.body.querySelectorAll('div')].find((element) => element.shadowRoot)!
    const node = app.shadowRoot!.querySelector('shadow-text')!.shadowRoot!.getElementById('inner')!.firstChild!
    document.getSelection()!.setBaseAndExtent(node, 4, node, 9)
  })
  await expect(inShadow.getByRole('toolbar')).toBeVisible()
  expect(await inShadow.evaluate((element: SelectionToolbar) => element.selection?.text)).toBe('quick')
})

test('composed also works where getComposedRanges takes the shadow roots as arguments', async ({ page, renderScenario, browserName }) => {
  // Only WebKit reports a selection in a shadow root as a caret, the case that calls getComposedRanges.
  test.skip(browserName !== 'webkit', 'Chromium and Firefox report the selection itself')
  await renderScenario(SHADOW_SCENARIO(true))
  await defineShadowText(page)
  await page.evaluate(() => {
    // The older signature: shadow roots as arguments; an options object is rejected.
    const original = Selection.prototype.getComposedRanges
    Selection.prototype.getComposedRanges = function (this: Selection, ...roots: unknown[]) {
      if (roots.some((root) => !(root instanceof ShadowRoot))) throw new TypeError('not a ShadowRoot')
      return original.call(this, { shadowRoots: roots as ShadowRoot[] })
    } as typeof original
  })
  await selectInShadow(page, 'brown fox')
  await expect(toolbar(page)).toBeVisible()
  expect(await host(page).evaluate((element: SelectionToolbar) => element.selection?.text)).toBe('brown fox')
})

test('inside a shadow root, the toolbar still leaves text selected in a field of its content to the field', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="app"></div>`)
  await page.evaluate(() => {
    const root = document.getElementById('app')!.attachShadow({ mode: 'open' })
    const toolbar = document.createElement('c2-selection-toolbar')
    toolbar.setAttribute('composed', '')
    const input = document.createElement('input')
    input.value = 'The quick brown fox'
    const button = document.createElement('button')
    button.slot = 'toolbar'
    button.textContent = 'Ask AI'
    toolbar.append(input, button)
    root.append(toolbar)
  })
  const input = page.locator('#app input')
  await input.focus()
  await input.evaluate((element: HTMLInputElement) => element.setSelectionRange(4, 15))
  await page.waitForTimeout(500)
  await expect(page.locator('#app c2-selection-toolbar').getByRole('toolbar')).toBeHidden()
})

test('a toolbar inside a shadow root opens for its own content without composed, and its arrow keys and Escape work', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="app" style="padding-top: 120px"></div>`)
  await page.evaluate(() => {
    const root = document.getElementById('app')!.attachShadow({ mode: 'open' })
    const toolbar = document.createElement('c2-selection-toolbar')
    const paragraph = document.createElement('p')
    paragraph.id = 'text'
    paragraph.textContent = 'The quick brown fox jumps over the lazy dog.'
    toolbar.append(paragraph)
    for (const name of ['One', 'Two', 'Three']) {
      const button = document.createElement('button')
      button.slot = 'toolbar'
      button.textContent = name
      toolbar.append(button)
    }
    root.append(toolbar)
  })
  await page.evaluate(() => {
    const node = document.getElementById('app')!.shadowRoot!.getElementById('text')!.firstChild!
    document.getSelection()!.setBaseAndExtent(node, 4, node, 9)
  })
  const bar = page.locator('#app c2-selection-toolbar').getByRole('toolbar')
  await expect(bar).toBeVisible()
  await page.keyboard.press('Alt+F10')
  await expect(page.getByRole('button', { name: 'One' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Two' })).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('button', { name: 'One' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(bar).toBeHidden()
})

/** Whether the ground of the text is tinted blue, on a page of black on white: its most frequent colour, since the edges of the letters can be coloured. */
async function tinted(page: Page, id: string, word: string) {
  const clip = await page.evaluate(
    ({ id, word }) => {
      const find = (root: Document | ShadowRoot): Element | null =>
        root.querySelector(`#${id}`) ??
        [...root.querySelectorAll('*')].reduce<Element | null>((found, { shadowRoot }) => found ?? (shadowRoot && find(shadowRoot)), null)
      const node = find(document)!.firstChild!
      const range = document.createRange()
      range.setStart(node, node.textContent!.indexOf(word))
      range.setEnd(node, node.textContent!.indexOf(word) + word.length)
      const { x, y, width, height } = range.getBoundingClientRect()
      return { x, y, width, height }
    },
    { id, word },
  )
  const shot = (await page.screenshot({ clip })).toString('base64')
  return page.evaluate(async (source) => {
    const image = new Image()
    image.src = `data:image/png;base64,${source}`
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    const colours = new Map<string, number>()
    for (let index = 0; index < data.length; index += 4) {
      const colour = data.slice(index, index + 3).join()
      colours.set(colour, (colours.get(colour) ?? 0) + 1)
    }
    const [red, , blue] = [...colours]
      .sort((a, b) => b[1] - a[1])[0][0]
      .split(',')
      .map(Number)
    return blue - red > 20
  }, shot)
}

test('the selected text stays marked while the prompt is open, and only then', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="padding-top: 200px">${PROMPT}</div>`)
  expect(await tinted(page, 'text', 'brown fox')).toBe(false)
  await select(page, 'text', 'brown fox')
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toBeFocused()
  // The browser's own selection is gone from the text: what is left is the mark.
  await page.evaluate(() => document.getSelection()!.removeAllRanges())
  expect(await tinted(page, 'text', 'brown fox')).toBe(true)
  expect(await tinted(page, 'text', 'jumps over')).toBe(false)
  await page.addStyleTag({ content: 'c2-selection-toolbar { --c2-selection-toolbar__selection--background-color: transparent }' })
  expect(await tinted(page, 'text', 'brown fox')).toBe(false)
  await page.evaluate(() => document.querySelector('style:last-of-type')!.remove())
  await page.getByRole('textbox', { name: 'Instruction' }).focus()
  await page.keyboard.press('Escape')
  await expect(prompt(page)).toBeHidden()
  expect(await tinted(page, 'text', 'brown fox')).toBe(false)
})

test('it marks text inside a shadow root too, and removing the toolbar removes the mark', async ({ page, renderScenario }) => {
  await renderScenario('<div style="padding-top: 200px"><div id="host"></div></div>')
  await page.locator('#host').evaluate((element, markup) => (element.attachShadow({ mode: 'open' }).innerHTML = markup), PROMPT)
  await page.evaluate(() => {
    const node = document.getElementById('host')!.shadowRoot!.getElementById('text')!.firstChild!
    const start = node.textContent!.indexOf('brown fox')
    document.getSelection()!.setBaseAndExtent(node, start, node, start + 9)
  })
  await page.getByRole('button', { name: 'Ask AI' }).click()
  await expect(page.getByRole('textbox', { name: 'Instruction' })).toBeFocused()
  await page.evaluate(() => document.getSelection()!.removeAllRanges())
  expect(await tinted(page, 'text', 'brown fox')).toBe(true)
  const marks = () => page.evaluate(() => CSS.highlights.get('c2-selection-toolbar')?.size)
  expect(await marks()).toBe(1)
  await host(page).evaluate((element) => element.remove())
  expect(await marks()).toBe(0)
})
