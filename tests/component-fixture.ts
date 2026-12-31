import { relative, dirname } from 'node:path'
import { expect as baseExpect, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { test as base } from './fixture'

export const test = base.extend<{ renderScenario: (html: string) => Promise<void>; browserErrors: void; expectedErrors: string[] }>({
  /**
   * The messages of errors a test causes on purpose: `expectedErrors.push('…')`. Any other error still fails the test.
   * Cancelling `unhandledrejection` in the page is not enough: Firefox reports some rejections without that event.
   */
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires an object pattern
  expectedErrors: async ({}, use) => {
    await use([])
  },
  browserErrors: [
    async ({ page, expectedErrors }, use) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await use()
      expect(
        // WebKit puts the name of the error before its message.
        errors.filter((message) => !expectedErrors.some((expected) => message === expected || message === `Error: ${expected}`)),
        'Uncaught errors in the component scenario',
      ).toEqual([])
    },
    { auto: true },
  ],
  renderScenario: async ({ page }, use, testInfo) => {
    await use(async (html) => {
      const directory = relative(testInfo.project.testDir, dirname(testInfo.file)).replaceAll('\\', '/')
      await page.goto(`/${directory}/scenarios.html`)
      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset.modulesReady === 'true' || document.querySelector('main')?.dataset.ready === 'true'))
        .toBe(true)
      await page.locator('main').evaluate(async (main, markup) => {
        main.innerHTML = markup
        const settle = async (root: Element | ShadowRoot): Promise<void> => {
          for (const element of root.querySelectorAll('*')) {
            if (element.localName.startsWith('c2-')) {
              await customElements.whenDefined(element.localName)
              await (element as Element & { updateComplete?: Promise<boolean> }).updateComplete
            }
            if (element.shadowRoot) await settle(element.shadowRoot)
          }
        }
        await settle(main)
      }, html)
    })
  },
})

/**
 * Has Playwright take over the page's file choosers from now on. Call it at the start of a test that waits for a
 * `filechooser` event: `waitForEvent` alone turns this on as it is called, and a key or click sent right after can open
 * the chooser first, whose event is then lost.
 */
export function interceptFileChoosers(page: Page): void {
  page.on('filechooser', () => {})
}

/**
 * Reads an ARIA value the way the accessibility tree resolves it: a host attribute (an author override) wins, then the
 * component's `ElementInternals`. Components state their own semantics through internals so they never write an
 * attribute a server did not render — which also means Playwright's `getByRole` and `toHaveAttribute` cannot see them.
 */
export async function hostAria(locator: Locator, attribute: string): Promise<string | null> {
  return locator.evaluate((element, name) => {
    if (element.hasAttribute(name)) return element.getAttribute(name)
    // An ARIA attribute name is one lowercase word while the property is camel-cased by word (`aria-posinset` is
    // `ariaPosInSet`), so match it case-insensitively against the properties ElementInternals actually has.
    const flat = name.replace(/-/g, '')
    const property = Object.keys(ElementInternals.prototype).find((key) => key.toLowerCase() === flat)
    const internals = (element as Element & { internals?: Record<string, unknown> }).internals
    const value = property ? internals?.[property] : undefined
    return typeof value === 'string' ? value : null
  }, attribute)
}

