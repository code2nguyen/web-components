import type { Page } from '@playwright/test'
import { test, expect, accessible } from '../../../../tests/component-fixture'
import type { TestSessionWarning } from './session-warning'
import type { LiveAnnouncer } from '@c2n/core/live-region.js'

// A session timeout warning built from `@c2n/core`'s `SessionTimeoutController` (a `c2-modal` with a `c2-countdown`),
// and the shared live region of `@c2n/core/live-region.js`. The host's session lasts 10 s and warns for the last 5.

type Page2 = Window & {
  announce: (text: string, options?: { politeness?: 'polite' | 'assertive'; clearAfter?: number }) => void
  clearAnnouncements: () => void
  LiveAnnouncer: typeof LiveAnnouncer
}

const NOW = new Date('2026-12-08T09:00:00Z')

async function renderWarning(page: Page, renderScenario: (html: string) => Promise<void>) {
  await page.clock.install({ time: NOW.getTime() - 1000 })
  await page.clock.pauseAt(NOW)
  await renderScenario('<test-session-warning style="--c2-modal--transition-duration: 0ms"></test-session-warning>')
  return page.locator('test-session-warning')
}

/** The texts the polite log of the shared region holds. */
const politeLog = (page: Page) => page.locator('[data-c2-live-region] [aria-live="polite"] > div')
const assertiveLog = (page: Page) => page.locator('[data-c2-live-region] [aria-live="assertive"] > div')

test('the warning opens before the session expires and counts down to it', async ({ page, renderScenario }) => {
  await renderWarning(page, renderScenario)
  const dialog = page.getByRole('alertdialog', { name: 'You will be signed out soon' })
  await expect(dialog).toBeHidden()

  await page.clock.runFor(5_000)
  await expect(dialog).toBeVisible()
  await expect(page.locator('c2-countdown')).toContainText('00:05')

  await page.clock.runFor(2_000)
  await expect(page.locator('c2-countdown')).toContainText('00:03')

  // axe waits on timers: let them run, with the clock the session reads held still.
  await page.clock.setFixedTime(NOW.getTime() + 7_000)
  await page.clock.resume()
  await accessible(page)
  await expect(dialog).toBeVisible()
})

test('Stay signed in closes the warning and starts the full timeout again', async ({ page, renderScenario }) => {
  const host = await renderWarning(page, renderScenario)
  await page.clock.runFor(6_000)
  const dialog = page.getByRole('alertdialog', { name: 'You will be signed out soon' })
  await expect(dialog).toBeVisible()

  // The actions are slotted into the dialog: they sit in the modal's light DOM.
  await page.getByRole('button', { name: 'Stay signed in' }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => host.evaluate((element: TestSessionWarning) => element.session.snapshot.remaining)).toBe(10_000)

  // Activity during the warning does not dismiss it: only the button does.
  await page.clock.runFor(5_000)
  await expect(dialog).toBeVisible()
  await page.mouse.click(5, 5)
  await page.keyboard.press('Shift')
  await expect(dialog).toBeVisible()
})

test('activity before the warning pushes it back', async ({ page, renderScenario }) => {
  await renderWarning(page, renderScenario)
  await page.clock.runFor(4_000)
  await page.keyboard.press('Shift')
  await page.clock.runFor(4_000)
  await expect(page.getByRole('alertdialog')).toBeHidden()
  await page.clock.runFor(1_500)
  await expect(page.getByRole('alertdialog', { name: 'You will be signed out soon' })).toBeVisible()
})

test('Sign out, or the time running out, ends the session and says so', async ({ page, renderScenario }) => {
  const host = await renderWarning(page, renderScenario)
  await page.clock.runFor(6_000)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('alertdialog')).toBeHidden()
  await expect(host.locator('#session-state')).toHaveText('You have been signed out')
  await page.clock.runFor(200)
  await expect(politeLog(page)).toHaveText(['You have been signed out'])

  // A new session that nobody touches runs out by itself.
  await host.evaluate((element: TestSessionWarning) => element.session.model.start())
  await expect(host.locator('#session-state')).toHaveText('')
  await page.clock.runFor(10_000)
  await expect(host.locator('#session-state')).toHaveText('You have been signed out')
  await expect.poll(() => host.evaluate((element: TestSessionWarning) => element.session.state)).toBe('expired')
})

