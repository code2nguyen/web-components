/**
 * The "Layout and access" row of the Blocks plan (docs/planning/BLOCKS-AND-INTERACTIONS.md#verification), for every block:
 * axe at 360px and desktop width in both themes, at rest and after a failure, a keyboard-only walk with a visible focus,
 * and the main action by touch. It is the one suite of the site that runs in Firefox and WebKit too.
 */
import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'
import { test } from '../../../tests/fixture'
import { blocks } from '../src/blocks/catalog'

type BlockId = (typeof blocks)[number]['id']
type Press = (target: Locator) => Promise<void>

interface Scenario {
  /** Brings the block to the state that is the hardest to follow without seeing it: a failure, or its last step. */
  act(block: Locator, press: Press): Promise<void>
  /** What a screen reader is told about it, in a live region. A block whose actions cannot fail has none. */
  announced?: RegExp
  /** Shows what the block keeps folded until its task succeeds. */
  unfold?(block: Locator): Promise<void>
}

const failNext = (block: Locator, press: Press) => press(block.getByRole('switch', { name: /^Fail next/ }))

const scenarios: Record<BlockId, Scenario> = {
  'notification-settings': {
    async act(block, press) {
      await failNext(block, press)
      await press(block.getByRole('switch', { name: /Weekly digest/ }))
      await press(block.getByRole('button', { name: 'Save', exact: true }))
    },
    announced: /Could not save\. Try again\./,
  },
  'validated-signup': {
    async act(block, press) {
      await failNext(block, press)
      await block.getByRole('textbox', { name: /Full name/ }).fill('Sam Rivera')
      await block.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
      await block.getByRole('textbox', { name: 'Company' }).fill('Northwind')
      await block.locator('c2-password-field input').fill('demo password only')
      await press(block.getByRole('button', { name: 'Create account' }))
    },
    announced: /Check your connection/,
  },
  login: {
    async act(block, press) {
      await block.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
      await block.locator('c2-password-field input').fill('wrong')
      await press(block.getByRole('button', { name: 'Log in', exact: true }))
    },
    announced: /don’t match/,
  },
  'account-security': {
    async act(block, press) {
      await failNext(block, press)
      await press(block.getByRole('button', { name: 'Log out Safari on iPhone' }))
    },
    announced: /Couldn’t log out Safari on iPhone/,
  },
  chat: {
    async act(block, press) {
      await failNext(block, press)
      await block.getByRole('textbox', { name: 'Message' }).fill('See you at 3')
      await press(block.getByRole('button', { name: 'Send message' }))
    },
    announced: /Not sent/,
  },
  'broker-chatroom': {
    async act(block, press) {
      await failNext(block, press)
      await block.getByRole('textbox', { name: 'Message', exact: true }).fill('See you at 3')
      await press(block.getByRole('button', { name: 'Send message' }))
      await expect(block.getByRole('button', { name: 'Try again' })).toBeVisible()
    },
    announced: /Not sent/,
  },
  'agent-workspace': {
    async act(block, press) {
      await block.getByRole('textbox', { name: 'Message to release assistant' }).fill('Fail')
      await press(block.getByRole('button', { name: 'Send' }))
    },
    announced: /could not be prepared/,
    async unfold(block) {
      await block.getByRole('textbox', { name: 'Message to release assistant' }).fill('Prepare a release brief')
      await block.getByRole('button', { name: 'Send' }).click()
      await block.getByRole('button', { name: 'Publish', exact: true }).click()
      await expect(block.getByText('Published the release brief')).toBeVisible()
      await block.locator('.agent-tool').last().click()
      // A phone shows the brief over the conversation.
      await block.locator('.agent-file').click()
      await block.locator('c2-citation-list').getByText('Used 3 sources').click()
      await expect(block.getByText('REL-21', { exact: true })).toBeVisible()
    },
  },
  'chart-from-table': {
    async act(block, press) {
      await press(block.locator('c2-table .row--body[data-row-key="1"]').getByRole('checkbox'))
      await press(block.getByRole('button', { name: 'Chart records' }))
      // The menu moves the focus to its current choice a moment after it opens. Choosing earlier than that loses the focus to it.
      await expect(block.locator('c2-list-item[value="filtered"]')).toBeFocused()
      await press(block.locator('c2-list-item[value="selected"]'))
    },
    announced: /^1 record$/,
  },
  'code-walkthrough': {
    async act(block, press) {
      // A phone has no list of steps: each step is followed by its own lines.
      const step = block.getByRole('link').last()
      if (!(await step.isVisible())) return
      await press(step)
      await expect(step).toHaveAttribute('aria-current', 'true')
    },
  },
}