export const expect = baseExpect.extend({
  /** Retrying assertion on {@link hostAria}; `null` asserts the value is absent. */
  async toHaveHostAria(locator: Locator, attribute: string, expected: string | null, options?: { timeout?: number }) {
    let actual: string | null = null
    const poll = baseExpect.poll(async () => (actual = await hostAria(locator, attribute)), { timeout: options?.timeout ?? this.timeout })
    // `.not` polls for the value to go away rather than waiting out the timeout for it to appear.
    const matched = await (this.isNot ? poll.not : poll).toBe(expected).then(
      () => true,
      () => false,
    )
    return {
      pass: this.isNot ? !matched : matched,
      name: 'toHaveHostAria',
      expected,
      actual,
      message: () =>
        `${this.utils.matcherHint('toHaveHostAria', locator.toString(), attribute, { isNot: this.isNot })}\n\nExpected: ${this.isNot ? 'not ' : ''}${this.utils.printExpected(expected)}\nReceived: ${this.utils.printReceived(actual)}`,
    }
  },

  /**
   * Retrying assertion that the host matches `:state(<name>)`. Components expose their own state as ElementInternals
   * custom states rather than host attributes, which `toHaveAttribute` cannot see.
   */
  async toHaveState(locator: Locator, name: string, options?: { timeout?: number }) {
    const poll = baseExpect.poll(() => locator.evaluate((element, state) => element.matches(`:state(${state})`), name), {
      timeout: options?.timeout ?? this.timeout,
    })
    // `.not` polls for the state to go away rather than waiting out the timeout for it to appear.
    const matched = await (this.isNot ? poll.not : poll).toBe(true).then(
      () => true,
      () => false,
    )
    return {
      pass: this.isNot ? !matched : matched,
      name: 'toHaveState',
      message: () =>
        `${this.utils.matcherHint('toHaveState', locator.toString(), name, { isNot: this.isNot })}\n\nExpected the host ${this.isNot ? 'not ' : ''}to match :state(${name})`,
    }
  },
})

/**
 * Whether the page reports an Apple platform, as `isApplePlatform` in `@c2n/core/shortcut-helper.js` reads it: the
 * components' ⌘/Ctrl shortcuts and their labels follow it, and so does Playwright's `ControlOrMeta`.
 */
export async function isApple(page: Page): Promise<boolean> {
  return page.evaluate(() =>
    /mac|iphone|ipad|ipod/i.test((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform),
  )
}

export async function props(locator: Locator, values: Record<string, unknown>) {
  await locator.evaluate(async (element, data) => {
    Object.assign(element, data)
    await (element as Element & { updateComplete?: Promise<boolean> }).updateComplete
  }, values)
}

export async function watch(locator: Locator, name: string) {
  await locator.evaluate((element, eventName) => {
    const events: unknown[] = []
    element.setAttribute('data-events', '[]')
    element.addEventListener(eventName, (event) => {
      events.push(event instanceof CustomEvent ? event.detail : null)
      element.setAttribute('data-events', JSON.stringify(events))
    })
  }, name)
}

/**
 * Whether Web Audio runs in this browser: a fresh AudioContext that reaches `running` within a second. A browser on a
 * machine without an audio device (Firefox in CI) keeps every context suspended, so a stream it analyses reads as
 * silence; tests that need real audio skip there rather than fail. Call it after a click, so autoplay is no reason.
 */
export async function webAudioRuns(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const context = new AudioContext()
    await Promise.race([context.resume().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 1000))])
    const running = context.state === 'running'
    await context.close().catch(() => undefined)
    return running
  })
}

export async function accessible(page: Page) {
  // Audit the settled presentation, not an intermediate opacity transition.
  // Infinite loading animations are deliberately left running, and a paused one would never finish.
  await page.locator('*').evaluateAll(async (elements) => {
    await Promise.all(
      elements
        .flatMap((element) => element.getAnimations())
        .filter((animation) => animation.playState !== 'paused' && animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => {})),
    )
  })
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(result.violations).toEqual([])
}