test('the warning follows the page language', async ({ page, renderScenario }) => {
  await renderWarning(page, renderScenario)
  await page.evaluate(() => {
    const add = (window as unknown as { addMessages: (catalog: string, locale: string, messages: Record<string, string>) => void }).addMessages
    add('session-timeout', 'fr', { title: 'Vous allez être déconnecté', stay: 'Rester connecté', signOut: 'Se déconnecter' })
    document.documentElement.lang = 'fr'
  })
  await page.clock.runFor(6_000)
  const dialog = page.getByRole('alertdialog', { name: 'Vous allez être déconnecté' })
  await expect(dialog).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rester connecté' })).toBeVisible()
})

test('the controller shares a model made by another copy of @c2n/core instead of building one from its fields', async ({ page, renderScenario }) => {
  await renderScenario('<p>Shell</p>')
  const shared = await page.evaluate(() => {
    const { SessionTimeoutController } = window as unknown as { SessionTimeoutController: new (host: unknown, model: unknown) => { model: unknown } }
    const host = { addController() {}, removeController() {}, requestUpdate() {}, updateComplete: Promise.resolve(true) }
    // Another bundle's SessionTimeout: the same methods, a different class.
    const foreign = { timeout: 60_000, extend() {}, expire() {}, connect() {}, disconnect() {}, addEventListener() {}, removeEventListener() {} }
    return new SessionTimeoutController(host, foreign).model === foreign
  })
  expect(shared).toBe(true)
})