/** Opens a block's page with its preview hydrated. Fails the test on an uncaught error. */
async function open(page: Page, id: BlockId): Promise<Locator> {
  page.on('pageerror', (error) => expect.soft(error, 'uncaught error').toBeUndefined())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`./blocks/${id}/`)
  const block = page.locator('#block-preview')
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0)
  await expect(page.locator('[data-filename]').first()).toBeAttached()
  return block
}

/** WCAG A and AA, plus the heading levels, which decide how a screen reader user moves through the page. */
async function expectAccessible(page: Page, state: string, { contrast = true } = {}) {
  const { violations } = await new AxeBuilder({ page })
    .include('main')
    .options({
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      rules: { 'heading-order': { enabled: true }, 'color-contrast': { enabled: contrast } },
    })
    .analyze()
  const found = violations.flatMap(({ id, nodes }) => nodes.map(({ target, failureSummary }) => `${id} ${target.flat().join(' ')}: ${failureSummary}`))
  expect.soft(found, `${state}: axe`).toEqual([])
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${state}: horizontal overflow`).toBeLessThanOrEqual(0)
}

async function expectAnnounced(block: Locator, { announced }: Scenario) {
  if (announced) await expect(block.getByRole('status').or(block.getByRole('alert')).filter({ hasText: announced }).first()).toBeAttached()
}

declare global {
  interface Window {
    /** The control that has the focus, inside whatever shadow root, and those that had it before. */
    focusedControl?: HTMLElement
    visitedControls?: Set<Element>
  }
}

/** Records the focused control as visited, and where a focus ring around it would be drawn. */
async function readFocus(page: Page) {
  return page.evaluate(() => {
    let active = document.activeElement as HTMLElement
    const inside = !!active.closest('#block-preview')
    while (active.shadowRoot?.activeElement) active = active.shadowRoot.activeElement as HTMLElement
    window.focusedControl = active
    ;(window.visitedControls ??= new Set()).add(active)
    if (inside) active.scrollIntoView({ block: 'nearest' })
    const box = active.getBoundingClientRect()
    const [left, top] = [Math.max(0, box.left - 12), Math.max(0, box.top - 12)]
    const clip = { x: left, y: top, width: Math.min(innerWidth, box.right + 12) - left, height: Math.min(innerHeight, box.bottom + 12) - top }
    const root = active.getRootNode()
    const host = root instanceof ShadowRoot ? `${root.host.localName} ` : ''
    return { inside, clip, name: `${host}${active.localName} ${active.getAttribute('aria-label') ?? active.textContent!.trim().slice(0, 40)}` }
  })
}

/** The enabled controls of the block that are in the Tab order and never had the focus. */
async function unreached(page: Page) {
  return page.evaluate(() => {
    const found: string[] = []
    const visit = (root: ParentNode) => {
      for (const element of root.querySelectorAll<HTMLElement>('*')) {
        // A host with `tabindex="-1"`, such as the other radios of a group, takes what is inside it out of the Tab order.
        if (element.shadowRoot && element.getAttribute('tabindex') !== '-1') visit(element.shadowRoot)
        if (!element.matches('a[href], button, input, select, textarea, [tabindex="0"], [contenteditable="true"]')) continue
        if (element.shadowRoot || element.tabIndex < 0 || element.matches(':disabled') || !element.checkVisibility({ visibilityProperty: true })) continue
        if (!window.visitedControls!.has(element)) found.push(element.outerHTML.slice(0, 160))
      }
    }
    visit(document.querySelector('#block-preview')!)
    return found
  })
}

for (const { id } of blocks) {
  const scenario = scenarios[id]
  for (const theme of ['light', 'dark'])
    for (const width of [360, 1280])
      test(`${id} is accessible in the ${theme} theme at ${width}px, also after a failure`, async ({ page, browserName }) => {
        // Three scans of the whole page.
        test.slow()
        await page.addInitScript((value) => localStorage.setItem('c2n-theme', value), theme)
        await page.setViewportSize({ width, height: 900 })
        const block = await open(page, id)
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        await expectAccessible(page, 'at rest')
        await scenario.act(block, (target) => target.click())
        await expectAnnounced(block, scenario)
        await expectAccessible(page, 'after its action')
        if (scenario.unfold) {
          await scenario.unfold(block)
          await expectAccessible(page, 'unfolded')
        }
        await page.getByRole('radio', { name: 'Source' }).click()
        await expect(page.locator('[data-source]:visible pre.shiki .line span').first()).toBeAttached()
        // Shown a moment ago, the code is measured in the next frame: one that scrolls is then a Tab stop. By its id: in
        // WebKit, Playwright takes the files of the other tabs for visible too.
        const unreachable = page.locator('#block-file-0 [part=body]:not([tabindex])')
        await expect.poll(() => unreachable.evaluateAll((all) => all.some((body) => body.scrollHeight > body.clientHeight + 1))).toBe(false)
        // The colours of the code are the same in every browser, and WebKit takes half a minute to measure thousands of them.
        await expectAccessible(page, 'source', { contrast: browserName === 'chromium' })
      })

  test(`${id} works with the keyboard alone, with a visible focus`, async ({ page, tab }) => {
    // One small screenshot with and one without the focus, for each control.
    test.slow()
    const block = await open(page, id)
    await page.getByRole('button', { name: 'AI Prompt' }).focus()
    const unseen: string[] = []
    let entered = false
    for (let i = 0; i < 80; i++) {
      await tab()
      const stop = await readFocus(page)
      if (!stop.inside) {
        if (entered) break
        continue
      }
      entered = true
      // Transitions are finished for the picture. WebKit can still paint the change a frame late, hence the second look.
      const picture = () => page.screenshot({ clip: stop.clip, animations: 'disabled' })
      let visible = false
      for (let look = 0; look < 2 && !visible; look++) {
        const focused = await picture()
        await page.evaluate(() => window.focusedControl!.blur())
        visible = !focused.equals(await picture())
        await page.evaluate(() => window.focusedControl!.focus())
      }
      if (!visible) unseen.push(stop.name)
    }
    expect(entered, 'Tab reaches the block').toBe(true)
    expect(unseen, 'controls that look the same with and without the focus').toEqual([])
    expect(await unreached(page), 'controls Tab never reached').toEqual([])

    await scenario.act(block, async (target) => {
      await target.focus()
      await page.keyboard.press((await target.evaluate((element) => element.localName)) === 'a' ? 'Enter' : 'Space')
    })
    await expectAnnounced(block, scenario)
    expect((await readFocus(page)).inside, 'the focus stays in the block').toBe(true)
  })

  test(`${id} works by touch on a phone`, async ({ browser, browserName, baseURL }) => {
    const context = await browser.newContext({ baseURL, hasTouch: true, viewport: { width: 360, height: 780 } })
    const page = await context.newPage()
    const block = await open(page, id)
    // Playwright's Firefox (155) sends neither touch events nor a click for a tap on text slotted straight into a shadow
    // tree, even in a plain `<button><slot></slot></button>`. There, tap the control beside its text.
    await scenario.act(block, async (target) => {
      const box = browserName === 'firefox' ? await target.boundingBox() : null
      await target.tap(box ? { position: { x: 4, y: box.height / 2 } } : {})
    })
    await expectAnnounced(block, scenario)
    await context.close()
  })
}