export async function pointerClick(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Expected a visible pointer target')
  await locator.page().mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

/**
 * Clicks `pressed`, a part of the focusable `element` in a shadow root, and checks that Tab and Shift+Tab then lead where
 * they lead from that element, and not back to it: WebKit does that on its own (`installPressedFocus` in `@c2n/core`). The app must
 * hear of no focus that did not move.
 */
export async function leavesAfterPress(element: Locator, pressed: Locator, tab: (backward?: boolean) => Promise<void>) {
  const page = element.page()
  const press = () => pressed.click()
  await page.locator('main').evaluate((main) => {
    main.insertAdjacentHTML('afterbegin', '<button data-edge="before">Before</button>')
    main.insertAdjacentHTML('beforeend', '<button data-edge="after">After</button>')
  })
  /** Presses Tab, and gives whether the focus is still on the element, whether it is where it went before, and what the page heard. */
  const move = async (backward: boolean, first: boolean) => {
    await element.evaluate((from) => {
      const state = window as unknown as { heard: string[]; hear?: (event: Event) => void }
      if (!state.hear) {
        state.hear = (event) => state.heard.push(event.type)
        for (const type of ['focusin', 'focusout']) (from.getRootNode() as ShadowRoot).host.addEventListener(type, state.hear)
      }
      state.heard = []
    })
    await tab(backward)
    return element.evaluate((from, first) => {
      const state = window as unknown as { heard: string[]; reached?: Element | null }
      let active = document.activeElement
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
      const same = active === state.reached
      if (first) state.reached = active
      return { left: active !== from, same: first || same, heard: state.heard.join(' ') }
    }, first)
  }
  for (const backward of [false, true]) {
    const key = backward ? 'Shift+Tab' : 'Tab'
    // A click can select or scroll, so that the first one settles what the next ones see.
    await press()
    await page.locator('[data-edge="before"]').focus()
    await element.focus()
    const plain = await move(backward, true)
    expect(plain.left, `${key} leaves the focused element`).toBe(true)
    await press()
    await expect(element).toBeFocused()
    expect(await move(backward, false), `${key} after a click`).toEqual(plain)
  }
}

export async function slotPresenceMatrix(
  page: Page,
  renderScenario: (html: string) => Promise<void>,
  options: {
    markup: string
    host: string
    slot?: string
    assertPresent: (present: boolean) => Promise<void>
    text?: boolean
  },
) {
  const slot = options.slot ?? ''
  await renderScenario(options.markup)
  const host = page.locator(options.host)
  const probe = host.locator(':scope > [data-slot-presence-probe]')

  await options.assertPresent(true)
  await probe.evaluate((element) => element.remove())
  await options.assertPresent(false)

  if (options.text) {
    await host.evaluate((element) => element.append(document.createTextNode('   ')))
    await options.assertPresent(false)
    await host.evaluate((element) => {
      element.lastChild!.remove()
      element.append(document.createTextNode('Meaningful text'))
    })
    await options.assertPresent(true)
    await host.evaluate((element) => element.lastChild!.remove())
    await options.assertPresent(false)
  }

  await host.evaluate((element, name) => {
    const inserted = document.createElement('span')
    inserted.dataset.slotPresenceProbe = ''
    inserted.textContent = 'Inserted content'
    if (name) inserted.slot = name
    element.append(inserted)
  }, slot)
  await options.assertPresent(true)

  await host.locator(':scope > [data-slot-presence-probe]').evaluate((element) => {
    element.setAttribute('slot', 'unmatched-presence-slot')
  })
  await options.assertPresent(false)

  await host.locator(':scope > [data-slot-presence-probe]').evaluate((element, name) => {
    if (name) element.setAttribute('slot', name)
    else element.removeAttribute('slot')
  }, slot)
  await options.assertPresent(true)
}

// Stub the external clipboard boundary, not component behavior. Works in all engines
// without permissions dialogs or modifying the developer's real clipboard.
export async function clipboard(page: Page, fail = false) {
  await page.evaluate((reject) => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          if (reject) throw new Error('Clipboard denied')
          document.documentElement.dataset.clipboard = text
        },
      },
    })
  }, fail)
}

/**
 * The caret inside the focused element's shadow root, read the way the editors read it: `getComposedRanges` with that
 * root, and the root's own `getSelection()` only where composed ranges are missing (WebKit's lags behind script).
 * `before` is the text of the caret's own text node up to the caret, so an editor's widgets and other blocks never count.
 */
function caretState(): { before: string; selected: string } {
  let root: Document | ShadowRoot = document
  while (root.activeElement?.shadowRoot) root = root.activeElement.shadowRoot
  const selection = document.getSelection() as (Selection & { direction?: string }) | null
  if (!selection?.rangeCount) return { before: '', selected: '' }
  let start: { node: Node; offset: number }
  let end: { node: Node; offset: number }
  if (root instanceof ShadowRoot && typeof selection.getComposedRanges === 'function') {
    const range = selection.getComposedRanges({ shadowRoots: [root] })[0]
    if (!range) return { before: '', selected: '' }
    start = { node: range.startContainer, offset: range.startOffset }
    end = { node: range.endContainer, offset: range.endOffset }
  } else {
    const own = (root as unknown as { getSelection?: () => Selection | null }).getSelection?.() ?? selection
    const range = own?.rangeCount ? own.getRangeAt(0) : null
    if (!range) return { before: '', selected: '' }
    start = { node: range.startContainer, offset: range.startOffset }
    end = { node: range.endContainer, offset: range.endOffset }
  }
  const range = document.createRange()
  range.setStart(start.node, start.offset)
  range.setEnd(end.node, end.offset)
  // `before` is only read while the selection is collapsed, where the caret is the end.
  const before = end.node.nodeType === Node.TEXT_NODE ? end.node.textContent!.slice(0, end.offset) : (end.node.childNodes[end.offset - 1]?.textContent ?? '')
  return { before, selected: range.toString() }
}