test.describe('live region', () => {
  test.beforeEach(async ({ page, renderScenario }) => {
    // Installed a second early: the installed clock runs until pauseAt, which cannot go back to NOW once it has passed.
    await page.clock.install({ time: NOW.getTime() - 1000 })
    await page.clock.pauseAt(NOW)
    await renderScenario('<p>Results</p>')
  })

  test('reads the last text of a burst once, in a hidden polite log', async ({ page }) => {
    await page.evaluate(() => {
      const { announce } = window as unknown as Page2
      announce('3 results')
      announce('2 results')
      announce('2 results')
    })
    const region = page.locator('[data-c2-live-region]')
    await expect(region).toHaveCount(1)
    await expect(politeLog(page)).toHaveCount(0)
    await page.clock.runFor(150)
    await expect(politeLog(page)).toHaveText(['2 results'])
    await expect(page.getByRole('log').first()).toHaveAttribute('aria-live', 'polite')
    // Hidden from sight, not from assistive technology.
    await expect(region).toHaveCSS('clip-path', 'inset(50%)')
    await expect(page.getByRole('log').first()).toHaveAccessibleName('')
    await expect(page.getByText('2 results')).toBeAttached()
  })

  test('the same text said again later is read again, and each one is cleared after a while', async ({ page }) => {
    const say = (text: string) => page.evaluate((value) => (window as unknown as Page2).announce(value), text)
    await say('Saved')
    await page.clock.runFor(1_000)
    await say('Saved')
    await page.clock.runFor(1_000)
    await expect(politeLog(page)).toHaveText(['Saved', 'Saved'])
    await page.clock.runFor(6_000)
    await expect(politeLog(page)).toHaveText(['Saved'])
    await page.clock.runFor(1_000)
    await expect(politeLog(page)).toHaveCount(0)
  })

  test('assertive text goes to its own log, apart from polite text', async ({ page }) => {
    await page.evaluate(() => {
      const { announce } = window as unknown as Page2
      announce('Upload failed', { politeness: 'assertive' })
      announce('1 file selected')
    })
    await page.clock.runFor(150)
    await expect(assertiveLog(page)).toHaveText(['Upload failed'])
    await expect(politeLog(page)).toHaveText(['1 file selected'])
    await page.evaluate(() => (window as unknown as Page2).clearAnnouncements())
    await expect(assertiveLog(page)).toHaveCount(0)
    await expect(politeLog(page)).toHaveCount(0)
  })

  test('empty text says nothing, and a removed region comes back', async ({ page }) => {
    await page.evaluate(() => (window as unknown as Page2).announce('   '))
    await expect(page.locator('[data-c2-live-region]')).toHaveCount(0)
    await page.evaluate(() => (window as unknown as Page2).announce('First'))
    await page.locator('[data-c2-live-region]').evaluate((region) => region.remove())
    await page.evaluate(() => (window as unknown as Page2).announce('Second'))
    await page.clock.runFor(150)
    await expect(page.locator('[data-c2-live-region]')).toHaveCount(1)
    await expect(politeLog(page)).toHaveText(['Second'])
  })

  test('an announcer of its own speaks inside the root it is given, such as an open modal', async ({ page }) => {
    await page.locator('main').evaluate((main) => {
      main.insertAdjacentHTML('beforeend', '<dialog id="d"><p>Editing</p></dialog>')
      const dialog = main.querySelector('dialog') as HTMLDialogElement
      dialog.showModal()
      const { LiveAnnouncer } = window as unknown as Page2
      new LiveAnnouncer({ root: dialog }).announce('Draft restored')
    })
    await page.clock.runFor(150)
    await expect(page.locator('dialog [data-c2-live-region] [aria-live="polite"] > div')).toHaveText('Draft restored')
    await expect(page.getByRole('dialog').getByRole('log').first()).toBeAttached()
  })

  test('an announcer whose root is off the page keeps one region in it', async ({ page }) => {
    const regions = await page.evaluate(() => {
      const root = document.createElement('div')
      const announcer = new (window as unknown as Page2).LiveAnnouncer({ root })
      announcer.announce('One')
      announcer.announce('Two')
      announcer.announce('Three')
      return root.querySelectorAll('[data-c2-live-region]').length
    })
    expect(regions).toBe(1)
  })

  test('a region the page moved keeps being used', async ({ page }) => {
    await page.evaluate(() => {
      const { LiveAnnouncer } = window as unknown as Page2
      const announcer = new LiveAnnouncer()
      announcer.announce('First')
      const holder = document.createElement('section')
      holder.id = 'holder'
      document.body.append(holder)
      holder.append(announcer.element as HTMLElement)
      announcer.announce('Second')
    })
    await page.clock.runFor(150)
    await expect(page.locator('[data-c2-live-region]')).toHaveCount(1)
    await expect(page.locator('#holder [aria-live="polite"] > div')).toHaveText(['Second'])
  })

  test('a document as the root puts the region in its body', async ({ page }) => {
    await page.evaluate(() => {
      const { LiveAnnouncer } = window as unknown as Page2
      new LiveAnnouncer({ root: document as unknown as Element }).announce('Ready')
    })
    await page.clock.runFor(150)
    await expect(page.locator('body > [data-c2-live-region] [aria-live="polite"] > div')).toHaveText(['Ready'])
  })

  test('text waiting while the region is removed lands a moment after the region is back', async ({ page }) => {
    await page.evaluate(() => (window as unknown as Page2).announce('Saved'))
    await page.locator('[data-c2-live-region]').evaluate((region) => region.remove())
    await page.clock.runFor(150)
    await expect(page.locator('[data-c2-live-region]')).toHaveCount(1)
    await expect(politeLog(page)).toHaveCount(0)
    await page.clock.runFor(150)
    await expect(politeLog(page)).toHaveText(['Saved'])
  })

  test('the region is built again when a router swaps the body', async ({ page }) => {
    await page.evaluate(() => (window as unknown as Page2).announce('Page one'))
    await page.clock.runFor(150)
    // What Turbo Drive or a client router does on navigation: a new <body> replaces the old one.
    await page.evaluate(() => document.body.replaceWith(document.createElement('body')))
    await page.evaluate(() => (window as unknown as Page2).announce('Saved'))
    await page.clock.runFor(150)
    await expect(page.locator('[data-c2-live-region]')).toHaveCount(1)
    await expect(politeLog(page)).toHaveText(['Saved'])
  })

  test('both politenesses wait for a region rebuilt while they were waiting', async ({ page }) => {
    await page.evaluate(() => {
      const { announce } = window as unknown as Page2
      announce('1 file selected')
      announce('Upload failed', { politeness: 'assertive' })
    })
    await page.evaluate(() => document.body.replaceWith(document.createElement('body')))
    await page.clock.runFor(150)
    await expect(assertiveLog(page)).toHaveCount(0)
    await page.clock.runFor(150)
    await expect(assertiveLog(page)).toHaveText(['Upload failed'])
    await expect(politeLog(page)).toHaveText(['1 file selected'])
  })

  test('a document without a body as the root says nothing rather than speak in another document', async ({ page }) => {
    const regions = await page.evaluate(() => {
      const other = document.implementation.createDocument('http://www.w3.org/2000/svg', 'svg')
      new (window as unknown as Page2).LiveAnnouncer({ root: other as unknown as Element }).announce('Elsewhere')
      return document.querySelectorAll('[data-c2-live-region]').length
    })
    expect(regions).toBe(0)
  })

  test('with no debounce delay, a new region is on the page a moment before its first text', async ({ page }) => {
    await page.evaluate(() => new (window as unknown as Page2).LiveAnnouncer({ delay: 0 }).announce('Saved'))
    await page.clock.runFor(10)
    await expect(politeLog(page)).toHaveCount(0)
    await page.clock.runFor(100)
    await expect(politeLog(page)).toHaveText(['Saved'])
  })

  test('the shared region lets go of a page a router dropped once its messages are cleared', async ({ page }) => {
    await page.evaluate(() => (window as unknown as Page2).announce('Page one'))
    await page.clock.runFor(150)
    await page.evaluate(() => document.body.replaceWith(document.createElement('body')))
    const held = () => page.evaluate(() => (window as unknown as { liveAnnouncer: () => { element?: Element } }).liveAnnouncer().element !== undefined)
    expect(await held()).toBe(true)
    await page.clock.runFor(7000)
    expect(await held()).toBe(false)
  })

  test('a root off the page keeps its one region after its messages are cleared', async ({ page }) => {
    await page.evaluate(() => {
      const root = document.createElement('div').attachShadow({ mode: 'open' })
      const announcer = new (window as unknown as Page2).LiveAnnouncer({ root, clearAfter: 10 })
      Object.assign(window, { offPage: { root, announcer } })
      announcer.announce('One')
    })
    await page.clock.runFor(400)
    await page.evaluate(() => (window as unknown as { offPage: { announcer: { announce: (text: string) => void } } }).offPage.announcer.announce('Two'))
    await page.clock.runFor(400)
    const regions = await page.evaluate(
      () => (window as unknown as { offPage: { root: ShadowRoot } }).offPage.root.querySelectorAll('[data-c2-live-region]').length,
    )
    expect(regions).toBe(1)
  })

  test('a newer text replaces one that waits for a rebuilt region', async ({ page }) => {
    await page.evaluate(() => (window as unknown as Page2).announce('3 results'))
    await page.locator('[data-c2-live-region]').evaluate((region) => region.remove())
    await page.clock.runFor(150)
    await page.evaluate(() => (window as unknown as Page2).announce('2 results'))
    await page.clock.runFor(500)
    await expect(politeLog(page)).toHaveText(['2 results'])
  })

  test('clearing drops text that waits for a rebuilt region', async ({ page }) => {
    await page.evaluate(() => (window as unknown as Page2).announce('Saved'))
    await page.locator('[data-c2-live-region]').evaluate((region) => region.remove())
    await page.clock.runFor(150)
    await page.evaluate(() => (window as unknown as Page2).clearAnnouncements())
    await page.clock.runFor(500)
    await expect(politeLog(page)).toHaveCount(0)
  })
})

test('the live region stays hidden under a Content-Security-Policy without inline styles', async ({ page, renderScenario }) => {
  // A bank's policy: style attributes are refused, so the region is hidden through the CSSOM instead.
  await page.route('**/modal/test/scenarios.html', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': "style-src 'self'" } })
  })
  await renderScenario('<p>Results</p>')
  await page.evaluate(() => (window as unknown as Page2).announce('3 results'))
  await expect(politeLog(page)).toHaveText(['3 results'])
  const box = await page.locator('[data-c2-live-region]').boundingBox()
  expect(box?.width).toBe(1)
  expect(box?.height).toBe(1)
})