/**
 * Selects `text`, the characters just before the caret, with real Shift+ArrowLeft presses. It first waits until the
 * editor holds that text just before the caret, because typing and End land asynchronously and, on a loaded runner,
 * presses sent straight after them start from an earlier caret. Wait for each selection change before the next press.
 *
 * 20ms after it gets the focus, ProseMirror writes its own selection back once, over a press whose `selectionchange` has
 * not reached it yet: that press is lost. A timer of the same delay set later runs after ProseMirror's, so once it has
 * fired that write is behind us, however slow the runner.
 */
export async function selectBack(page: Page, text: string) {
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 20)))
  await expect.poll(async () => (await page.evaluate(caretState)).before.endsWith(text)).toBe(true)
  for (let length = 1; length <= text.length; length++) {
    await page.keyboard.press('Shift+ArrowLeft')
    await expect.poll(async () => (await page.evaluate(caretState)).selected).toBe(text.slice(-length))
  }
}

/** Chrome's own accessibility tree: the only place a validity-derived `invalid` shows, since no DOM attribute carries it. */
export async function axInvalid(page: Page, role: string, name: string): Promise<string | undefined> {
  const session = await page.context().newCDPSession(page)
  let nodes: { role?: { value: string }; name?: { value: string }; properties?: { name: string; value: { value: unknown } }[] }[]
  try {
    ;({ nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: typeof nodes })
  } finally {
    await session.detach()
  }
  const node = nodes.find((candidate) => candidate.role?.value === role && candidate.name?.value === name)
  if (!node) throw new Error(`no ${role} "${name}" in the accessibility tree`)
  const invalid = node.properties?.find((property) => property.name === 'invalid')
  return invalid ? String(invalid.value.value) : undefined
}

/**
 * Safari on an iPhone enlarges the text of a block wider than the screen, unless `text-size-adjust` says not to
 * (`@c2n/sass/text-size`). No desktop engine does it, so this checks the property, where the engine has it at all;
 * `scripts/text-size-mixin.test.mjs` checks the prefixed name, the one iOS reads.
 */
export async function optsOutOfTextEnlargement(host: Locator) {
  const value = await host.evaluate((element) =>
    CSS.supports('text-size-adjust', '100%') ? getComputedStyle(element).getPropertyValue('text-size-adjust') : 'unsupported',
  )
  expect(['100%', 'unsupported']).toContain(value)
}

/**
 * How far the page goes when the wheel turns over `target`. The page is made longer than the window first. For a scroll
 * container with nothing to scroll the wheel belongs to the page.
 */
export async function wheelOver(page: Page, target: Locator, distance = 100): Promise<number> {
  await page.evaluate(() => {
    if (!document.querySelector('#page-below')) document.body.insertAdjacentHTML('beforeend', '<div id="page-below" style="height: 3000px"></div>')
    window.scrollTo(0, 0)
  })
  const { x, y, width, height } = (await target.boundingBox())!
  await page.mouse.move(0, 0)
  await page.mouse.move(x + width / 2, y + Math.min(height / 2, 200))
  await page.mouse.wheel(0, distance)
  // The end of a scroll that may never start has no event: two readings that agree, a while apart.
  let last = -1
  await expect
    .poll(
      async () => {
        const at = await page.evaluate(() => window.scrollY)
        const settled = at === last
        last = at
        return settled
      },
      { intervals: [300] },
    )
    .toBe(true)
  return last
}
