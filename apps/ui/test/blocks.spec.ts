import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { Command } from '@c2n/components/command'
import type { Table } from '@c2n/components/table'
import { blocks, targets, type BlockSource } from '../src/blocks/catalog'

const path = './blocks/notification-settings/'

test('Preview and Source share the available width and keep a change', async ({ page }) => {
  await page.goto(path)
  const workspace = page.locator('[data-block-workspace]')
  const preview = page.locator('[data-notification-preview]')
  const source = page.locator('#block-file')
  const digest = preview.getByRole('switch', { name: /Weekly digest/ })
  const previewView = page.getByRole('radio', { name: 'Preview' })
  const sourceView = page.getByRole('radio', { name: 'Source' })
  await expect(previewView).toBeChecked()
  await expect(source).toBeHidden()
  await expect(page.locator('[data-defaults]')).toBeHidden()
  await digest.press('Space')
  const width = (await workspace.boundingBox())!.width
  expect((await preview.boundingBox())!.width).toBeCloseTo(width)
  await previewView.press('ArrowRight')
  await expect(sourceView).toBeChecked()
  await expect(preview).toBeHidden()
  await expect(source).toBeVisible()
  expect((await source.boundingBox())!.width).toBeCloseTo(width)
  await source.locator('c2-tab[label="Markup"]').press('ArrowRight')
  await expect(source.locator('[data-source]:visible pre code')).toContainText('digest: false')
  await previewView.click()
  await expect(digest).toBeChecked()
})

test('Notification settings: each change is saved at once, and says so beside its switch', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  const digest = settings.locator('.setting').nth(2)
  const height = (await settings.boundingBox())!.height
  await digest.getByRole('switch').press('Space')
  await expect(digest.locator('.note')).toHaveText('Saved')
  await expect(settings.locator('.note')).toHaveCount(1)
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: saved.')
  await expect(digest.getByRole('switch')).toBeFocused()
  await expect(digest.locator('.note')).toHaveCount(0)
  expect((await settings.boundingBox())!.height).toBe(height)
  await expect(settings.getByRole('switch', { name: 'Weekly digest' })).toBeChecked()
})

test('Notification settings: the signal does not abort a request that ended', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  const aborts = await settings.evaluateHandle((element) => {
    const aborts: string[] = []
    const wait = window.setTimeout.bind(window)
    Object.assign(window, { setTimeout: (run: () => void, ms: number) => wait(run, ms / 50) })
    Object.assign(element, { onSave: async (_: object, signal: AbortSignal) => signal.addEventListener('abort', () => aborts.push('aborted')) })
    return aborts
  })
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: saved.')
  await page.waitForTimeout(600)
  expect(await aborts.jsonValue()).toEqual([])
})

test('Notification settings: one request runs at a time, and the last choice goes last', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  const calls = await settings.evaluateHandle((element) => {
    const calls: { values: Record<string, boolean>; finish(error?: string): void }[] = []
    const onSave = (values: Record<string, boolean>) =>
      new Promise<void>((resolve, reject) => calls.push({ values, finish: (error) => (error ? reject(new Error(error)) : resolve()) }))
    Object.assign(element, { onSave })
    return calls
  })
  const sent = () => calls.evaluate((list) => list.map(({ values }) => values))
  const [mentions, replies, digest] = ['Mentions', 'Replies', 'Weekly digest'].map((name) => settings.getByRole('switch', { name: new RegExp(name) }))
  await digest.press('Space')
  await replies.press('Space')
  await mentions.press('Space')
  await mentions.press('Space')
  await expect(settings.locator('.note[data-note="saving"]')).toHaveCount(3)
  expect(await sent()).toEqual([{ digest: true }])
  // The service may refuse one change. It does not take the ones that wait with it.
  await calls.evaluate((list) => list[0].finish('Offline'))
  await expect.poll(sent).toHaveLength(2)
  expect((await sent())[1]).toEqual({ mentions: true, replies: false })
  await calls.evaluate((list) => list[1].finish())
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: not saved. Mentions, Replies: saved.')
  await expect(settings.locator('.note[data-note="saved"]')).toHaveCount(2)
  await expect(settings.locator('.problem')).toHaveCount(1)

  // Taking the block away does not lose the change that waits.
  await digest.press('Space')
  await replies.press('Space')
  await settings.evaluate((element) => element.remove())
  await calls.evaluate((list) => list[2].finish())
  await expect.poll(sent).toHaveLength(4)
  expect((await sent())[3]).toEqual({ replies: true })

  // A block that comes in its place waits for all of it, so that an older choice does not arrive last.
  await page.evaluate((calls) => {
    const onSave = async (values: Record<string, boolean>) => void calls.push({ values, finish: () => {} })
    document.querySelector('[data-notification-preview]')!.append(Object.assign(document.createElement('app-notification-settings'), { onSave }))
  }, calls)
  await mentions.press('Space')
  await expect(settings.locator('.note[data-note="saving"]')).toHaveCount(1)
  expect(await sent()).toHaveLength(4)
  await calls.evaluate((list) => list[3].finish())
  await expect(settings.getByRole('status')).toHaveText('Mentions: saved.')
  expect(await sent()).toHaveLength(5)
})

test('Notification settings: only what is not stored says so', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  await settings.evaluate((element) => {
    let calls = 0
    const onSave = () => new Promise<void>((resolve, reject) => setTimeout(() => (calls++ ? reject(new Error('Offline')) : resolve()), 400))
    Object.assign(element, { onSave })
  })
  await settings.getByRole('switch', { name: /Mentions/ }).press('Space')
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: not saved. Mentions: saved.')
  await expect(settings.locator('.problem')).toHaveCount(1)
  // Preferences that arrive now fill the rest, and leave the choice that is not saved until they hold it.
  await settings.evaluate((element) => Object.assign(element, { initial: { mentions: false, replies: false, digest: false } }) && undefined)
  await expect(settings.getByRole('switch', { name: /Replies/ })).not.toBeChecked()
  await expect(settings.getByRole('switch', { name: 'Weekly digest' })).toBeChecked()
  await expect(settings.locator('.problem')).toHaveCount(1)
  await settings.evaluate((element) => Object.assign(element, { initial: { mentions: false, replies: false, digest: true } }) && undefined)
  await expect(settings.locator('.problem')).toHaveCount(0)
  await expect(settings.getByRole('switch', { name: 'Weekly digest' })).toBeChecked()
})

test('Notification settings: a failed request never counts as saved because of an older one', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  await settings.evaluate((element) => Object.assign(element, { initial: { mentions: true, replies: true, digest: false } }) && undefined)
  const set = (props: Record<string, unknown>) => settings.evaluate((element, props) => Object.assign(element, props) && undefined, props)
  const answer = (ok: boolean) =>
    settings.evaluateHandle((element, ok) => {
      const calls: object[] = []
      const onSave = async (changes: object) => {
        calls.push(changes)
        if (!ok) throw new Error('Offline')
      }
      Object.assign(element, { onSave })
      return calls
    }, ok)
  const digest = settings.getByRole('switch', { name: /Weekly digest/ })
  await answer(true)
  await digest.press('Space')
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: saved.')
  // It was turned off elsewhere meanwhile.
  await set({ initial: { mentions: true, replies: false, digest: false } })
  await expect(digest).not.toBeChecked()
  const calls = await answer(false)
  await digest.press('Space')
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: not saved.')
  // Back to where it was: the failed request may have arrived.
  await digest.press('Space')
  await expect.poll(() => calls.jsonValue()).toEqual([{ digest: true }, { digest: false }])
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: not saved.')
})

test('Notification settings: a choice made before the stored preferences arrive stays, and nothing else is sent', async ({ page }) => {
  await page.goto(path)
  await expect(page.locator('app-notification-settings').getByRole('switch', { name: /Mentions/ })).toBeChecked()
  const sent = await page.evaluateHandle(() => {
    const sent: object[] = []
    document
      .querySelector('app-notification-settings')!
      .replaceWith(
        Object.assign(document.createElement('app-notification-settings'), { initial: undefined, onSave: async (changes: object) => void sent.push(changes) }),
      )
    return sent
  })
  const settings = page.locator('app-notification-settings')
  const load = (initial?: object) => settings.evaluate((element, initial) => Object.assign(element, { initial }) && undefined, initial)
  await settings.getByRole('switch', { name: /Mentions/ }).press('Space')
  await expect(settings.getByRole('status')).toHaveText('Mentions: saved.')
  // Read before that change was stored.
  await load({ mentions: true, replies: false, digest: true })
  await expect(settings.getByRole('switch', { name: /Replies/ })).not.toBeChecked()
  await expect(settings.getByRole('switch', { name: /Weekly digest/ })).toBeChecked()
  await expect(settings.getByRole('switch', { name: /Mentions/ })).not.toBeChecked()
  // The application forgets them for a while.
  await load()
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: saved.')
  await expect(settings.getByRole('switch', { name: /Replies/ })).not.toBeChecked()
  expect(await sent.jsonValue()).toEqual([{ mentions: false }, { digest: false }])
})

test('Notification settings: a choice made before a service is connected does not pass for stored', async ({ page }) => {
  await page.goto(path)
  await expect(page.locator('app-notification-settings').getByRole('switch', { name: /Mentions/ })).toBeChecked()
  await page.evaluate(() => document.querySelector('app-notification-settings')!.replaceWith(document.createElement('app-notification-settings')))
  const settings = page.locator('app-notification-settings')
  const mentions = settings.getByRole('switch', { name: /Mentions/ })
  await mentions.press('Space')
  await expect(mentions).not.toBeChecked()
  await settings.evaluate((element) => {
    Object.assign(element, { initial: { mentions: true, replies: false, digest: false }, onSave: async () => {} })
  })
  await expect(settings.getByRole('switch', { name: /Replies/ })).not.toBeChecked()
  await expect(mentions).toBeChecked()
})

test('Notification settings: the same preferences given again do not undo what is saved', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  const mentions = settings.getByRole('switch', { name: /Mentions/ })
  await expect(mentions).toBeChecked()
  await settings.evaluate((element) => {
    // An application that draws itself again when a request starts, with a new object each time.
    const draw = () => Object.assign(element, { initial: { mentions: true, replies: true, digest: false } })
    Object.assign(element, { onSave: async () => void draw() })
    draw()
  })
  await mentions.press('Space')
  await expect(settings.getByRole('status')).toHaveText('Mentions: saved.')
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await expect(settings.getByRole('status')).toHaveText(/Weekly digest: saved\./)
  await expect(mentions).not.toBeChecked()
})

test('Notification settings: a request without an answer ends as not saved', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  await settings.evaluate((element) => {
    const wait = window.setTimeout.bind(window)
    Object.assign(window, { setTimeout: (run: () => void, ms: number) => wait(run, ms / 50) })
    // A service that does not look at the signal.
    Object.assign(element, { onSave: () => new Promise(() => {}) })
  })
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: not saved.')
  await expect(settings.getByRole('button', { name: 'Try again: Weekly digest' })).toBeVisible()
  // One that fails before it starts leaves nothing behind when the time is up.
  const calls = await settings.evaluateHandle((element) => {
    const calls: object[] = []
    const onSave = (changes: object) => {
      calls.push(changes)
      throw new Error('Offline')
    }
    Object.assign(element, { onSave })
    return calls
  })
  await settings.getByRole('button', { name: 'Try again: Weekly digest' }).press('Enter')
  await expect.poll(() => calls.jsonValue()).toEqual([{ digest: true }])
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: not saved.')
  await page.waitForTimeout(600)
  expect(errors).toEqual([])
})

test('Notification settings: the values that the application hands back do not undo a choice or hide a failure', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  const said = await settings.evaluateHandle((element) => {
    const said: string[] = []
    const status = element.shadowRoot!.querySelector('[role="status"]')!
    new MutationObserver(() => said.push(status.textContent!)).observe(status, { childList: true, characterData: true, subtree: true })
    const onSave = async () => {
      Object.assign(element, { initial: { mentions: true, replies: true, digest: false } })
      throw new Error('Offline')
    }
    Object.assign(element, { onSave })
    return said
  })
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await expect(settings.locator('.problem')).toHaveCount(1)
  await expect(settings.getByRole('switch', { name: 'Weekly digest' })).toBeChecked()
  // The same failure again is said again, although the answer comes at once.
  await settings.getByRole('button', { name: 'Try again: Weekly digest' }).press('Enter')
  await expect.poll(() => said.evaluate((list) => list.filter(Boolean))).toEqual(['Weekly digest: not saved.', 'Weekly digest: not saved.'])
})

test('Notification settings: other preferences take the place of saved ones, and what is missing has its default', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  await settings.evaluate((element) => Object.assign(element, { initial: { mentions: true, replies: true, digest: false } }) && undefined)
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await expect(settings.locator('.note')).toHaveText('Saved')
  await settings.evaluate((element) => Object.assign(element, { initial: { replies: false } }) && undefined)
  await expect(settings.getByRole('switch', { name: /Replies/ })).not.toBeChecked()
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  await expect(settings.getByRole('switch', { name: /Weekly digest/ })).not.toBeChecked()
  // The end of "Saved" does not bring the ones before back.
  await page.waitForTimeout(2200)
  await expect(settings.getByRole('switch', { name: /Replies/ })).not.toBeChecked()
})

test('Notification settings: a failure stays on its row until its own Try again, and a double click does not turn the switch back', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  const height = (await settings.boundingBox())!.height
  const answer = (error?: string) =>
    settings.evaluate(
      (element, error) => Object.assign(element, { onSave: async () => void (error && (await Promise.reject(new Error(error)))) }) && undefined,
      error,
    )
  await answer('Offline')
  await settings.getByRole('switch', { name: /Mentions/ }).press('Space')
  await expect(settings.getByRole('status')).toHaveText('Mentions: not saved.')
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await expect(settings.locator('.problem')).toHaveCount(2)
  await expect(settings.getByText('Every Monday')).toBeHidden()
  await expect(settings.getByRole('switch', { name: 'Mentions' })).not.toBeChecked()
  await expect(settings.getByRole('switch', { name: 'Weekly digest' })).toBeChecked()
  expect((await settings.boundingBox())!.height).toBe(height)
  await answer()
  await settings.getByRole('button', { name: 'Try again: Weekly digest' }).press('Enter')
  await expect(settings.getByRole('switch', { name: 'Weekly digest' })).toBeFocused()
  await expect(settings.getByRole('status')).toHaveText('Weekly digest: saved.')
  // The service may refuse one change for good. It does not take the others with it.
  await expect(settings.locator('.problem')).toHaveCount(1)
  const retry = (await settings.getByRole('button', { name: 'Try again: Mentions' }).boundingBox())!
  await page.mouse.dblclick(retry.x + retry.width / 2, retry.y + retry.height / 2)
  await expect(settings.getByRole('status')).toHaveText('Mentions: saved.')
  await expect(settings.locator('.problem')).toHaveCount(0)
  await expect(settings.getByRole('switch', { name: 'Mentions' })).not.toBeChecked()
  // The row takes clicks again, also while it says "Saved".
  await expect(settings.locator('[data-retried]')).toHaveCount(0)
  await settings.getByText('When someone mentions you').click()
  await expect(settings.getByRole('switch', { name: 'Mentions' })).toBeChecked()
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 } })
  test.skip(({ browserName }) => browserName === 'firefox', 'Firefox has no mobile emulation')
  test('Notification settings: Try again has room for a finger', async ({ page }) => {
    await page.goto(path)
    const settings = page.locator('app-notification-settings')
    await expect(settings.getByRole('switch', { name: /Mentions/ })).toBeChecked()
    await settings.evaluate((element) => Object.assign(element, { onSave: () => Promise.reject(new Error('Offline')) }) && undefined)
    await settings.getByRole('switch', { name: /Weekly digest/ }).tap()
    const retry = settings.getByRole('button', { name: 'Try again: Weekly digest' })
    await expect(retry).toBeVisible()
    await settings.evaluate((element) => Object.assign(element, { onSave: async () => {} }) && undefined)
    const box = (await retry.boundingBox())!
    // Twice at its top edge: the second tap does not turn the switch back.
    await page.touchscreen.tap(box.x + box.width / 2, box.y - 8)
    await page.touchscreen.tap(box.x + box.width / 2, box.y - 8)
    await expect(settings.getByRole('status')).toHaveText('Weekly digest: saved.')
    await expect(settings.getByRole('switch', { name: 'Weekly digest' })).toBeChecked()
  })
})

test('toolbar buttons align at 36px in Preview and Source and navigation fits at each breakpoint', async ({ page }) => {
  await page.goto(path + '?framework=angular')
  await expect(page.locator('[data-filename]').first()).toHaveText('notification-settings.component.ts')
  await page.evaluate(() => document.fonts.ready)
  const toolbar = page.locator('[data-block-workspace] .toolbar')
  const controls = toolbar.locator('c2-button-group, c2-button.site-button button, c2-select button[aria-haspopup="listbox"]')
  const segments = toolbar.getByRole('radio')
  await expect(toolbar.getByRole('button', { name: 'Copy code' })).toHaveCount(0)
  for (const width of [320, 390, 960, 1200, 1240, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    for (const name of ['Preview', 'Source']) {
      await toolbar.getByRole('radio', { name }).press('Space')
      await expect(page.locator(name === 'Preview' ? '#block-preview' : '#block-file')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      const boxes = await controls.evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect()))
      expect(boxes.map((box) => box.height)).toEqual([36, 36, 36, 36])
      expect(await segments.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().height))).toEqual([32, 32])
      expect(boxes[0].top).toBe(boxes[1].top)
      expect(boxes[2].top).toBe(boxes[3].top)
      if (width >= 1200) expect(boxes[0].top).toBe(boxes[3].top)
    }
    if (width >= 960) {
      const last = await page.locator('.site-header__nav-link').last().boundingBox()
      const actions = await page.locator('.site-header__actions').boundingBox()
      expect(last!.x + last!.width).toBeLessThanOrEqual(actions!.x)
    }
  }
})

test('save error help opens independently of the preview switch', async ({ page }) => {
  await page.goto(path)
  const info = page.getByRole('button', { name: 'How does Fail next save work?' })
  const help = page.locator('#save-error-help')
  const fail = page.getByRole('switch', { name: 'Fail next save' })
  await expect(help).toBeHidden()
  await info.press('Enter')
  await expect(help).toBeVisible()
  await expect(help).toContainText('Select Try again to save it.')
  await expect(info).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()
  await info.click()
  await expect(help).toBeVisible()
  await expect(fail).not.toBeChecked()
})

test('open a block from navigation, retry a failed save and reset the preview', async ({ page }) => {
  await page.goto('./components/')
  await page.getByRole('link', { name: 'Blocks', exact: true }).click()
  await page
    .locator('article:has(> [data-notification-preview])')
    .getByRole('link', { name: /View block/ })
    .click()
  await expect(page.locator('[data-filename]').first()).toHaveText('notification-settings.html')
  const preview = page.locator('[data-notification-preview]')
  const digest = preview.getByRole('switch', { name: 'Weekly digest' })
  await preview.getByRole('switch', { name: 'Fail next save' }).press('Space')
  await digest.press('Space')
  await expect(preview).toContainText('Not saved')
  await expect(digest).toBeChecked()
  await preview.getByRole('button', { name: 'Try again: Weekly digest' }).click()
  await expect(preview.locator('.note')).toHaveText('Saved')
  await expect(digest).toBeChecked()
  await preview.getByRole('button', { name: 'Reset preview' }).click()
  await expect(digest).not.toBeChecked()
  await expect(preview.locator('.note')).toHaveCount(0)
})

test('the viewer header shows the filename and copies the full highlighted file without hover', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto(path + '?framework=vue')
  const viewer = page.locator('[data-source]:visible')
  const header = viewer.locator('[part="header"]')
  const copy = header.getByRole('button', { name: 'Copy code' })
  await page.getByRole('radio', { name: 'Source' }).press('Space')
  await expect(viewer.locator('pre.shiki .line span').first()).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(viewer.locator('[slot="title"]')).toHaveText('NotificationSettings.vue')
  await expect(copy).toBeVisible()
  await expect(copy).not.toHaveCSS('opacity', '0')
  await copy.press('Enter')
  await expect(header.getByRole('button', { name: 'Copied' })).toBeVisible()
  await expect(viewer).toHaveJSProperty('code', await page.evaluate(() => navigator.clipboard.readText()))
})

test('copy each customized file separately and give AI only a clarification prompt', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto(path + '?framework=vue')
  const name = page.locator('[data-filename]').first()
  await expect(name).toHaveText('NotificationSettings.vue')
  await page.getByRole('button', { name: 'Customize' }).click()
  await page.locator('#block-settings').getByRole('switch', { name: 'Weekly digest' }).press('Space')
  const preview = page.locator('[data-notification-preview]')
  await expect(preview.getByRole('switch', { name: /Weekly digest/ })).toBeChecked()
  await preview.getByRole('switch', { name: /Replies/ }).press('Space')
  await preview.getByRole('switch', { name: 'Fail next save' }).press('Space')
  await page.getByRole('button', { name: 'Framework' }).click()
  await page.locator('[data-framework] c2-list-item[value=react]').click()
  await expect(name).toHaveText('NotificationSettings.tsx')
  await expect(page).toHaveURL(/framework=react/)
  await expect(preview.getByRole('switch', { name: /Replies/ })).not.toBeChecked()
  await page.getByRole('radio', { name: 'Source' }).click()
  const viewer = page.locator('[data-source]:visible')
  await viewer.getByRole('button', { name: 'Copy code' }).click()
  await expect(viewer.getByRole('button', { name: 'Copied' })).toBeVisible()
  const source = await page.evaluate(() => navigator.clipboard.readText())
  expect(source).toContain('mentions: true, replies: true, digest: true')
  expect(source).not.toContain('Simulated failure')
  await expect(viewer).toHaveJSProperty('code', source)
  await page.locator('#block-file c2-tab[label="Styles"]').click()
  await expect(viewer.locator('[slot=title]')).toHaveText('notification-settings.css')
  await viewer.getByRole('button', { name: 'Copy code' }).click()
  await expect(viewer.getByRole('button', { name: 'Copied' })).toBeVisible()
  const styles = await page.evaluate(() => navigator.clipboard.readText())
  expect(styles).toContain('.notification-settings')
  await expect(viewer).toHaveJSProperty('code', styles)
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-feedback]')).toContainText('Prompt copied')
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('c2n-components skill')
  expect(prompt).toContain('https://code2nguyen.github.io/web-components/blocks/notification-settings/react.json')
  expect(prompt).toContain('Weekly digest (on)')
  expect(prompt).toContain('Replies (on)')
  expect(prompt).toContain('Wait for my answers')
  expect(prompt).toContain('true/false')
  expect(prompt).toContain('single select')
  expect(prompt).toContain('multiple select')
  expect(prompt).not.toContain(source)
  expect(prompt).not.toContain(styles)
  expect(prompt).not.toMatch(/Simulated failure|import |<c2-|```/)
  await page.locator('#block-file c2-tab[label="Component"]').click()
  await page.getByRole('button', { name: 'Reset defaults' }).click()
  await expect(viewer.locator('pre code')).toContainText('digest: false')
  await page.goto(path)
  await expect(name).toHaveText('NotificationSettings.tsx')
  await page.goto(path + '?framework=angular')
  await expect(name).toHaveText('notification-settings.component.ts')
})

test('offer a retry for unavailable source and a manual copy on clipboard denial', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.route('**/notification-settings/html.json', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto(path + '?framework=unsupported')
  await page.getByRole('button', { name: 'Retry loading' }).click()
  await expect(page.locator('[data-filename]').first()).toHaveText('notification-settings.html')
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-request]')).toBeVisible()
  await expect(page.locator('[data-request] pre code')).toContainText('c2n-components skill')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

for (const id of [
  'notification-settings',
  'validated-signup',
  'login',
  'account-security',
  'chat',
  'broker-chatroom',
  'agent-workspace',
  'chart-from-table',
  'code-walkthrough',
])
  test(id + ' has complete, checksummed files in every framework', async ({ request, page }) => {
    const index = await request.get('./blocks/index.json')
    const { blocks } = await index.json()
    const block = blocks.find((entry: { id: string }) => entry.id === id)
    expect(Object.keys(block.sources)).toEqual(targets)
    for (const framework of targets) {
      const url = new URL(block.sources[framework], index.url())
      const blockSource: BlockSource = await (await request.get(url.href)).json()
      expect(blockSource.framework).toBe(framework)
      expect(blockSource.id).toBe(block.id)
      const { files } = blockSource
      const artwork =
        {
          'validated-signup': ['logo.svg', 'route.svg', 'ready.svg'],
          login: ['logo.svg', 'passkey.svg', 'mail.svg', 'password.svg'],
          'account-security': ['passkey.svg', 'computer.svg', 'phone.svg'],
        }[id] ?? []
      const styleIndex = framework === 'astro' || framework === 'html' ? 2 : 1
      expect(files.slice(styleIndex).map((file) => file.filename)).toEqual([id + '.css', ...artwork])
      if (framework === 'astro')
        expect(files[0].source).toContain(
          '<' +
            id
              .split('-')
              .map((word) => word[0].toUpperCase() + word.slice(1))
              .join('') +
            ' client:load',
        )
      await page.goto('./blocks/' + id + '/' + '?framework=' + framework)
      await expect(page.locator('[data-filename]')).toHaveText(files.map((file) => file.filename))
      await expect(page.locator('[data-usage]')).toHaveJSProperty('code', blockSource.usage)
      await page.getByRole('radio', { name: 'Source' }).click()
      for (const file of files) {
        if (framework !== 'html') {
          // Next.js needs a React ref for this non-bubbling event during hydration.
          let source = file.source
          if (file.filename === 'ValidatedSignup.tsx') source = source.replace("form.addEventListener('valid-submit', signup)", '')
          if (file.filename === 'Login.tsx') source = source.replace("form.addEventListener('valid-submit', login)", '')
          if (file.filename === 'AgentWorkspace.tsx') source = source.replace("input.addEventListener('submit-message', listener)", '')
          if (file.filename === 'Chat.tsx') source = source.replace("field?.addEventListener('submit-message', send)", '')
          if (file.filename === 'CodeWalkthrough.tsx') source = source.replace("element.addEventListener('active-change', listener)", '')
          // The shared signup model listens once for the form to finish its invalid-submit focus handling.
          if (id === 'validated-signup') {
            source = source.replace("form.addEventListener('invalid-submit', () => form.setErrors(errors), { once: true, signal: request.signal })", '')
            // It also takes the offer to log in away when the email changes.
            source = source.replace(/function forgetOnEdit\(\) \{[\s\S]*?\n {2}\}\n/, '')
          }
          expect(source).not.toMatch(/mountSettings|mountChat|mountSignup|querySelector|addEventListener|\.textContent|\.animate\(/)
        }
        expect(file.source).not.toMatch(/<style\b[^>]*>\s*[^<\s]|\/\* (model|styles) \*\/|\?raw/)
        expect(createHash('sha256').update(file.source).digest('hex')).toBe(file.revision)
        await page.locator(`#block-file c2-tab[label="${file.label}"]`).click()
        const viewer = page.locator('[data-source]:visible')
        await expect(viewer.locator('[slot="title"]')).toHaveText(file.filename)
        await expect(viewer).toHaveJSProperty('code', file.source)
        await expect(viewer.locator('pre.shiki .line span').first()).toBeAttached()
      }
    }
    for (const endpoint of ['llms.txt', 'llms-full.txt']) {
      expect(await (await request.get('./' + endpoint)).text()).toContain('/blocks/index.json')
    }
  })

const chatPath = './blocks/chat/'
test('chat adds a message at once and shows its delivery under it', async ({ page }) => {
  await page.goto('./blocks/')
  await page
    .locator('article:has(> [data-chat-preview])')
    .getByRole('link', { name: /View block/ })
    .click()
  await expect(page).toHaveURL(/blocks\/chat\//)
  const chat = page.locator('[data-chat-preview]')
  const field = chat.getByRole('textbox', { name: 'Message' })
  const rows = chat.locator('c2-chat-message')
  const send = chat.getByRole('button', { name: 'Send message' })
  await expect(chat.getByText('No messages yet.', { exact: false })).toBeHidden()
  await expect(send).toBeDisabled()
  await expect(rows.nth(2).locator('.info')).toContainText('Read')
  await chat.getByRole('button', { name: 'How does Fail next send work?' }).click()
  await expect(page.locator('#send-error-help')).toContainText('first attempt')
  await page.keyboard.press('Escape')
  await field.fill('See you')
  await field.press('Shift+Enter')
  await field.pressSequentially('at 3')
  await field.press('Enter')
  await expect(rows).toHaveCount(5)
  await expect(rows.last().locator('.bubble')).toHaveText('See you at 3')
  await expect(rows.last().locator('.info')).toContainText('Sending…')
  await expect(rows.nth(2).locator('.info')).toHaveText('10:26 · Read')
  await expect(field).toHaveValue('')
  await expect(field).toBeFocused()
  await expect(rows.last().locator('.info')).toContainText('Sent')
  await expect(rows.last().locator('.info')).toContainText('Read')
  await expect(rows.nth(2).locator('.info')).toHaveText('10:26')
  await field.fill('Aborted')
  await send.click()
  await chat.getByRole('button', { name: 'Reset preview' }).click()
  await expect(rows).toHaveCount(4)
  await field.fill('After reset')
  await field.press('Enter')
  await expect(rows.last().locator('.info')).toContainText('Sent')
  await expect(rows).toHaveCount(5)
})

test('chat keeps a message that was not sent in its place, to try again or discard', async ({ page }) => {
  await page.goto(chatPath)
  const chat = page.locator('[data-chat-preview]')
  const field = chat.getByRole('textbox', { name: 'Message' })
  const fail = chat.getByRole('switch', { name: 'Fail next send' })
  const rows = chat.locator('c2-chat-message')
  await fail.press('Space')
  await field.fill('First')
  await field.press('Enter')
  await field.fill('Second')
  await field.press('Enter')
  await field.fill('Next draft')
  await expect(rows.nth(4).locator('.info')).toContainText('Not sent')
  await expect(fail).not.toBeChecked()
  await expect(rows.nth(5).locator('.info')).toContainText('Sent')
  await expect(rows.nth(1), 'messages of one person sit close').toHaveCSS('margin-top', '-10px')
  await expect(rows.nth(5), 'but not under the line of the one before').toHaveCSS('margin-top', '0px')
  await rows.nth(4).getByRole('button', { name: 'Try again' }).press('Enter')
  await expect(field).toBeFocused()
  await expect(rows.nth(4).locator('.info')).toContainText('Sending…')
  await expect(rows.nth(4).locator('.info')).toHaveCount(0)
  await expect(rows.nth(4).locator('.bubble')).toHaveText('First')
  await expect(field).toHaveValue('Next draft')

  // Sending from further up goes back to the end. A double click on Discard removes one message.
  await chat
    .locator('c2-chat-message-list')
    .getByRole('log')
    .evaluate((log) => log.scrollTo(0, 0))
  for (const text of ['Third', 'Fourth']) {
    await fail.press('Space')
    await field.fill(text)
    await field.press('Enter')
    await expect(rows.last().locator('.bubble')).toHaveText(text)
    await expect(rows.last().getByRole('button', { name: 'Discard' })).toBeInViewport({ ratio: 1 })
  }
  await expect(rows).toHaveCount(8)
  await rows.last().getByRole('button', { name: 'Discard' }).dblclick()
  await expect(rows).toHaveCount(7)
  expect(await rows.last().evaluate((row) => row.getAnimations().length), 'the message left at the end does not arrive again').toBe(0)
  await expect(rows.last().locator('.bubble')).toHaveText('Third')
  await expect(rows.last().locator('.info')).toContainText('Not sent')
  await expect(field).toBeFocused()
})

test('customize chat defaults, copy a file and an AI prompt without chat text', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto(chatPath + '?framework=vue')
  const chat = page.locator('[data-chat-preview]')
  await page.getByRole('button', { name: 'Customize' }).click()
  await page.getByRole('switch', { name: 'Sample conversation' }).press('Space')
  await expect(chat.getByText('No messages yet.', { exact: false })).toBeVisible()
  const field = chat.getByRole('textbox', { name: 'Message' })
  await field.fill('Private draft')
  await page.getByRole('switch', { name: 'Show times' }).press('Space')
  await page.getByRole('button', { name: 'Framework' }).click()
  await page.locator('[data-framework] c2-list-item[value=react]').click()
  await page.getByRole('radio', { name: 'Source' }).click()
  const viewer = page.locator('[data-source]:visible')
  await expect(viewer.locator('[slot=title]')).toHaveText('Chat.tsx')
  await viewer.getByRole('button', { name: 'Copy code' }).click()
  await expect(viewer.getByRole('button', { name: 'Copied' })).toBeVisible()
  const code = await page.evaluate(() => navigator.clipboard.readText())
  expect(code).toContain('history: false, timestamps: false')
  expect(code).not.toMatch(/Private draft|Simulated failure/)
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-feedback]')).toContainText('Prompt copied')
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  for (const part of ['Wait for my answers', 'starting empty', 'without timestamps', 'stream', 'retries', 'who is talking', '/blocks/chat/react.json'])
    expect(prompt).toContain(part)
  expect(prompt).not.toMatch(/Private draft|Maya|import |<c2-|Simulated failure/)
  await page.getByRole('radio', { name: 'Preview' }).click()
  await expect(field).toHaveValue('Private draft')
  await field.press('Enter')
  await expect(chat.locator('.bubble')).toHaveCount(1)
  await expect(chat.locator('.info')).toHaveText('Sent')
  await page.getByRole('button', { name: 'Reset defaults' }).click()
  await expect(chat.locator('.info').first()).toHaveText('10:24')
})

test('chat keeps its composer on one line until the text needs more, and long content inside its panel', async ({ page }) => {
  await page.goto(chatPath)
  const chat = page.locator('[data-chat-preview]')
  const field = chat.getByRole('textbox', { name: 'Message' })
  const height = () => chat.locator('c2-chat-input').evaluate((input) => input.getBoundingClientRect().height)
  await expect(field).toBeVisible()
  expect(await height()).toBeLessThan(52)
  await field.fill('One\nTwo\nThree')
  await expect.poll(height).toBeGreaterThan(80)
  const text = Array.from({ length: 60 }, (_, line) => `Line ${line}`).join('\n')
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let sent = 5; sent < 8; sent++) {
    await field.fill(text)
    await field.press('Enter')
    await expect(chat.locator('c2-chat-message')).toHaveCount(sent)
  }
  expect(await page.evaluate(() => document.documentElement.scrollHeight), 'hidden labels stay in the list').toBe(pageHeight)
})

test('chat does not open the phone keyboard after Try again or Discard', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: browser.browserType().name() !== 'firefox' })
  const page = await context.newPage()
  await page.goto(chatPath)
  test.skip(!(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)), 'this browser does not emulate a touch pointer')
  const chat = page.locator('[data-chat-preview]')
  const field = chat.getByRole('textbox', { name: 'Message' })
  await chat.getByRole('switch', { name: 'Fail next send' }).press('Space')
  await field.fill('First')
  await field.press('Enter')
  await chat.getByRole('button', { name: 'Try again' }).tap()
  await expect(chat.locator('c2-chat-message').last().locator('.info')).toContainText('Sent')
  await expect(field).not.toBeFocused()
  await context.close()
})

test('chat stays usable on narrow screens with reduced motion and manual prompt copy', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.route('**/chat/html.json', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto(chatPath)
  await page.getByRole('button', { name: 'Retry loading' }).click()
  const chat = page.locator('.chat-panel')
  const field = chat.getByRole('textbox', { name: 'Message' })
  await field.fill('a'.repeat(160))
  await field.press('Enter')
  await expect(chat.locator('.bubble').last()).toHaveText('a'.repeat(160))
  await expect(chat.locator('c2-chat-message').last()).toHaveCSS('animation-name', 'none')
  expect(await chat.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBeTruthy()
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-request] pre code')).toContainText('Wait for my answers')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

const brokerPath = './blocks/broker-chatroom/'
test('the previous block page and source URL still reach Broker Chatroom', async ({ page, request }) => {
  await page.goto('./blocks/shared-data-chat/')
  await expect(page).toHaveURL(/blocks\/broker-chatroom\//)
  await expect(page.getByRole('heading', { name: 'Broker Chatroom' }).first()).toBeVisible()
  expect((await (await request.get('./blocks/shared-data-chat/html.json')).json()).id).toBe('broker-chatroom')
})

test('Broker Chatroom sends immediately, settles out of order and retries in place without clearing a new draft', async ({ page }) => {
  await page.goto(brokerPath)
  const app = page.locator('app-broker-chatroom')
  await app.evaluate((el) => {
    const ids: string[] = []
    Object.assign(el, {
      ids,
      onSend: (message: { id: string }) => {
        ids.push(message.id)
        return new Promise<void>((resolve, reject) => {
          el.addEventListener('finish-' + ids.length, () => resolve(), { once: true })
          el.addEventListener('fail-' + ids.length, () => reject(), { once: true })
        })
      },
    })
  })
  const panel = app.locator('.broker-chatroom')
  const rows = panel.locator('c2-chat-message')
  const field = panel.getByRole('textbox', { name: 'Message', exact: true })
  const container = panel.locator('c2-chat-input [part=container]')
  const border = await container.evaluate((n) => getComputedStyle(n).border)
  await field.fill('First')
  await expect(container).not.toHaveCSS('border', border)
  await expect(container).toHaveCSS('box-shadow', 'none')
  await panel.getByRole('button', { name: 'Send message' }).click()
  const first = rows.nth(11)
  const second = rows.nth(12)
  await expect(first.locator('.bubble')).toHaveJSProperty('value', 'First')
  await expect(first.locator('.info')).toContainText('Sending…')
  await expect(first.locator('.info')).toBeInViewport()
  await expect(field).toHaveValue('')
  await field.fill('Second')
  await field.press('Enter')
  await expect(second.locator('.info')).toContainText('Sending…')
  await field.fill('Keep this draft')
  await app.dispatchEvent('finish-2')
  await expect(second.locator('.info')).toContainText('Sent')
  await expect(first.locator('.info')).toContainText('Sending…')
  await app.dispatchEvent('fail-1')
  await expect(first.locator('.info > span')).toHaveText('Not sent')
  await first.getByRole('button', { name: 'Try again' }).click()
  await expect(first.locator('.info')).toContainText('Sending…')
  await app.dispatchEvent('finish-3')
  await expect(first.locator('.info > span')).toHaveText(/^\d\d:\d\d$/)
  const ids = await app.evaluate((el) => (el as HTMLElement & { ids: string[] }).ids)
  expect(ids).toEqual([ids[0], ids[1], ids[0]])
  expect(ids[0]).not.toBe(ids[1])
  await expect(rows).toHaveCount(13)
  await expect(field).toHaveValue('Keep this draft')
})

test('Broker Chatroom discards a message that was not sent and keeps the draft', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const rows = panel.locator('c2-chat-message')
  const field = panel.getByRole('textbox', { name: 'Message', exact: true })
  await page.locator('app-broker-chatroom').evaluate((el) => Object.assign(el, { onSend: () => Promise.reject(new Error('Offline')) }).tagName)
  await field.fill('Never mind')
  await field.press('Enter')
  await field.fill('Keep this draft')
  await expect(rows).toHaveCount(12)
  await rows.last().getByRole('button', { name: 'Discard' }).click()
  await expect(rows).toHaveCount(11)
  await expect(field).toHaveValue('Keep this draft')
  await expect(field).toBeFocused()
})

test('Broker Chatroom keeps an open edit on its message when one above is discarded', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const rows = panel.locator('c2-chat-message')
  const field = panel.getByRole('textbox', { name: 'Message', exact: true })
  await page.locator('app-broker-chatroom').evaluate((el) => {
    let failed = false
    Object.assign(el, { onSend: () => (failed ? Promise.resolve() : ((failed = true), Promise.reject(new Error('Offline')))) })
  })
  for (const text of ['Lost', 'Second', 'Third']) {
    await field.fill(text)
    await field.press('Enter')
    await expect(rows.last().locator('.info')).toContainText(text === 'Lost' ? 'Not sent' : 'Sent')
  }
  await rows.nth(12).locator('.bubble').hover()
  await rows
    .nth(12)
    .getByRole('button', { name: /Edit message/ })
    .click()
  await rows.nth(12).getByRole('textbox').fill('Second, edited')
  await rows.nth(11).getByRole('button', { name: 'Discard' }).click()
  await expect(rows).toHaveCount(13)
  await rows.nth(11).getByRole('textbox').press('Enter')
  await expect(rows.nth(11).locator('.bubble')).toHaveJSProperty('value', 'Second, edited')
  await expect(rows.nth(12).locator('.bubble')).toHaveJSProperty('value', 'Third')
})

test('Broker Chatroom edits a message where it stands: Shift+Enter adds a line, Enter saves', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const mine = panel.locator('c2-chat-message').nth(1)
  const next = panel.locator('c2-chat-message').nth(2)
  await mine.locator('.bubble').hover()
  const top = (await next.boundingBox())!.y
  await mine.getByRole('button', { name: /Edit message/ }).click()
  const field = mine.getByRole('textbox')
  await expect(field).toBeFocused()
  await expect(mine.locator('.bubble')).toBeHidden()
  expect(Math.abs((await next.boundingBox())!.y - top)).toBeLessThan(2)
  // Still there when the pointer and the focus are elsewhere.
  await panel.getByRole('textbox', { name: 'Message', exact: true }).focus()
  await page.mouse.move(0, 0)
  await expect(mine.locator('c2-inline-edit')).toHaveCSS('opacity', '1')
  await field.fill('Updated')
  // The Enter that accepts a word typed with an input method, as Safari sends it.
  await field.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 229, bubbles: true, composed: true, cancelable: true })))
  await expect(field).toHaveValue('Updated')
  await field.press('Shift+Enter')
  await expect(field).toHaveValue('Updated\n')
  await field.pressSequentially('at 14:49')
  await field.press('Alt+Enter')
  await expect(field).toHaveValue('Updated\nat 14:49\n')
  await field.press('Backspace')
  await field.press('Enter')
  await expect(field).toHaveCount(0)
  await expect(mine.locator('.bubble')).toHaveJSProperty('value', 'Updated\nat 14:49')
  await expect(mine.locator('.info > span')).toHaveText('14:48 · Edited')
})

test('Broker Chatroom completes partial JSON in Form without sending incomplete messages', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const editor = panel.locator('c2-json-editor')
  const form = editor.getByRole('button', { name: 'Form', exact: true })
  const send = panel.locator('.json-actions').getByRole('button', { name: 'Send message' })
  const rows = panel.locator('c2-chat-message')
  await panel.getByRole('radio', { name: 'JSON' }).click()
  const common = { title: 'EUR', time: '14:54', status: 'Pending', level: '3%', size: '25m' }
  const cases = [
    { draft: { type: 'trade', ...common, desk: 'Rates' }, label: 'Reference', key: 'reference', value: 'A-31' },
    { draft: { type: 'LF', ...common, side: 'Treasury buys', size: '' }, label: 'Size', key: 'size', value: '35m' },
    { draft: { type: 'table', columns: ['Qty'], value: [[5]] }, label: 'Title', key: 'title', value: 'Orders' },
    { draft: { type: 'chart', columns: ['Mon'], series: ['Placed'], value: [[4]] }, label: 'Title', key: 'title', value: 'Daily' },
  ]
  for (const [index, { draft, label, key, value }] of cases.entries()) {
    await writeJson(page, JSON.stringify(draft))
    await form.click()
    await send.click()
    await expect(panel.locator('footer > [role=status]')).toContainText(key)
    await expect(rows).toHaveCount(11 + index)
    await editor.getByRole('textbox', { name: label }).fill(value)
    await send.click()
    await expect(rows).toHaveCount(12 + index)
    await expect(rows.last().locator('c2-copy-button')).toHaveJSProperty('value', JSON.stringify({ ...draft, [key]: value }, null, 2))
  }
  await writeJson(page, '{"type":"chart","columns":["Mon"],"value":[[]]}')
  await expect(form).toHaveCount(0)
})

test('Broker Chatroom sends form edits for tickets and matrices and preserves annotated history cells', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const rows = panel.locator('c2-chat-message')
  const editor = panel.locator('c2-json-editor')
  const send = panel.locator('.json-actions').getByRole('button', { name: 'Send message' })
  await panel.getByRole('radio', { name: 'JSON' }).click()
  for (const type of ['Trade', 'LF', 'Table', 'Chart']) {
    await panel.getByRole('button', { name: type + ' example' }).click()
    const ticket = type === 'Trade' || type === 'LF'
    const field = ticket ? editor.getByRole('textbox', { name: 'Size' }) : editor.getByRole('spinbutton').first()
    await field.fill(ticket ? '31m' : '42')
    await editor.getByRole('button', { name: 'Code', exact: true }).click()
    const source = await editor.evaluate((n) => (n as HTMLElement & { text: string }).text)
    const data = JSON.parse(source)
    if (ticket) expect(data.size).toBe('31m')
    else expect(data.value[0][type === 'Table' ? 1 : 0]).toBe(42)
    await editor.getByRole('button', { name: 'Form', exact: true }).click()
    await send.click()
    await expect(rows.last().locator('c2-copy-button')).toHaveJSProperty('value', source)
  }
  await writeJson(page, JSON.stringify({ type: 'table', title: 'Draft', columns: ['Qty'], value: [[5]] }))
  await editor.getByRole('button', { name: 'Form', exact: true }).click()
  for (const [index, path] of [
    [2, '4/3'],
    [4, '0/4'],
  ] as const) {
    const row = rows.nth(index)
    const copy = row.locator('c2-copy-button')
    const data = await copy.evaluate((n) => JSON.parse((n as HTMLElement & { value: string }).value))
    await row.locator('.report').hover()
    await row.getByRole('button', { name: 'Edit message' }).click()
    await editor
      .locator('[data-json-path="/value/' + path + '/value"]')
      .getByRole('spinbutton')
      .fill('-3.5')
    await panel.locator('.json-actions').getByRole('button', { name: 'Save' }).click()
    const [r, c] = path.split('/').map(Number)
    data.value[r][c].value = -3.5
    await expect(copy).toHaveJSProperty('value', JSON.stringify(data, null, 2))
    await expect(editor.getByRole('spinbutton')).toHaveValue('5')
  }
})

test('Broker Chatroom edits JSON under the original message and restores both drafts', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const rows = panel.locator('c2-chat-message')
  const chart = rows.nth(4)
  const field = panel.getByRole('textbox', { name: 'Message', exact: true })
  await field.fill('Next question')
  await panel.getByRole('radio', { name: 'JSON' }).click()
  const draft = '{"type":"table"}'
  await writeJson(page, draft)
  await panel.getByRole('radio', { name: 'Text', exact: true }).click()
  const edit = async () => {
    await chart.locator('.report').hover()
    await chart.getByRole('button', { name: 'Edit message' }).click()
    await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
    await expect(panel.locator('.cm-content')).toContainText('Change since noon')
  }
  await edit()
  await writeJson(page, '{bad')
  const save = panel.locator('.json-actions').getByRole('button', { name: 'Save' })
  await save.click()
  await expect(panel.locator('footer > [role=status]')).toContainText('Invalid JSON')
  await panel.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(field).toHaveValue('Next question')
  await edit()
  const value = { type: 'value', title: 'Total', value: 33 }
  await writeJson(page, JSON.stringify(value))
  await save.click()
  await expect(chart.locator('c2-stat')).toHaveJSProperty('value', '33')
  await expect(chart.locator('c2-copy-button')).toHaveJSProperty('value', JSON.stringify(value, null, 2))
  await expect(rows).toHaveCount(11)
  await expect(field).toHaveValue('Next question')
  await panel.getByRole('radio', { name: 'JSON' }).click()
  await expect(panel.locator('c2-code-editor')).toHaveJSProperty('value', draft)
})

test('Broker Chatroom does not offer Edit on a booked trade, only Copy', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const booked = panel.locator('c2-chat-message').nth(9)
  await booked.locator('.report').hover()
  await expect(booked.getByRole('button', { name: 'Copy message' })).toBeVisible()
  await expect(booked.getByRole('button', { name: 'Edit message' })).toHaveCount(0)
  await panel.getByRole('radio', { name: 'JSON' }).click()
  const trade = { type: 'trade', title: 'ACOSS', size: '25m', level: '3.08%', desk: 'Treasury', time: '14:54', reference: 'A-1' }
  await writeJson(page, JSON.stringify({ ...trade, status: 'Confirmed' }))
  await panel.locator('.json-actions').getByRole('button', { name: 'Send message' }).click()
  const last = panel.locator('c2-chat-message').last()
  await last.locator('.report').hover()
  await last.getByRole('button', { name: 'Edit message' }).click()
  await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
  await writeJson(page, JSON.stringify({ ...trade, status: 'In OMS' }))
  await panel.locator('.json-actions').getByRole('button', { name: 'Save' }).click()
  await expect(last.locator('c2-badge')).toHaveText('✓ In OMS 14:54')
  await last.locator('.report').hover()
  await expect(last.getByRole('button', { name: 'Edit message' })).toHaveCount(0)
})

test('tables grow to eight rows and scroll longer payloads inside the message', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const table = panel.locator('c2-table').first()
  const viewport = table.locator('[part=viewport]')
  await expect(table.getByRole('gridcell')).toHaveCount(32)
  await expect.poll(() => viewport.evaluate((n) => n.scrollHeight - n.clientHeight)).toBe(0)
  const height = (await table.boundingBox())!.height
  expect(height).toBeGreaterThan(240)
  await table.hover()
  await panel.locator('c2-chat-message:has(c2-table)').getByRole('button', { name: 'Edit message' }).click()
  const value = Array.from({ length: 16 }, (_, i) => ['Order ' + (i + 1), i + 1])
  await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
  await writeJson(page, JSON.stringify({ type: 'table', title: 'Desk orders', columns: ['Order', 'Quantity'], value }))
  await panel.locator('.json-actions').getByRole('button', { name: 'Save' }).click()
  await expect(table.getByRole('grid', { name: 'Desk orders' })).toBeVisible()
  await expect.poll(() => viewport.evaluate((n) => n.scrollHeight > n.clientHeight)).toBe(true)
  expect((await table.boundingBox())!.height).toBe(height)
  const last = table.locator('[slot="cell:15:c0"]')
  await last.scrollIntoViewIfNeeded()
  await expect(last).toBeInViewport()
  await expect(last).toHaveText('Order 16')
  await expect(panel.getByRole('textbox', { name: 'Message', exact: true })).toBeInViewport()
})

test('compact charts plot and copy all series after editing on a narrow phone', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const row = panel.locator('c2-chat-message:has(c2-line-chart)').first()
  const chart = row.locator('c2-line-chart')
  const legend = chart.locator('[part=legend-item]')
  await expect(legend).toHaveText(['ACOSS', 'Market', 'ACOSS change'])
  await expect(chart).toHaveCSS('height', '190px')
  await expect(chart).toHaveJSProperty('points', 'always')
  await expect(chart).toHaveAttribute('reference-lines', /danger/)
  await chart.hover()
  await row.getByRole('button', { name: 'Edit message' }).click()
  const data = {
    type: 'chart',
    title: 'Desk activity',
    columns: ['Mon', 'Tue', 'Wed'],
    series: ['New inquiries', 'Firm offers', 'Confirmed trades'],
    value: [
      [5, 10, 8],
      [4, 6, 5],
      [2, 4, 3],
    ],
  }
  await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
  await writeJson(page, JSON.stringify(data))
  await panel.locator('.json-actions').getByRole('button', { name: 'Save' }).click()
  await expect(legend).toHaveText(data.series)
  await expect(chart).toHaveJSProperty('referenceLines', [])
  await expect(chart).toHaveJSProperty('data', [
    { label: 'Mon', v0: 5, v1: 4, v2: 2 },
    { label: 'Tue', v0: 10, v1: 6, v2: 4 },
    { label: 'Wed', v0: 8, v1: 5, v2: 3 },
  ])
  await expect(chart.locator('canvas').first()).toBeVisible()
  expect(await panel.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
  await chart.hover()
  await row.getByRole('button', { name: 'Copy message' }).click()
  await expect(row.locator('c2-copy-button')).toHaveJSProperty('copied', true)
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))).toEqual(data)
})

test('Broker Chatroom reveals actions for the hovered or focused message without moving it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write'])
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const rows = panel.locator('c2-chat-message')
  await expect(rows).toHaveCount(11)
  expect(await panel.locator('.report').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-type')))).toEqual([
    'table',
    'chart',
    'value',
    'LF',
    'trade',
  ])
  const mine = rows.nth(1)
  const bubble = mine.locator('.bubble')
  const edit = mine.locator('c2-inline-edit')
  const copy = mine.locator('c2-copy-button')
  const table = panel.locator('.report[data-type=table]')
  const tableRow = rows.nth(2)
  await expect(panel.locator('.report c2-copy-button')).toHaveCount(0)
  const copyJson = tableRow.locator('c2-copy-button')
  await expect(table.locator('[data-tone=changed]')).toHaveCSS('font-size', '13px')
  await bubble.scrollIntoViewIfNeeded()
  await page.mouse.move(0, 0)
  await expect(edit).toHaveCSS('opacity', '0')
  await expect(copy).toHaveCSS('opacity', '0')
  const height = (await mine.boundingBox())!.height
  await bubble.hover()
  await expect(edit).toHaveCSS('opacity', '1')
  await expect(copy).toHaveCSS('opacity', '1')
  expect((await mine.boundingBox())!.height).toBe(height)
  await expect(copyJson).toHaveCSS('opacity', '0')
  await table.hover()
  await expect(edit).toHaveCSS('opacity', '0')
  await expect(copyJson).toHaveCSS('opacity', '1')
  await copyJson.click()
  // The focus keeps them in view, with the tick of a finished copy.
  await page.mouse.move(0, 0)
  await expect(copyJson).toHaveCSS('opacity', '1')
  await page.waitForTimeout(400) // longer than a fade: the tick must outlive it
  await expect(copyJson).toHaveJSProperty('copied', true)
  await copy.getByRole('button').focus()
  await expect(copy).toHaveCSS('opacity', '1')
  await expect(copyJson).toHaveCSS('opacity', '0')
  await page.keyboard.press('Tab')
  await expect(mine.getByRole('button', { name: /Edit message/ })).toBeFocused()
  await expect(edit).toHaveCSS('opacity', '1')
})

test('touch users can reach message actions without hover', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, hasTouch: true, viewport: { width: 390, height: 844 } })
  try {
    await page.goto(brokerPath)
    const panel = page.locator('.broker-chatroom')
    const edit = panel.locator('c2-inline-edit').first()
    // SSR exposes the preview before the faster shell finishes loading the interactive island.
    await expect(edit).toHaveCSS('opacity', '1')
    await expect.poll(() => edit.evaluate((element) => element.matches(':defined') && !element.hasAttribute('defer-hydration'))).toBe(true)
    await edit.evaluate((element) => (element as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete)
    await expect(panel.locator('c2-chat-message:has(.report) c2-copy-button [part=button]').first()).toHaveCSS('opacity', '1')
    await panel
      .getByRole('button', { name: /Edit message/ })
      .first()
      .tap()
    await expect(panel.locator('c2-inline-edit:state(editing)')).toBeVisible()
  } finally {
    await page.close()
  }
})

test('the compact format switch animates both ways and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const json = panel.getByRole('radio', { name: 'JSON' })
  const text = panel.getByRole('radio', { name: 'Text', exact: true })
  const pane = panel.locator('.json-pane')
  await expect(panel.locator('.composer-tools c2-button-group')).toHaveCSS('height', '28px')
  await expect(panel.locator('c2-code-editor')).toHaveCount(0)
  await pane.evaluate((n) =>
    n.addEventListener('transitionend', (event) => {
      if ((event as TransitionEvent).propertyName === 'grid-template-rows') n.setAttribute('data-ended', n.hasAttribute('inert') ? 'closed' : 'open')
    }),
  )
  await json.click()
  await expect(pane).toHaveAttribute('data-ended', 'open')
  await expect(panel.locator('.text-pane')).toHaveAttribute('inert', '')
  await text.click()
  await expect(pane).toHaveAttribute('data-ended', 'closed')
  await expect(pane).toBeHidden()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(pane).toHaveCSS('transition-duration', '0s')
  await json.click()
  await expect(pane).toBeVisible()
})

test('the format switch stays below both inputs with examples only above an empty JSON editor', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const toggle = panel.locator('.composer-tools c2-button-group')
  const examples = panel.locator('.examples')
  const editor = panel.locator('c2-code-editor')
  const send = panel.locator('.json-actions').getByRole('button', { name: 'Send message' })
  const frame = panel.locator('c2-chat-input [part=container]')
  const border = await frame.evaluate((n) => getComputedStyle(n).border)
  await expect(examples).toBeHidden()
  await expect(send).toBeHidden()
  await toggle.scrollIntoViewIfNeeded()
  const top = await toggle.evaluate((n) => n.getBoundingClientRect().top)
  expect(await panel.locator('c2-chat-input').evaluate((n) => n.getBoundingClientRect().bottom)).toBeLessThan(top)
  await panel.getByRole('radio', { name: 'JSON' }).click()
  await expect(send).toBeVisible()
  await expect(examples).toBeVisible()
  const box = (await editor.boundingBox())!
  expect(await examples.evaluate((n) => n.getBoundingClientRect().bottom)).toBeLessThanOrEqual(box.y)
  expect(box.y + box.height).toBeLessThan((await toggle.boundingBox())!.y)
  expect((await send.boundingBox())!.y).toBeLessThan((await toggle.boundingBox())!.y + 10)
  await panel.getByRole('button', { name: 'Table example' }).click()
  await expect(examples).toBeHidden()
  await expect(send).toBeEnabled()
  await expect(panel.locator('c2-json-form c2-table')).toBeVisible()
  await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
  await editor.getByRole('textbox', { name: 'JSON message' }).focus()
  await expect(editor.locator('.cm-lineNumbers')).toHaveCount(0)
  const surface = editor.locator('[part=editor]')
  await expect(surface).not.toHaveCSS('border', border)
  await expect(surface).toHaveCSS('border-radius', '18px')
  await expect(surface).toHaveCSS('padding-inline-start', '10px')
  await expect(surface).toHaveCSS('outline-style', 'none')
  await send.focus()
  await expect(surface).toHaveCSS('border', border)
  await expect(send).toHaveCSS('width', '34px')
  await expect(send).toHaveCSS('height', '34px')
  await expect(panel.locator('.json-actions svg')).toBeVisible()
})

test('a chart from Maya preserves the draft and copies only the selected message as JSON', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto('./blocks/')
  await expect(page.locator('[data-chat-preview] c2-table')).toHaveCount(0)
  await page
    .locator('article:has(> [data-broker-preview])')
    .getByRole('link', { name: /View block/ })
    .click()
  await expect(page).toHaveURL(/blocks\/broker-chatroom\//)
  const panel = page.locator('.broker-chatroom')
  const field = panel.getByRole('textbox', { name: 'Message' })
  await field.fill('Private draft')
  await page.getByRole('button', { name: 'Receive chart' }).click()
  await expect(field).toHaveValue('Private draft')
  const reports = panel.locator('.report')
  await expect(reports).toHaveCount(6)
  await expect(reports.first().locator('[data-tone=changed]')).toContainText('◆ -2')
  await expect(panel.locator('.sender').last()).toHaveText('Maya Chen')
  await expect(panel.locator('[slot=title]')).toHaveCount(0)
  await expect(reports.last().locator('c2-line-chart canvas').first()).toBeVisible()
  await expect(reports.last().locator('c2-table,c2-button-group')).toHaveCount(0)
  await expect(reports.first().locator('c2-line-chart,c2-button-group')).toHaveCount(0)
  const incoming = panel.locator('c2-chat-message').last()
  await expect(incoming.getByRole('button', { name: 'Edit message' })).toHaveCount(0)
  await incoming.getByRole('button', { name: 'Copy message' }).press('Enter')
  await expect(incoming.locator('c2-copy-button')).toHaveJSProperty('copied', true)
  const data = await page.evaluate(() => navigator.clipboard.readText())
  expect(data).not.toMatch(/Private draft|cellSlot|cell:0/)
  const payload = JSON.parse(data)
  expect(payload.type).toBe('chart')
  expect(payload.referenceLines[1]).toEqual({ value: 3.08, tone: 'info', label: '5M' })
  expect(payload.series).toEqual(['Updated (%)', 'Previous (%)'])
  expect(payload.value).toHaveLength(2)
  expect(payload.value[1][1]).toBe(2.76)
  expect(payload).not.toHaveProperty('sender')
  expect(payload.columns).toEqual(['1M', '2M', '3M', '4M', '5M', '6M', '9M', '12M'])
  expect(payload.value[0][1]).toEqual({ value: 2.8, tone: 'up', note: 'was 2.76' })
  await field.fill('**Check** <img src=x onerror=alert(1)>')
  await field.press('Enter')
  const last = panel.locator('c2-chat-message').last()
  await expect(last.locator('strong')).toHaveText('Check')
  await expect(last.locator('img')).toHaveCount(0)
  await field.fill(JSON.stringify(payload))
  await field.press('Enter')
  await expect(field).toHaveValue('')
  await expect(reports).toHaveCount(6)
  await expect(last.locator('c2-markdown')).toHaveJSProperty('value', JSON.stringify(payload))
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-feedback]')).toContainText('Prompt copied')
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('Copy JSON')
  expect(prompt).toContain('/blocks/broker-chatroom/html.json')
  expect(prompt).not.toMatch(/ACOSS|cellSlot|Private draft|<c2-/)
})

test('Broker Chatroom fits on a phone and supports a chart from Maya in empty history', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await page.goto(brokerPath + '?framework=react')
  const panel = page.locator('.broker-chatroom')
  await page.getByRole('button', { name: 'Customize' }).click()
  const sample = page.getByRole('switch', { name: 'Sample conversation' })
  const times = page.getByRole('switch', { name: 'Show times' })
  await expect(sample).toBeEnabled()
  await expect(times).toBeEnabled()
  await sample.press('Space')
  await times.press('Space')
  await expect(panel.getByText('No messages yet.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Receive chart' }).click()
  await expect(panel.getByText('No messages yet.', { exact: false })).toBeHidden()
  await expect(panel.locator('.info > span')).toHaveText('')
  await expect(panel.locator('.sender')).toHaveText('Maya Chen')
  await expect(panel.locator('c2-line-chart canvas').first()).toBeVisible()
  await panel.getByRole('radio', { name: 'JSON' }).click()
  await panel.getByRole('button', { name: 'Table example' }).click()
  await panel.locator('.json-actions').getByRole('button', { name: 'Send message' }).click()
  await expect(panel.locator('c2-table').getByRole('columnheader')).toHaveCount(3)
  await expect(panel.locator('c2-table').getByRole('gridcell')).toHaveCount(9)
  const lastCell = panel.locator('c2-table [slot="cell:2:c2"]')
  await lastCell.scrollIntoViewIfNeeded()
  await expect(lastCell).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.getByRole('radio', { name: 'Source' }).click()
  await expect(page.locator('[data-source]:visible pre code')).toContainText('history: false, timestamps: false')
})

async function writeJson(page: import('@playwright/test').Page, source: string) {
  const editor = page.locator('.broker-chatroom c2-code-editor')
  const field = editor.getByRole('textbox', { name: 'JSON message' })
  await field.focus()
  await field.press('ControlOrMeta+a')
  await page.keyboard.insertText(source)
  await expect(editor).toHaveJSProperty('value', source)
}

test('JSON validation keeps drafts separate and retry sends the original data under the current user name', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const field = panel.getByRole('textbox', { name: 'Message', exact: true })
  const editor = panel.locator('c2-code-editor')
  const send = panel.locator('.json-actions').getByRole('button', { name: 'Send message' })
  const text = panel.getByRole('radio', { name: 'Text', exact: true })
  const json = panel.getByRole('radio', { name: 'JSON' })
  await field.fill('Keep this draft')
  await json.click()
  await expect(editor).toHaveJSProperty('value', '')
  await panel.getByRole('button', { name: 'Chart example' }).click()
  await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
  await expect(editor).toHaveJSProperty('engine', 'codemirror')
  await expect(editor.locator('.cm-line span').first()).toBeVisible()
  const example = await editor.evaluate((n) => (n as HTMLElement & { value: string }).value)
  const chart = JSON.parse(example)
  expect(chart.type).toBe('chart')
  await text.click()
  await expect(field).toHaveValue('Keep this draft')
  await json.click()
  await expect(editor).toHaveJSProperty('value', example)
  const rows = panel.locator('c2-chat-message')
  for (const [input, error] of [
    ['{bad JSON', 'Invalid JSON'],
    [JSON.stringify({ type: 'LF', title: 'Test' }), 'Provide text for'],
    [JSON.stringify({ type: 'trade', title: 'Orders' }), 'reference'],
    [JSON.stringify({ ...chart, sender: 'Maya Chen' }), 'Your account supplies the sender'],
    [JSON.stringify({ type: 'value', title: 'Orders', value: [[1]] }), 'single number or text'],
    [JSON.stringify({ ...chart, referenceLines: [{ value: 'oops' }] }), 'numeric value'],
    [JSON.stringify({ ...chart, series: ['Only one'] }), 'one series name per row'],
    [JSON.stringify({ ...chart, text: 'Hello' }), 'Send text separately'],
    [JSON.stringify({ ...chart, value: [[1]] }), 'one cell per column'],
    [JSON.stringify({ ...chart, value: [[1, 2, 'a']] }), 'numeric values'],
    [JSON.stringify({ ...chart, link: { label: 'Test', href: 'javascript:alert(1)' } }), 'HTTP or HTTPS'],
  ]) {
    await writeJson(page, input)
    await send.click()
    await expect(panel.locator('footer > [role=status]')).toContainText(error)
    // Nothing to format or to switch to while the JSON cannot be read; a missing field is easier to add in the form.
    await expect(panel.locator('c2-json-editor [part=toolbar]')).toBeVisible({ visible: error !== 'Invalid JSON' })
    await expect(editor).toHaveJSProperty('value', input)
    await expect(rows).toHaveCount(11)
  }
  await page.getByRole('switch', { name: 'Fail next send' }).press('Space')
  await writeJson(page, example)
  await send.click()
  const retry = panel.getByRole('button', { name: 'Try again' })
  await expect(retry).toBeVisible()
  await expect(rows.last().locator('.info')).toContainText('Not sent')
  await expect(editor).toHaveJSProperty('value', '')
  await text.click()
  await retry.click()
  await expect(rows).toHaveCount(12)
  await expect(rows.last().locator('.sender')).toHaveText('Alex Morgan')
  await expect(rows.last().locator('c2-line-chart canvas').first()).toBeVisible()
  await expect(rows.last().locator('c2-markdown')).toHaveCount(0)
  await expect(field).toHaveValue('Keep this draft')
  await json.click()
  await expect(editor).toHaveJSProperty('value', '')
  await writeJson(
    page,
    JSON.stringify({
      type: 'table',
      title: 'Orders',
      columns: ['Item', 'Quantity'],
      value: [
        ['Chairs', 4],
        ['Desks', 2],
      ],
    }),
  )
  await send.click()
  await expect(rows.last().getByRole('gridcell')).toHaveCount(4)
  await expect(rows.last().getByRole('radio', { name: 'Chart' })).toHaveCount(0)
})

test('the signed-in name follows a single value and an edited message without entering the clipboard payload', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const last = panel.locator('c2-chat-message').last()
  const field = panel.getByRole('textbox', { name: 'Message', exact: true })
  await page.locator('app-broker-chatroom').evaluate((chat) => Object.assign(chat, { currentUser: 'Sam Rivera' }).currentUser)
  await panel.getByRole('radio', { name: 'JSON' }).click()
  const value = { type: 'value', title: 'Open orders', value: 0 }
  await writeJson(page, JSON.stringify(value))
  await panel.locator('.json-actions').getByRole('button', { name: 'Send message' }).click()
  await expect(last.locator('c2-stat')).toHaveJSProperty('value', '0')
  await expect(last.locator('.sender')).toHaveText('Sam Rivera')
  await last.locator('.report').hover()
  await last.getByRole('button', { name: 'Copy message' }).click()
  await expect(last.locator('c2-copy-button')).toHaveJSProperty('copied', true)
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))).toEqual(value)
  await panel.getByRole('radio', { name: 'Text', exact: true }).click()
  await field.fill('All done')
  await field.press('Enter')
  const edit = last.getByRole('button', { name: /Edit message/ })
  await last.locator('.bubble').hover()
  await edit.click()
  await last.getByRole('textbox').fill('Draft')
  await last.getByRole('textbox').press('Escape')
  await expect(last.locator('c2-markdown')).toHaveJSProperty('value', 'All done')
  await last.locator('.bubble').hover()
  await edit.click()
  await last.getByRole('textbox').fill('**Ready**')
  await last.getByRole('button', { name: 'Save' }).click()
  await expect(last.locator('.sender')).toHaveText('Sam Rivera')
  await expect(last.locator('c2-markdown strong')).toHaveText('Ready')
  await expect(last.locator('c2-copy-button')).toHaveJSProperty('value', '**Ready**')
  await expect(panel.locator('c2-chat-message').first().locator('c2-inline-edit')).toHaveCount(0)
})

test('JSON keys, strings, numbers and punctuation have distinct colors in both themes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  await panel.getByRole('radio', { name: 'JSON' }).click()
  await writeJson(page, '{"type":"value","title":"Orders","value":52}')
  const editor = panel.locator('c2-code-editor')
  const colors = () =>
    Promise.all(
      ['property', 'string', 'constant', 'punctuation'].map((token) =>
        editor
          .locator('.c2tok-' + token)
          .first()
          .evaluate((node) => getComputedStyle(node).color),
      ),
    )
  const light = await colors()
  expect(new Set(light).size).toBe(4)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(async () => (await colors()).every((color, i) => color !== light[i])).toBe(true)
  expect(new Set(await colors()).size).toBe(4)
})

test('the JSON editor keeps Enter for newlines, formats drafts and sends LF and trade cards', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const last = panel.locator('c2-chat-message').last()
  const editor = panel.locator('c2-code-editor')
  await panel.getByRole('radio', { name: 'JSON' }).click()
  await expect(editor).toHaveJSProperty('engine', 'codemirror')
  await expect(editor).toHaveJSProperty('lineNumbers', false)
  await writeJson(page, '{"type":"LF"}')
  await editor.getByRole('textbox', { name: 'JSON message' }).press('Enter')
  await expect(editor.locator('.cm-line')).toHaveCount(2)
  await expect(panel.locator('c2-chat-message')).toHaveCount(11)
  await panel.getByRole('button', { name: 'Format', exact: true }).click()
  await expect(editor.locator('.cm-line')).toHaveCount(3)
  const field = editor.getByRole('textbox', { name: 'JSON message' })
  await field.press('ControlOrMeta+a')
  await field.press('Backspace')
  await panel.getByRole('button', { name: 'LF example' }).click()
  const send = panel.locator('.json-actions').getByRole('button', { name: 'Send message' })
  await send.click()
  await expect(last.locator('dd')).toHaveText(['Treasury buys', '25m', '3.08%', 'Desk’s 5M · 14:49 ↗'])
  await last.locator('.report').hover()
  await last.getByRole('button', { name: 'Copy message' }).click()
  await expect(last.locator('c2-copy-button')).toHaveJSProperty('copied', true)
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).type).toBe('LF')
  await panel.getByRole('button', { name: 'Trade example' }).click()
  await send.click()
  await expect(last.locator('c2-badge')).toHaveText('✓ In OMS 14:54')
  await expect(last.locator('dd')).toHaveText(['25m', '3.08%', 'Treasury', 'A-20481'])
  await expect(last.locator('c2-table,c2-line-chart,c2-markdown')).toHaveCount(0)
})
test('split messages leave space opposite the sender and keep wide tables inside the card', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const cards = panel.locator('.report')
  await expect(cards).toHaveCount(5)
  const table = panel.locator('.report[data-type="table"]')
  await expect(table.locator('[slot="cell:1:c1"], [slot="cell:1:c2"]')).toHaveText(['2.760', '2.760'])
  await expect(table.locator('[slot="cell:1:c1"]')).toHaveCSS('text-align', 'end')
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const gaps = await cards.evaluateAll(
      (items, phone) =>
        items.map((card) => {
          const row = card.closest('c2-chat-message')!
          const bounds = row.getBoundingClientRect()
          const box = card.getBoundingClientRect()
          const left = box.left - bounds.left
          const right = bounds.right - box.right
          // On a phone, a table and a chart need the whole width.
          const wide = phone && ['table', 'chart'].includes((card as HTMLElement).dataset.type!)
          return [...(row.getAttribute('align') === 'left' ? [left, right] : [right, left]), wide ? -1 : 16]
        }),
      width < 500,
    )
    for (const [near, far, room] of gaps) {
      expect(Math.abs(near)).toBeLessThan(1)
      expect(far).toBeGreaterThan(room)
    }
  }
  const viewport = panel.locator('c2-table [part=viewport]')
  await expect.poll(() => viewport.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
  expect(await panel.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
  await page.getByRole('button', { name: 'Customize' }).click()
  const alignLeft = page.getByRole('switch', { name: 'Align all messages left' })
  await expect(alignLeft).toBeEnabled()
  await alignLeft.press('Space')
  await expect
    .poll(() =>
      cards.evaluateAll((items) =>
        items.every((card) => Math.abs(card.getBoundingClientRect().left - card.closest('c2-chat-message')!.getBoundingClientRect().left) < 1),
      ),
    )
    .toBe(true)
  // The side no longer says who writes, so the names do, once per row of messages.
  await expect(panel.locator('[slot=title]').first()).toHaveText('Maya Chen')
  await expect(panel.locator('c2-chat-message').nth(2).locator('[slot=title]')).toHaveCount(0)
})

test('left-only mode overrides per-message alignment without changing authors or resetting drafts', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto(brokerPath + '?framework=react')
  const panel = page.locator('.broker-chatroom')
  const rows = panel.locator('c2-chat-message')
  await page.locator('app-broker-chatroom').evaluate((n) => {
    Object.assign(n, {
      initial: [
        { type: 'text', sender: 'Ava', id: 'a', mine: false, align: 'right', text: 'Hi', time: '12:00' },
        { type: 'text', sender: 'Sam', id: 'b', mine: true, align: 'left', text: 'Hello', time: '12:01' },
      ],
    })
  })
  await expect(rows.first()).toHaveAttribute('align', 'right')
  await expect(rows.last()).toHaveAttribute('align', 'left')
  const fills = () => rows.locator('.bubble').evaluateAll((bubbles) => bubbles.map((bubble) => getComputedStyle(bubble).backgroundColor))
  const [incoming, outgoing] = await fills()
  expect(incoming).not.toBe(outgoing)
  const field = panel.getByRole('textbox', { name: 'Message' })
  await field.fill('My draft')
  await page.getByRole('button', { name: 'Customize' }).click()
  const left = page.getByRole('switch', { name: 'Align all messages left' })
  await expect(left).toBeEnabled()
  await left.press('Space')
  await expect(rows.first()).toHaveAttribute('align', 'left')
  expect(await fills()).toEqual([incoming, outgoing])
  await expect(rows.last().locator('c2-inline-edit')).toHaveCount(1)
  await expect(rows.first().locator('c2-inline-edit')).toHaveCount(0)
  await expect(field).toHaveValue('My draft')
  await field.press('Enter')
  await expect(rows).toHaveCount(3)
  await expect(rows.last()).toHaveAttribute('align', 'left')
  expect(await fills()).toEqual([incoming, outgoing, outgoing])
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-feedback]')).toContainText('Prompt copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Align all messages left.')
  await page.getByRole('radio', { name: 'Source' }).click()
  await expect(page.locator('[data-source]:visible pre code')).toContainText('leftOnly: true')
})

test('the server-rendered conversation is readable while the composer waits for hydration', async ({ page }) => {
  let resume!: () => void
  const pause = new Promise<void>((resolve) => {
    resume = resolve
  })
  await page.route(/broker-chatroom\.[^/]+\.js|broker-chatroom\.ts/, async (route) => {
    await pause
    await route.continue()
  })
  const panel = page.locator('.broker-chatroom')
  const field = panel.locator('c2-chat-input textarea')
  try {
    await page.goto(brokerPath, { waitUntil: 'commit' })
    await expect(panel.locator('header strong')).toBeVisible()
    await expect(panel.locator('c2-chat-input')).toHaveAttribute('defer-hydration', '')
    await expect(field).toBeHidden()
  } finally {
    resume()
  }
  await field.fill('Keep this message')
  await page.getByRole('button', { name: 'Receive chart' }).click()
  await expect(panel.locator('c2-chat-message').last().locator('c2-line-chart canvas').first()).toBeVisible()
  await expect(field).toHaveValue('Keep this message')
})

const signupPath = './blocks/validated-signup/'

test('signup focuses invalid fields, prevents duplicate submissions and retains entries for keyboard retry', async ({ page }) => {
  await page.goto('./blocks/')
  await page.getByRole('heading', { name: 'Validated signup' }).getByRole('link').click()
  const signup = page.locator('.validated-signup')
  const name = signup.getByRole('textbox', { name: /Full name/ })
  const email = signup.getByRole('textbox', { name: 'Work email' })
  const company = signup.getByRole('textbox', { name: 'Company' })
  const password = signup.locator('c2-new-password-field input')
  const submit = signup.getByRole('button', { name: 'Create account' })
  const status = signup.locator('[data-signup-status]')
  const panel = signup.locator('c2-status-panel[status="success"]')
  await expect(panel).toBeHidden()
  const fail = page.getByRole('switch', { name: 'Fail next signup' })
  await fail.press('Space')
  await submit.click()
  await expect(name).toBeFocused()
  await expect(name).toHaveAccessibleDescription(/Enter your full name/)
  await expect(company).toHaveAccessibleDescription(/Enter your company/)
  await expect(email).toHaveAccessibleDescription(/Enter your work email/)
  await expect(password).toHaveAccessibleDescription(/Use at least 12 characters/)
  await name.fill('   ')
  await submit.click()
  await expect(name).toBeFocused()
  await name.fill('Sam Rivera')
  await company.fill('   ')
  await submit.click()
  await expect(company).toBeFocused()
  await company.fill('Northwind')
  await email.fill('sam@')
  await submit.press('Enter')
  await expect(email).toBeFocused()
  await expect(fail).toBeChecked()
  await email.fill('sam@example.com')
  await password.fill('short')
  await submit.click()
  await expect(password).toBeFocused()
  await expect(password).toHaveAccessibleDescription(/at least 12 characters/)
  // A script can fill in what the field would not accept.
  await signup.locator('c2-new-password-field').evaluate((field) => Object.assign(field, { value: 'filled in' }) && undefined)
  await submit.click()
  await expect(password).toHaveAccessibleDescription(/Use at least 12 characters/)
  await expect(fail).toBeChecked()
  await password.fill('demo password only')
  const height = (await signup.boundingBox())!.height
  const surface = signup.locator('.c2-text-field').first()
  const background = await surface.evaluate((node) => getComputedStyle(node).backgroundColor)
  await password.press('Enter')
  // Said, not shown: the button that runs shows it, and nothing moves.
  await expect(status).toHaveText('Creating your account…')
  await expect(status).toHaveCSS('width', '1px')
  expect((await signup.boundingBox())!.height).toBe(height)
  await expect(name).not.toBeEditable()
  await expect(surface).toHaveClass(/read-only/)
  await expect(surface).toHaveCSS('background-color', background)
  await expect(email).not.toBeEditable()
  await expect(signup.locator('c2-new-password-field')).toHaveJSProperty('inert', true)
  await expect(fail).not.toBeChecked()
  await signup.locator('form').evaluate((form: HTMLFormElement) => form.requestSubmit())
  await expect(status).toContainText('Check your connection')
  await expect(panel).toBeHidden()
  await expect(name).toHaveValue('Sam Rivera')
  await expect(email).toHaveValue('sam@example.com')
  await expect(company).toHaveValue('Northwind')
  await expect(password).toHaveValue('demo password only')
  await submit.press('Enter')
  await expect(panel).toBeVisible()
  await expect(panel.getByText(/Your account is ready. Log in to get started/)).toBeVisible()
  await expect(page).toHaveURL(/blocks\/validated-signup\/$/)
  await expect(panel.getByRole('heading', { name: 'Welcome to Wayline!' })).toBeVisible()
  await expect(panel.locator('[slot=title]')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(panel.getByRole('link', { name: 'Log in' })).toBeFocused()
  await expect(submit).toBeHidden()
  await expect(password).toHaveValue('')
  await page.getByRole('button', { name: 'Reset preview' }).click()
  await expect(name).toHaveValue('')
  await expect(email).toHaveValue('')
  await expect(status).toBeEmpty()
  await expect(panel).toBeHidden()
  await expect(signup.getByText('Already have an account?')).toBeVisible()
})

test('signup reset cancels a pending callback and ignores a late completion', async ({ page }) => {
  await page.goto(signupPath)
  const app = page.locator('app-validated-signup')
  await app.getByRole('textbox', { name: /Full name/ }).fill('Sam')
  await app.getByRole('textbox', { name: 'Company' }).fill('Northwind')
  await app.locator('c2-new-password-field input').fill('demo password only')
  await app.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
  await app.evaluate((node) => {
    Object.assign(node, {
      onSignup: (_: unknown, signal: AbortSignal) =>
        new Promise<void>((resolve) => {
          signal.addEventListener('abort', () => {
            node.setAttribute('data-aborted', 'yes')
            resolve()
          })
        }),
    })
  })
  await app.getByRole('button', { name: 'Create account' }).click()
  await expect(app.locator('[data-signup-status]')).toHaveText('Creating your account…')
  await page.getByRole('button', { name: 'Reset preview' }).click()
  await expect(app).toHaveAttribute('data-aborted', 'yes')
  await expect(app.locator('[data-signup-status]')).toBeEmpty()
  await expect(app.getByRole('textbox', { name: 'Work email' })).toHaveValue('')
})

test('signup keeps validation timing across frameworks and keeps private entries out of both clipboard actions', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.goto(signupPath + '?framework=html')
  await page.getByRole('button', { name: 'Customize' }).click()
  await page.getByRole('button', { name: 'When to show errors' }).click()
  await page.locator('[data-timing] c2-list-item[value=input]').click()
  const signup = page.locator('.validated-signup')
  const email = signup.getByRole('textbox', { name: 'Work email' })
  await signup.getByRole('textbox', { name: 'Company' }).fill('Private Industries')
  await signup.locator('c2-new-password-field input').fill('private demo password')
  await email.fill('private@')
  await expect(email).toHaveAccessibleDescription(/Use a complete email address/)
  await page.getByRole('button', { name: 'Framework' }).click()
  await page.locator('[data-framework] c2-list-item[value=react]').click()
  await expect(page.locator('[data-filename]').first()).toHaveText('ValidatedSignup.tsx')
  await page.getByRole('radio', { name: 'Source' }).click()
  const viewer = page.locator('[data-source]:visible')
  await viewer.getByRole('button', { name: 'Copy code' }).click()
  await expect(viewer.getByRole('button', { name: 'Copied' })).toBeVisible()
  const code = await page.evaluate(() => navigator.clipboard.readText())
  expect(code).toContain("defaultTiming: Timing = 'input'")
  expect(code).not.toMatch(/private@|Private Industries|private demo password|Simulated failure/)
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-feedback]')).toContainText('Prompt copied')
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('while typing')
  expect(prompt).toContain('/blocks/validated-signup/react.json')
  expect(prompt).not.toMatch(/private@|Private Industries|private demo password|<c2-form|Simulated failure/)
  await page.getByRole('radio', { name: 'Preview' }).click()
  await expect(email).toHaveValue('private@')
})

test('signup fits a narrow dark screen and supports manual prompt copy after source retry', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    localStorage.setItem('c2n-theme', 'dark')
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await page.route('**/validated-signup/html.json', (route) => route.fulfill({ status: 503 }), { times: 1 })
  await page.goto(signupPath)
  await page.getByRole('button', { name: 'Retry loading' }).click()
  const signup = page.locator('.validated-signup')
  await signup.getByRole('button', { name: 'Create account' }).click()
  await expect(signup.getByRole('textbox', { name: /Full name/ })).toBeFocused()
  expect(await signup.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  const request = page.locator('[data-request]')
  await expect(request).toBeFocused()
  await expect(request.locator('pre code')).toContainText('/blocks/validated-signup/html.json')
  // On a low screen the prompt scrolls, with the keyboard too.
  await page.setViewportSize({ width: 360, height: 300 })
  const body = page.getByRole('group', { name: 'AI Prompt' })
  await expect(body).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(body).toBeFocused()
  await page.keyboard.press('End')
  await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
})

for (const rejected of [false, true]) {
  test('signup leaves focus on the toolbar after ' + (rejected ? 'a field rejection' : 'success'), async ({ page }) => {
    await page.goto(signupPath)
    const signup = page.locator('.validated-signup')
    const email = signup.getByRole('textbox', { name: 'Work email' })
    await signup.getByRole('textbox', { name: /Full name/ }).fill('Sam')
    await signup.getByRole('textbox', { name: 'Company' }).fill('Northwind')
    await signup.locator('c2-new-password-field input').fill('demo password only')
    await email.fill(rejected ? 'taken@example.com' : 'sam@example.com')
    await signup.getByRole('button', { name: 'Create account' }).click()
    await expect(signup.locator('[data-signup-status]')).toHaveText('Creating your account…')
    const customize = page.getByRole('button', { name: 'Customize' })
    await customize.focus()
    if (rejected) {
      await expect(email).toHaveAccessibleDescription(/already has an account/)
      await expect(signup.locator('c2-form')).toHaveJSProperty('dirty', true)
    } else {
      await expect(signup.locator('c2-status-panel').getByText(/Your account is ready. Log in to get started/)).toBeVisible()
    }
    await expect(customize).toBeFocused()
  })
}

test('signup explains a rejected email and accepts a correction without clearing other fields', async ({ page }) => {
  await page.goto(signupPath)
  const signup = page.locator('.validated-signup')
  const email = signup.getByRole('textbox', { name: 'Work email' })
  const password = signup.locator('c2-new-password-field input')
  await signup.getByRole('textbox', { name: 'Full name' }).fill('Sam')
  await signup.getByRole('textbox', { name: 'Company' }).fill('Northwind')
  await email.fill('taken@example.com')
  await password.fill('demo password only')
  await signup.getByRole('button', { name: 'Show password' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await signup.getByRole('button', { name: 'Create account' }).click()
  await expect(email).toHaveAccessibleDescription(/already has an account/)
  await expect(email).toBeFocused()
  const instead = signup.getByRole('link', { name: 'Log in instead' })
  await expect(instead).toHaveAttribute('href', /\/blocks\/validated-signup\/login\/$/)
  await expect(password).toHaveValue('demo password only')
  // The offer is about this email only: another field keeps it, another email or another reason does not.
  await signup.getByRole('textbox', { name: 'Full name' }).fill('Sam Rivera')
  await expect(instead).toBeVisible()
  await email.fill('sam@gmail.com')
  await expect(instead).toHaveCount(0)
  await page.locator('app-validated-signup').evaluate((app) => {
    const { onSignup } = app as unknown as { onSignup: (values: { email: string }, signal: AbortSignal) => Promise<void> }
    const refuse = async (values: { email: string }, signal: AbortSignal) => {
      if (values.email.endsWith('gmail.com')) throw { email: 'Use your work email.' }
      return onSignup(values, signal)
    }
    Object.assign(app, { onSignup: refuse })
  })
  await email.press('Enter')
  await expect(email).toHaveAccessibleDescription(/Use your work email/)
  await expect(instead).toHaveCount(0)
  await email.fill('sam@example.com')
  await email.press('Enter')
  const panel = signup.locator('c2-status-panel')
  await expect(panel.getByText(/Your account is ready. Log in to get started/)).toBeVisible()
  await expect(panel.locator('[slot=title]')).toBeFocused()
  await expect(password).toHaveAttribute('type', 'password')
  await expect(password).toHaveValue('')
})

for (const focuses of [true, false])
  test(`signup brings a failure into view on a phone${focuses ? '' : ' that does not focus what is tapped'}`, async ({ page }) => {
    // Safari leaves the focus on the page when a button is tapped.
    if (!focuses) await page.addInitScript(() => addEventListener('mousedown', (event) => event.preventDefault(), true))
    await page.setViewportSize({ width: 360, height: 640 })
    await page.goto(signupPath)
    const signup = page.locator('.validated-signup')
    await signup.getByRole('textbox', { name: 'Full name' }).fill('Sam')
    await signup.getByRole('textbox', { name: 'Company' }).fill('Northwind')
    await signup.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
    await signup.locator('c2-new-password-field input').fill('demo password only')
    await page.getByRole('switch', { name: 'Fail next signup' }).press('Space')
    const submit = signup.getByRole('button', { name: 'Create account' })
    await submit.evaluate((button) => {
      const host = (button.getRootNode() as ShadowRoot).host
      host.scrollIntoView({ block: 'end' })
    })
    if (!focuses) await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await submit.click()
    await expect(signup.locator('[data-signup-status].error')).toBeInViewport({ ratio: 1 })
    if (focuses) await expect(submit).toBeFocused()
  })

test('signup links to the local login demo without passing credentials', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(signupPath)
  const signup = page.locator('.validated-signup')
  const panel = signup.locator('c2-status-panel[status="success"]')
  const login = signup.getByRole('link', { name: 'Log in' })
  await expect(signup.getByText('Already have an account?')).toBeVisible()
  await expect(login).toHaveAttribute('href', /\/blocks\/validated-signup\/login\/$/)
  await signup.getByRole('textbox', { name: /Full name/ }).fill('Sam')
  await signup.getByRole('textbox', { name: 'Company' }).fill('Northwind')
  await signup.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
  await signup.locator('c2-new-password-field input').fill('demo password only')
  await signup.getByRole('button', { name: 'Create account' }).press('Enter')
  await expect(panel.getByRole('heading', { name: 'Welcome to Wayline!' })).toBeVisible()
  await expect(panel.locator('[slot=title]')).toBeFocused()
  await expect(signup.getByText('Already have an account?')).toBeHidden()
  await expect(login).toHaveCSS('min-height', '46px')
  expect(await signup.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await login.press('Enter')
  await expect(page).toHaveURL(/\/blocks\/validated-signup\/login\/$/)
  await expect(page.getByRole('heading', { name: 'Log in to Wayline' })).toBeVisible()
  const email = page.getByRole('textbox', { name: 'Work email' })
  const password = page.locator('c2-password-field input')
  await expect(email).toHaveValue('')
  await expect(password).toHaveValue('')
  await page.getByRole('button', { name: 'Log in' }).click()
  await expect(email).toHaveAccessibleDescription(/email you signed up with/)
  await email.fill('test@example.com')
  await password.fill('demo password only')
  await password.press('Enter')
  await expect(page.getByText('Demo complete. Nobody was logged in.')).toBeVisible()
  await expect(password).toHaveCount(0)
  await page.reload()
  await page.getByRole('link', { name: 'Create an account' }).click()
  await expect(page).toHaveURL(/\/blocks\/validated-signup\/$/)
})

test('chart-from-table follows selected and filtered rows in a narrow preview', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.setViewportSize({ width: 390, height: 900 })
  await page.goto('./blocks/chart-from-table/?framework=html')
  const block = page.locator('.chart-from-table')
  const table = block.locator('c2-table')
  const chart = block.locator('c2-bar-chart')
  const scope = block.locator('c2-select')
  await expect(block.locator('[data-chart-status]')).toHaveText('6 records')
  await table.locator('.row--body[data-row-key="1"] c2-checkbox').click()
  await scope.locator('button#button').click()
  await scope.locator('c2-list-item[value="selected"]').click()
  await expect(chart).toHaveJSProperty('data', [{ region: 'Europe', amount: 1200 }])
  await expect(block.locator('[data-chart-status]')).toHaveText('1 record')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('radio', { name: 'Source' }).click()
  await page.locator('#block-file c2-tab[label="Styles"]').click()
  const viewer = page.locator('[data-source]:visible')
  await expect(viewer.locator('[slot="title"]')).toHaveText('chart-from-table.css')
  await viewer.getByRole('button', { name: 'Copy code' }).click()
  await expect(viewer.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('.chart-from-table')
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-feedback]')).toContainText('Prompt copied')
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('/blocks/chart-from-table/html.json')
  expect(prompt).toContain('filtered or selected records')
  expect(prompt).not.toMatch(/<c2-|import |```|Acme/)
  await page.getByRole('radio', { name: 'Preview' }).click()
  await expect(block.locator('[data-chart-status]')).toHaveText('1 record')
  await table.evaluate((element: Table) => {
    const read = element.getExportData.bind(element)
    element.getExportData = (options) => {
      element.getExportData = read
      return new Promise((_, reject) => options?.signal?.addEventListener('abort', () => reject(options.signal!.reason), { once: true }))
    }
    element.setSearch('Brio')
  })
  await expect(block.locator('[data-chart-status]')).toHaveText('Updating chart…')
  await block.evaluate((element) => {
    const host = (element.getRootNode() as ShadowRoot).host
    const parent = host.parentNode!
    const next = host.nextSibling
    host.remove()
    parent.insertBefore(host, next)
  })
  await expect(block.locator('[data-chart-status]')).toHaveText('1 record')
})

test('code-walkthrough keeps its place while settings and views change', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 800 })
  await page.goto('./blocks/code-walkthrough/?framework=react')
  const block = page.locator('.code-walkthrough')
  const viewer = block.locator('.walkthrough-panel c2-code-viewer')
  const title = viewer.locator('[slot="title"]')
  await expect(title).toHaveText('orders.ts')
  await block.getByRole('link', { name: 'Show the count' }).press('Enter')
  const heading = block.getByRole('heading', { name: 'Show the count' })
  await expect(heading).toBeFocused()
  await expect(title).toHaveText('search.ts')
  await expect(viewer).toHaveJSProperty('highlightLines', '6-7')
  // The heading and the code both clear the sticky site header.
  const header = (await page.locator('.site-header').boundingBox())!
  for (const part of [heading, block.locator('c2-table-of-contents')]) expect((await part.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height)
  await expect(viewer).toBeInViewport({ ratio: 1 })
  await expect(page).toHaveURL(/code-walkthrough\/\?framework=react$/)

  await page.getByRole('button', { name: 'Customize' }).click()
  await page.getByRole('switch', { name: 'Show line numbers' }).press('Space')
  await expect(viewer).toHaveJSProperty('lineNumbers', false)
  await page.getByRole('radio', { name: 'Source' }).click()
  const source = page.locator('[data-source]:visible')
  await source.getByRole('button', { name: 'Copy code' }).click()
  await expect(source.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('{ lineNumbers: false, wrap: true }')
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect(page.locator('[data-feedback]')).toContainText('Prompt copied')
  const prompt = await page.evaluate(() => navigator.clipboard.readText())
  expect(prompt).toContain('/blocks/code-walkthrough/react.json')
  expect(prompt).toContain('line numbers be shown (currently off)')
  expect(prompt).not.toMatch(/<c2-|import |```|searchOrders/)
  await page.getByRole('radio', { name: 'Preview' }).click()
  await expect(viewer).toHaveJSProperty('lineNumbers', false)
  await page.getByRole('button', { name: 'Reset defaults' }).click()
  await expect(viewer).toHaveJSProperty('lineNumbers', true)
})

test('code-walkthrough puts each excerpt after its explanation on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('./blocks/code-walkthrough/')
  const block = page.locator('.code-walkthrough')
  await expect(block.locator('.walkthrough-panel')).toBeHidden()
  await expect(block.locator('.walkthrough-excerpt:visible')).toHaveCount(3)
  const second = block.locator('.walkthrough-step').nth(1)
  await expect(second.locator('c2-code-viewer')).toHaveJSProperty('startLine', 7)
  await expect(second.locator('c2-code-viewer')).toContainText('orders.ts')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('code-walkthrough fits long guides and short windows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 520 })
  await page.goto('./blocks/code-walkthrough/')
  const host = page.locator('app-code-walkthrough')
  const viewer = host.locator('.walkthrough-panel c2-code-viewer')
  await expect(viewer.locator('.highlighted')).toHaveCount(2)
  await host.evaluate((element: HTMLElement & { initial: unknown }) => {
    const code = Array.from({ length: 40 }, (_, i) => `const value${i} = ${i}`).join('\n')
    element.initial = {
      title: 'Long guide',
      intro: 'Eight steps',
      files: { 'long.ts': { language: 'typescript', code }, 'one.ts': { language: 'typescript', code: "text.split('\\n')" } },
      steps: Array.from({ length: 8 }, (_, i) => {
        const line = i === 7 ? 1 : i * 5 + 1
        return { id: `s${i}`, title: `Step ${i}`, body: 'Text', file: i === 7 ? 'one.ts' : 'long.ts', lines: [line, line] }
      }),
    }
  })
  await host.getByRole('link', { name: 'Step 3' }).press('Enter')
  await expect(viewer).toHaveJSProperty('highlightLines', '16-16')
  // The panel scrolls the file to line 16.
  await expect(viewer.locator('.highlighted')).toHaveText('const value15 = 15')
  await expect(viewer.locator('.highlighted')).toBeInViewport({ ratio: 1 })
  await expect(host.getByRole('heading', { name: 'Step 3' })).toBeFocused()
  await expect(viewer).toBeInViewport({ ratio: 1 })
  const heights = await host.locator('.walkthrough-columns').evaluate((columns) => {
    const height = (selector: string) => columns.querySelector(selector)!.getBoundingClientRect().height
    const panel = columns.querySelector('.walkthrough-panel')!.getBoundingClientRect()
    const code = columns.querySelector('.walkthrough-panel c2-code-viewer')!.getBoundingClientRect()
    return { step: height('.walkthrough-step:last-child'), pinned: code.bottom - panel.top }
  })
  expect(heights.pinned).toBeLessThanOrEqual(heights.step)
  await host.getByRole('link', { name: 'Step 7' }).press('Enter')
  await expect(viewer.locator('[slot="title"]')).toHaveText('one.ts')
  await expect(viewer.locator('.line').first()).toHaveText("text.split('\\n')")
})

test('code-walkthrough stops at every step in a tall window with nothing after it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 })
  await page.goto('./blocks/code-walkthrough/')
  const host = page.locator('app-code-walkthrough')
  await expect(host.locator('.walkthrough-panel .highlighted')).toHaveCount(2)
  await page.locator('.instructions').evaluate((element) => element.remove())
  const seen = await host.evaluate(async (element) => {
    const toc = element.shadowRoot!.querySelector('c2-table-of-contents')!
    const ids: (string | null)[] = []
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    for (let top = 0; top <= document.documentElement.scrollHeight; top += 40) {
      scrollTo({ top, behavior: 'instant' })
      await frame()
      await frame()
      if (ids.at(-1) !== toc.activeId) ids.push(toc.activeId)
    }
    return ids
  })
  expect(seen).toEqual(['step-read', 'step-filter', 'step-count'])
})

test('code-walkthrough pins the code within a scrolling container', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./blocks/code-walkthrough/')
  const host = page.locator('app-code-walkthrough')
  const viewer = host.locator('.walkthrough-panel c2-code-viewer')
  await expect(viewer.locator('.highlighted')).toHaveCount(2)
  await host.evaluate((element: HTMLElement & { offset: number }) => {
    element.offset = 16
    const before = document.createElement('div')
    before.style.height = '700px'
    element.closest('#block-preview')!.prepend(before)
    element.closest<HTMLElement>('#block-preview')!.style.cssText = 'height: 400px; overflow-y: auto; --walkthrough-height: 400px'
  })
  // Content before the walkthrough stays in view: only the reader scrolls the container.
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(await page.locator('#block-preview').evaluate((element) => element.scrollTop)).toBe(0)
  await host.getByRole('link', { name: 'Filter the orders' }).press('Enter')
  await expect(viewer).toHaveJSProperty('highlightLines', '7-9')
  await expect
    .poll(() =>
      host.evaluate((element) => {
        const code = element.shadowRoot!.querySelector('.walkthrough-panel c2-code-viewer')!
        const pane = element.closest('#block-preview')!.getBoundingClientRect()
        const box = code.getBoundingClientRect()
        return box.top >= pane.top && box.bottom <= pane.bottom
      }),
    )
    .toBe(true)
})

test('code-walkthrough keeps the other setting when one changes before the preview loads', async ({ page }) => {
  await page.goto('./blocks/code-walkthrough/?framework=react')
  await expect(page.locator('[data-filename]').first()).toHaveText('CodeWalkthrough.tsx')
  // Until its island loads, the preview element has no settings of its own.
  await expect(page.locator('app-code-walkthrough .highlighted').first()).toBeAttached()
  await page.locator('app-code-walkthrough').evaluate((element) => Object.defineProperty(element, 'display', { value: undefined, writable: true }))
  await page.getByRole('button', { name: 'Customize' }).click()
  await page.getByRole('switch', { name: 'Show line numbers' }).press('Space')
  await expect(page.getByRole('switch', { name: 'Wrap long lines' })).toBeChecked()
  const code = await page
    .locator('[data-source]')
    .first()
    .evaluate((element: HTMLElementTagNameMap['c2-code-viewer']) => element.code)
  expect(code).toContain('{ lineNumbers: false, wrap: true }')
})

test('code-walkthrough scrolls the pinned code to the lines of each step', async ({ page }) => {
  // A phone in landscape: the panel has room for about four lines.
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('./blocks/code-walkthrough/')
  const host = page.locator('app-code-walkthrough')
  const viewer = host.locator('.walkthrough-panel c2-code-viewer')
  await expect(viewer.locator('.highlighted')).toHaveCount(2)
  const shown = () =>
    viewer.evaluate((element) => {
      const body = element.shadowRoot!.querySelector('[part="body"]')!.getBoundingClientRect()
      const lines = [...element.shadowRoot!.querySelectorAll('.highlighted')].map((line) => line.getBoundingClientRect())
      const middle = (lines[0].top + lines.at(-1)!.bottom) / 2
      return lines.length > 0 && middle > body.top && middle < body.bottom
    })
  await host.getByRole('link', { name: 'Filter the orders' }).press('Enter')
  await expect(viewer.locator('.highlighted')).toHaveCount(3)
  await expect.poll(shown).toBe(true)
  // A window that only changes height, as when a browser toolbar collapses, leaves the reader's own scrolling alone.
  const position = () =>
    viewer.evaluate((element) => {
      const { scrollTop, scrollLeft } = element.shadowRoot!.querySelector('[part="body"]')!
      return { scrollTop, scrollLeft }
    })
  await viewer.evaluate((element) => element.shadowRoot!.querySelector('[part="body"]')!.scrollTo(0, 5))
  await page.setViewportSize({ width: 844, height: 300 })
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect((await position()).scrollTop).toBe(5)
  // Even under a sticky header, a few lines fit.
  expect((await viewer.boundingBox())!.height).toBeGreaterThan(96)
  await expect(viewer).toBeInViewport({ ratio: 0.9 })
  // A parent that passes a new callback and equal settings does not move the code either.
  await host.evaluate(async (element: HTMLElement & { onStepChange: unknown; display: object; updateComplete: Promise<unknown> }) => {
    element.onStepChange = () => {}
    element.display = { ...element.display }
    await element.updateComplete
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  expect((await position()).scrollTop).toBe(5)
  // Without wrapping, the next step starts at the beginning of its lines.
  await host.evaluate((element: HTMLElement & { display: unknown }) => (element.display = { lineNumbers: true, wrap: false }))
  await expect(viewer).toHaveJSProperty('wrap', false)
  await expect.poll(shown).toBe(true)
  await viewer.evaluate((element) => element.shadowRoot!.querySelector('[part="body"]')!.scrollTo(40, 0))
  expect((await position()).scrollLeft).toBeGreaterThan(0)
  // The reader's own scrolling in one step does not hide the lines of the next.
  await viewer.evaluate((element) => element.shadowRoot!.querySelector('[part="body"]')!.scrollBy(0, 9999))
  await host.getByRole('link', { name: 'Read the query' }).press('Enter')
  await expect(viewer.locator('.highlighted')).toHaveCount(2)
  await expect.poll(shown).toBe(true)
  expect((await position()).scrollLeft).toBe(0)
  // The list holds a link's step until its scroll ends: wait until the page has been still for a while.
  await page.evaluate(async () => {
    let [top, since] = [scrollY, performance.now()]
    while (performance.now() - since < 400) {
      await new Promise(requestAnimationFrame)
      if (scrollY !== top) [top, since] = [scrollY, performance.now()]
    }
  })
  // Turning the phone keeps the step, and shows its lines in the panel that appears.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(viewer).toBeHidden()
  await host.getByRole('heading', { name: 'Filter the orders' }).evaluate((element) => element.scrollIntoView({ behavior: 'instant' }))
  await expect(viewer).toHaveJSProperty('highlightLines', '7-9')
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(viewer).toBeVisible()
  await expect(viewer).toHaveJSProperty('highlightLines', '7-9')
  await expect.poll(shown).toBe(true)
})

test('code-walkthrough keeps its list and code together after being hidden, and reports only steps the reader reached', async ({ page }) => {
  await page.goto('./blocks/code-walkthrough/')
  const host = page.locator('app-code-walkthrough')
  const viewer = host.locator('.walkthrough-panel c2-code-viewer')
  await expect(viewer.locator('.highlighted')).toHaveCount(2)
  await host.evaluate((element: HTMLElement & { onStepChange: unknown }) => {
    const read: string[] = []
    Object.assign(window, { read })
    element.onStepChange = (step: { id: string }) => read.push(step.id)
  })
  // Scrolled there, not followed a link: the list holds a link's step until its scroll ends.
  await host
    .getByRole('heading', { name: 'Show the count' })
    .evaluate((element) => scrollBy({ top: element.getBoundingClientRect().top - 88, behavior: 'instant' }))
  await expect(viewer).toHaveJSProperty('highlightLines', '6-7')
  await host.evaluate((element) => (element.style.display = 'none'))
  await expect.poll(() => host.locator('c2-table-of-contents').evaluate((element) => element.activeId)).toBe('step-read')
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  expect(await page.evaluate(() => (window as unknown as { read: string[] }).read)).toEqual(['count'])
  await host.evaluate((element) => (element.style.display = ''))
  await expect(host.getByRole('link', { name: 'Read the query' })).toHaveAttribute('aria-current', 'true')
  await expect(viewer).toHaveJSProperty('highlightLines', '4-5')
  // The first step is reported once the reader is back at it, not while the block was hidden.
  const read = () => page.evaluate(() => (window as unknown as { read: string[] }).read)
  await expect.poll(read).toEqual(['count', 'read'])
  // Removed just after it is shown again, it reports nothing more.
  await host
    .getByRole('heading', { name: 'Show the count' })
    .evaluate((element) => scrollBy({ top: element.getBoundingClientRect().top - 88, behavior: 'instant' }))
  await expect.poll(read).toEqual(['count', 'read', 'count'])
  await host.evaluate((element) => (element.style.display = 'none'))
  await expect.poll(() => host.locator('c2-table-of-contents').evaluate((element) => element.activeId)).toBe('step-read')
  await host.evaluate(async (element) => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    element.style.display = ''
    await frame()
    element.remove()
    for (let i = 0; i < 4; i++) await frame()
  })
  expect(await read()).toEqual(['count', 'read', 'count'])
})

test('login recovers from refusals, switches ways and exports the chosen ones', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await page.setViewportSize({ width: 360, height: 900 })
  await page.goto('./blocks/login/?framework=react')
  const preview = page.locator('[data-login-preview]')
  const login = preview.locator('.login-card')
  const email = login.getByRole('textbox', { name: 'Work email' })
  const password = login.locator('c2-password-field input')
  const status = login.locator('[data-login-status]')
  const button = (name: string) => login.getByRole('button', { name, exact: true })
  await expect(preview.locator('astro-island[ssr]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  await email.fill('sam@example.com')
  await password.fill('wrong')
  await button('Log in').press('Enter')
  // Said, not shown: the button that runs shows it, and nothing moves.
  await expect(status).toHaveText('Logging you in…')
  await expect(status).toHaveCSS('width', '1px')
  await expect(status).toHaveText(/don’t match/)
  expect((await status.boundingBox())!.width).toBeGreaterThan(200)
  await expect(button('Log in')).toBeFocused()
  await expect(password).toHaveValue('wrong')

  await preview.getByRole('switch', { name: /Fail/ }).press('Space')
  await button('Use a passkey').click()
  await expect(status).toHaveText('Waiting for your passkey…')
  await expect(status).toHaveText(/couldn’t reach the service/)

  // Leaving a view cancels its request: the late answer changes nothing.
  await password.fill('right password')
  await button('Log in').click()
  await expect(button('Use a passkey')).toBeDisabled()
  await button('Email me a code').click()
  await expect(login.getByRole('heading', { name: 'Log in with a code' })).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(login.getByRole('heading', { name: 'Log in with a code' })).toBeVisible()

  await button('Email me a code').click()
  await expect(login.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await expect(login.locator('c2-otp-input input').first()).toBeFocused()
  const [form, code] = await Promise.all(['form', 'c2-otp-input'].map((selector) => login.locator(selector).boundingBox()))
  expect(code!.x + code!.width).toBeLessThanOrEqual(form!.x + form!.width)
  await page.keyboard.type('000000')
  await button('Log in').click()
  await expect(login.getByText('That code is wrong or has expired. Check it, or resend it.', { exact: true })).toBeVisible()
  await expect(login.locator('.login-intro')).toHaveText('If sam@example.com has an account, a code is on its way.')
  // The refused code left the field, so the next one can be typed at once.
  await expect(login.locator('c2-otp-input input').first()).toBeFocused()
  await page.keyboard.type('123')
  await expect(login.locator('c2-otp-input')).toHaveJSProperty('value', '123')
  await button('Resend code').click()
  // The button says so in its own place, and takes no further click for a while.
  await expect(status).toHaveText('If sam@example.com has an account, a new code is on its way.')
  await expect(login.locator('.login-label').first()).toHaveAttribute('data-sent', 'Sent again')
  await expect(login.locator('.login-intro')).toHaveText('If sam@example.com has an account, a code is on its way.')
  await expect(login.locator('c2-otp-input input').first()).toBeFocused()
  await expect(login.locator('c2-otp-input')).toHaveJSProperty('value', '')
  await login.locator('.login-actions c2-button').first().click()
  await expect(status).toHaveText('If sam@example.com has an account, a new code is on its way.')
  // Another address starts over.
  await button('Use another email').click()
  await email.fill('kim@example.com')
  await button('Email me a code').click()
  await expect(login.locator('.login-intro')).toHaveText('If kim@example.com has an account, a code is on its way.')

  // The request for a reset link ends with the next step, not with the form.
  await preview.getByRole('button', { name: 'Reset' }).click()
  await button('Forgot your password?').click()
  await email.fill('sam@example.com')
  await button('Send the link').click()
  await expect(login.getByRole('heading', { name: 'Check your email' })).toBeFocused()
  await expect(login.locator('.login-intro')).toHaveText('If sam@example.com has an account, a link to choose a new password is on its way.')
  await expect(login.getByRole('textbox')).toHaveCount(0)
  await preview.getByRole('switch', { name: /Fail/ }).press('Space')
  await button('Send it again').click()
  await expect(status).toHaveText(/couldn’t send it again/)
  await expect(button('Send it again')).toBeFocused()
  await button('Send it again').click()
  await expect(status).toContainText('a new link to choose a new password')
  await expect(login.locator('[data-sent]')).toHaveCount(1)
  await expect(login.getByRole('button', { name: /^Send it again/ })).toBeFocused()
  // Then its label comes back.
  await expect(login.locator('[data-sent]')).toHaveCount(0)
  await expect(button('Send it again')).toBeFocused()
  await button('Back to log in').click()
  await expect(email).toHaveValue('sam@example.com')
  await preview.getByRole('button', { name: 'Reset' }).click()
  await expect(login.getByRole('heading', { name: 'Log in to Wayline' })).toBeVisible()
  await email.fill('sam@example.com')
  await password.fill('half typed')
  await preview.getByRole('button', { name: 'Reset' }).click()
  await expect(password).toHaveValue('')
  await expect(email).toHaveValue('')

  await page.getByRole('button', { name: 'Customize' }).click()
  await page.getByRole('switch', { name: 'Passkey' }).press('Space')
  await expect(button('Use a passkey')).toHaveCount(0)
  await expect
    .poll(() => page.locator('[data-source]').evaluateAll((viewers) => viewers.map((viewer) => (viewer as HTMLElement & { code: string }).code).join()))
    .toContain('{ code: true, passkey: false }')
  await page.getByRole('button', { name: 'AI Prompt' }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Start with a password and a 6-digit code sent by email.')
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain('sam@example.com')
})

test('account security runs two actions at once, and one of them failing leaves the other alone', async ({ page }) => {
  await page.goto('./blocks/account-security/')
  const preview = page.locator('[data-account-preview]')
  const button = (name: string) => preview.getByRole('button', { name, exact: true })
  await expect(preview.locator('astro-island[ssr]')).toHaveCount(0)
  await preview.getByRole('switch', { name: /Fail/ }).press('Space')
  await button('Log out Safari on iPhone').click()
  await button('Log out Firefox on Windows').click()
  await button('Add a passkey').click()
  await expect(preview.locator('header').first()).toContainText('Waiting for your passkey…')
  await expect(preview.locator('li strong')).toHaveText(['MacBook Pro', 'Demo passkey', 'Chrome on macOS', 'Safari on iPhone'])
  await expect(preview.locator('li[data-kind=phone]').getByText('Couldn’t log out.')).toBeVisible()
  await expect(preview.locator('header').first()).not.toContainText('Waiting')
})

test('account security takes no click while a row folds away under the pointer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('./blocks/account-security/')
  const preview = page.locator('[data-account-preview]')
  await expect(preview.locator('astro-island[ssr]')).toHaveCount(0)
  await preview.getByRole('button', { name: 'Log out Safari on iPhone' }).click()
  await expect(preview.locator('ul').last()).toHaveCSS('pointer-events', 'none')
  await expect(preview.locator('li[data-kind=phone]')).toHaveCount(0)
  await expect(preview.locator('ul').last()).toHaveCSS('pointer-events', 'auto')
  await expect(preview.getByRole('button', { name: 'Log out Firefox on Windows' })).toBeEnabled()
  // The row comes back whole when the preview is reset while it folds.
  await preview.getByRole('button', { name: 'Reset' }).click()
  const phone = preview.locator('li[data-kind=phone]')
  const height = (await phone.boundingBox())!.height
  await preview.getByRole('button', { name: 'Log out Safari on iPhone' }).click()
  await expect(phone).toHaveAttribute('data-leaving')
  await preview.getByRole('button', { name: 'Reset' }).click()
  await expect(phone).not.toHaveAttribute('data-leaving')
  await expect.poll(async () => (await phone.boundingBox())?.height).toBe(height)
})

test('account security asks once for a double click, and forgets a failure that no button can try again', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./blocks/account-security/')
  const preview = page.locator('[data-account-preview]')
  const button = (name: string) => preview.getByRole('button', { name, exact: true })
  const yes = page.getByRole('button', { name: 'Log out', exact: true })
  await expect(preview.locator('astro-island[ssr]')).toHaveCount(0)
  await preview.getByRole('switch', { name: /Fail/ }).press('Space')
  await button('Log out other devices').evaluate((inner) => {
    inner.click()
    inner.click()
  })
  await expect(page.getByRole('alertdialog')).toHaveCount(1)
  await yes.click()
  await expect(preview.getByText('Couldn’t log out your other devices.', { exact: true })).toBeVisible()
  await button('Log out Safari on iPhone').click()
  await button('Log out Firefox on Windows').click()
  await expect(preview.getByText('Only this device is logged in.')).toBeVisible()

  // A block that starts again takes the same action at once, whatever became of the first request.
  await preview.getByRole('button', { name: 'Reset' }).click()
  await button('Log out Safari on iPhone').click()
  await preview.getByRole('button', { name: 'Reset' }).click()
  await button('Log out Safari on iPhone').click()
  await expect(preview.locator('li[data-kind=phone]')).toContainText('Logging out…')
  await expect(preview.locator('li[data-kind=phone]')).toHaveCount(0)

  // Everything fails or ends out of order: the rows leave first, so the late failure has nothing to say.
  await page.evaluate(() => {
    const devices = [
      { id: 'a', name: 'This one', detail: '', kind: 'computer', current: true },
      { id: 'b', name: 'Other', detail: '', kind: 'phone' },
    ]
    const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time))
    const onLogOutOthers = () => wait(600).then(() => Promise.reject(new Error('Offline')))
    document.body.append(
      Object.assign(document.createElement('app-account-security'), {
        id: 'late-failure',
        initial: { passkeys: [], devices },
        onLogOut: () => wait(400),
        onLogOutOthers,
      }),
    )
  })
  const late = page.locator('#late-failure')
  await late.getByRole('button', { name: 'Log out other devices' }).click()
  await late.getByRole('button', { name: 'Log out Other', exact: true }).evaluate((inner) => inner.click())
  await yes.last().click()
  await expect(late.getByText('Only this device is logged in.')).toBeVisible()
  await page.waitForTimeout(800) // past the failure
  await expect(late.locator('.failed')).toHaveCount(0)

  // What the service accepts while the block is moved in the page still leaves the list.
  await page.evaluate(() => {
    const devices = [
      { id: 'a', name: 'This one', detail: '', kind: 'computer', current: true },
      { id: 'b', name: 'Other', detail: '', kind: 'phone' },
    ]
    const onLogOut = (id: string, signal: AbortSignal) => {
      signal.addEventListener('abort', () => Object.assign(window, { aborted: signal.reason.name }))
      return new Promise((resolve) => setTimeout(resolve, 300))
    }
    document.body.append(
      Object.assign(document.createElement('app-account-security'), {
        id: 'moved',
        initial: { passkeys: [], devices },
        onLogOut,
        onLogOutOthers: async () => {},
      }),
    )
  })
  const moved = page.locator('#moved')
  await moved.getByRole('button', { name: 'Log out Other', exact: true }).click()
  await moved.evaluate((app) => document.body.prepend(app))
  await expect(moved.getByRole('listitem')).toHaveCount(1)
  // The application sees an ordinary cancelled request.
  expect(await page.evaluate(() => (window as Window & { aborted?: string }).aborted)).toBe('AbortError')
  await moved.evaluate((app) => app.remove())

  // The button that asked can go away behind its question: the focus then goes to the title.
  await preview.getByRole('button', { name: 'Reset' }).click()
  await button('Log out Firefox on Windows').click()
  await expect(preview.locator('li')).toHaveCount(3)
  await button('Log out other devices').evaluate((others) => {
    const rows = [...(others.getRootNode() as ShadowRoot).host.closest('section')!.querySelectorAll<HTMLElement>('li c2-button')]
    rows[0].click()
    others.click()
  })
  await expect(preview.getByText('Only this device is logged in.')).toBeAttached()
  await page.waitForTimeout(1600) // longer than the first action looks for the focus
  await page.getByRole('button', { name: 'Cancel' }).last().click()
  await expect(preview.getByRole('heading', { name: 'Where you’re logged in' })).toBeFocused()

  // A service that cannot list the devices still says that it logged them out.
  await page.evaluate(() =>
    document.body.append(Object.assign(document.createElement('app-account-security'), { id: 'unlisted', onLogOutOthers: async () => {} })),
  )
  const unlisted = page.locator('#unlisted')
  await unlisted.getByRole('button', { name: 'Log out other devices' }).click()
  await yes.last().click()
  await expect(unlisted.locator('.account-text')).toContainText('Logged out your other devices.')
  await expect(unlisted.getByRole('button', { name: 'Log out other devices' })).toBeEnabled()
  // So does one that does not tell which device this is.
  await page.evaluate(() => {
    const initial = { passkeys: [], devices: [{ id: 'd', name: 'Safari', detail: 'Paris', kind: 'phone' }] }
    document.body.append(Object.assign(document.createElement('app-account-security'), { id: 'unmarked', initial, onLogOutOthers: async () => {} }))
  })
  const unmarked = page.locator('#unmarked')
  await unmarked.getByRole('button', { name: 'Log out other devices' }).click()
  await yes.last().click()
  await expect(unmarked.locator('header .account-text')).toContainText('Logged out your other devices.')
})

for (const colorScheme of ['light', 'dark'] as const)
  test('account security keeps a row until its change succeeds, ' + colorScheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.setViewportSize({ width: 360, height: 900 })
    await page.goto('./blocks/account-security/')
    const preview = page.locator('[data-account-preview]')
    const status = preview.locator('[data-account-status]')
    const button = (name: string) => preview.getByRole('button', { name, exact: true })
    await expect(preview.locator('astro-island[ssr]')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    await preview.getByRole('switch', { name: /Fail/ }).press('Space')
    const row = preview.locator('li[data-kind=phone]')
    const below = await preview.locator('li').last().boundingBox()
    await button('Log out Safari on iPhone').press('Enter')
    await expect(row).toContainText('Logging out…')
    // The button works, and keeps the focus.
    await expect(button('Log out Safari on iPhone')).toHaveAttribute('aria-busy', 'true')
    await expect(button('Log out Safari on iPhone')).toBeFocused()
    await expect(button('Log out Firefox on Windows')).toBeEnabled()
    await expect(row.getByText('Couldn’t log out.')).toBeVisible()
    await expect(status).toHaveText('Couldn’t log out Safari on iPhone. Try again.')
    await expect(button('Log out Safari on iPhone')).toBeFocused()
    // Neither line moved what is under it.
    expect(await preview.locator('li').last().boundingBox()).toEqual(below)
    await button('Log out Safari on iPhone').press('Enter')
    await expect(status).toHaveText('Logged out Safari on iPhone.')
    await expect(preview.getByRole('heading', { name: 'Where you’re logged in' })).toBeFocused()
    await button('Log out other devices').click()
    await page.getByRole('button', { name: 'Log out', exact: true }).last().click()
    await expect(button('Log out other devices')).toHaveCount(0)
    await expect(preview.getByText('Only this device is logged in.')).toBeVisible()
    await button('Delete MacBook Pro').click()
    await page.getByRole('button', { name: 'Delete', exact: true }).last().click()
    await expect(preview.getByText('No passkeys yet.')).toBeVisible()
    await preview.getByRole('button', { name: 'Reset' }).click()
    await expect(preview.locator('li')).toHaveCount(4)
    // The question leaves with the block.
    await button('Delete MacBook Pro').click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await page.locator('app-account-security').evaluate((app) => app.remove())
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
  })

test('login and account security offer only what the host connects', async ({ page }) => {
  await page.goto('./blocks/login/')
  await expect(page.locator('[data-login-preview] astro-island[ssr]')).toHaveCount(0)
  await page.evaluate(() => {
    const add = (id: string, functions: object) => document.body.append(Object.assign(document.createElement('app-login'), { id }, functions))
    add('code', { onSendCode: async () => {}, onVerifyCode: async () => {} })
    add('passkey', { onPasskey: async () => {} })
    add('password', {
      onLogin: async () => {
        await new Promise((resolve) => setTimeout(resolve, 400))
        throw { code: 'INVALID_LOGIN', message: 'Developer text', status: 401 }
      },
    })
    const slow = async () => new Promise((_, reject) => setTimeout(() => reject({ code: 'Wait a minute before asking again.' }), 600))
    let sent = false
    add('resend', { onVerifyCode: async () => {}, onSendCode: async () => (sent ? slow() : void (sent = true)) })
  })
  await expect(page.locator('#code').getByRole('heading')).toHaveText('Log in with a code')
  await expect(page.locator('#code').getByRole('button')).toHaveCount(1)
  await expect(page.locator('#code').getByRole('button', { name: 'Email me a code' })).toBeVisible()
  await expect(page.locator('#passkey').getByRole('heading')).toHaveText('Log in to Wayline')
  await expect(page.locator('#passkey').getByRole('textbox')).toHaveCount(0)
  await expect(page.locator('#passkey').getByRole('button')).toHaveCount(1)
  await expect(page.locator('#passkey').getByRole('button', { name: 'Use a passkey' })).toBeVisible()
  await expect(page.locator('#password').getByRole('button', { name: 'Log in', exact: true })).toBeVisible()
  await expect(page.locator('#password .login-actions')).toBeHidden()

  // The error object of a client is no text to show, and Enter keeps the focus in its field.
  const refused = page.locator('#password')
  const secret = refused.locator('c2-password-field input')
  await refused.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
  await secret.fill('demo password')
  await secret.press('Enter')
  await expect(refused.locator('[data-login-status]')).toHaveText(/^We couldn’t reach the service/)
  await expect(secret).toBeFocused()

  // A refused resend says why, and leaves the focus with someone who is typing the code.
  const resend = page.locator('#resend')
  await resend.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
  await resend.getByRole('button', { name: 'Email me a code' }).click()
  await expect(resend.getByRole('heading')).toHaveText('Check your email')
  await resend.getByRole('button', { name: 'Resend code' }).click()
  await resend.locator('c2-otp-input input').first().focus()
  await page.keyboard.type('12')
  await expect(resend.locator('[data-login-status]')).toHaveText('Wait a minute before asking again.')
  await page.keyboard.type('3')
  await expect(resend.locator('c2-otp-input')).toHaveJSProperty('value', '123')
  // The code in the inbox is still good after a look at the other view.
  await resend.getByRole('button', { name: 'Use another email' }).click()
  await resend.getByRole('button', { name: 'I have a code' }).click()
  await expect(resend.getByRole('heading')).toHaveText('Check your email')

  await page.goto('./blocks/account-security/')
  await expect(page.locator('[data-account-preview] astro-island[ssr]')).toHaveCount(0)
  await page.evaluate(() => {
    document.body.append(
      Object.assign(document.createElement('app-account-security'), {
        id: 'partial',
        // A cancelled request is a failure here: only a passkey prompt may be closed without a word.
        onLogOutOthers: async () => {
          throw new DOMException('Timed out', 'AbortError')
        },
      }),
    )
  })
  await page.evaluate(() => {
    const initial = { passkeys: [], devices: [{ id: 'd', name: 'Safari', detail: 'Paris', kind: 'phone' }] }
    document.body.append(Object.assign(document.createElement('app-account-security'), { id: 'lists', initial }))
  })
  // Nothing is said or offered before the lists have loaded.
  await page.evaluate(() => {
    const options = { id: 'loading', initial: null, onAddPasskey: async () => {}, onLogOut: async () => {} }
    document.body.append(Object.assign(document.createElement('app-account-security'), options))
  })
  const loading = page.locator('#loading')
  await expect(loading).toHaveText('Loading…')
  await expect(loading.getByRole('button')).toHaveCount(0)
  await loading.evaluate((app) => Object.assign(app, { initial: { passkeys: [], devices: [{ id: 'd', name: 'Safari', detail: 'Paris', kind: 'phone' }] } }))
  await expect(loading.getByRole('button')).toHaveCount(2)
  await expect(loading.locator('[data-account-status]')).toHaveText('')
  // The lists of this one load while an action runs.
  await page.evaluate(() => {
    const app = Object.assign(document.createElement('app-account-security'), { id: 'late' })
    document.body.append(
      Object.assign(app, {
        onAddPasskey: async () => {
          Object.assign(app, { initial: { passkeys: [{ id: 'k', name: 'Old key', detail: '' }], devices: [] } })
          await new Promise((resolve) => setTimeout(resolve, 200))
          return { id: 'n', name: 'New key', detail: '' }
        },
      }),
    )
  })
  await page.locator('#late').getByRole('button', { name: 'Add a passkey' }).click()
  await expect(page.locator('#late strong')).toHaveText(['Old key', 'New key'])
  // Real lists without functions are read only: nothing pretends to log a device out.
  await expect(page.locator('#lists').getByRole('listitem')).toHaveCount(1)
  await expect(page.locator('#lists').getByRole('button')).toHaveCount(0)
  await expect(page.locator('#partial').getByRole('heading')).toHaveText(['Where you’re logged in'])
  await expect(page.locator('#partial').getByRole('listitem')).toHaveCount(0)
  await expect(page.locator('#partial').getByRole('button')).toHaveCount(1)
  await expect(page.locator('#partial').getByRole('button', { name: 'Log out other devices' })).toBeVisible()
  await page.locator('#partial').getByRole('button').click()
  await page.getByRole('button', { name: 'Log out', exact: true }).last().click()
  await expect(page.locator('#partial .account-text')).toContainText('Couldn’t log out your other devices.')
})

test('login keeps the new code that is typed while it is sent, and a wrong address can be corrected', async ({ page }) => {
  await page.goto('./blocks/login/')
  await expect(page.locator('[data-login-preview] astro-island[ssr]')).toHaveCount(0)
  await page.evaluate(() => {
    const add = (id: string, options: object) => document.body.append(Object.assign(document.createElement('app-login'), { id }, options))
    let sent = 0
    const onSendCode = () => (sent++ ? new Promise<void>((resolve) => Object.assign(window, { answer: resolve })) : Promise.resolve())
    add('code', { onSendCode, onVerifyCode: async () => {} })
    add('reset', { initial: 'reset', onRequestReset: async () => {}, onSendCode: async () => {}, onVerifyCode: async () => {} })
  })
  const code = page.locator('#code')
  await code.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
  await code.getByRole('button', { name: 'Email me a code' }).click()
  await expect(code.locator('c2-otp-input input').first()).toBeFocused()
  await page.keyboard.type('999')
  await code.getByRole('button', { name: 'Resend code' }).click()
  await code.locator('c2-otp-input input').first().focus()
  await page.keyboard.type('123456')
  await page.evaluate(() => (window as Window & { answer?: () => void }).answer!())
  await expect(code.locator('[data-sent]')).toHaveCount(1)
  await expect(code.locator('c2-otp-input')).toHaveJSProperty('value', '123456')
  // A code that could not be sent leaves the digits of the old one.
  await code.getByRole('button', { name: 'Use another email' }).click()
  await code.getByRole('button', { name: 'I have a code' }).click()
  await expect(code.locator('c2-otp-input input').first()).toBeFocused()
  await page.keyboard.type('4321')
  await code.evaluate((element) => Object.assign(element, { onSendCode: async () => Promise.reject(new Error('Offline')) }) && undefined)
  await code.getByRole('button', { name: 'Resend code' }).click()
  await expect(code.locator('[data-login-status]')).toHaveText(/couldn’t send it again/)
  await expect(code.locator('c2-otp-input')).toHaveJSProperty('value', '4321')
  await code.evaluate((element) => Object.assign(element, { onSendCode: async () => {} }) && undefined)
  await code.getByRole('button', { name: 'Resend code' }).click()
  await expect(code.locator('[data-sent]')).toHaveCount(1)
  await expect(code.locator('c2-otp-input')).toHaveJSProperty('value', '')
  // Moved while it says so, the button is ready again.
  await code.evaluate((element) => document.body.prepend(element))
  await expect(code.locator('[data-sent]')).toHaveCount(0)
  await expect(code.getByRole('button', { name: 'Resend code' })).toBeEnabled()

  const reset = page.locator('#reset')
  await reset.getByRole('textbox', { name: 'Work email' }).fill('sma@example.com')
  await reset.getByRole('button', { name: 'Send the link' }).click()
  await expect(reset.locator('.login-intro')).toContainText('sma@example.com')
  await reset.getByRole('button', { name: 'Use another email' }).click()
  await expect(reset.getByRole('textbox', { name: 'Work email' })).toHaveValue('sma@example.com')
  await expect(reset.getByRole('button', { name: 'Back to log in' })).toBeVisible()
})

test('login switches work before the preview has loaded', async ({ page }) => {
  let load = () => {}
  const ready = new Promise<void>((resolve) => (load = resolve))
  await page.goto('blocks/login/')
  const url = await page
    .locator('astro-island:has(app-login)')
    .first()
    .evaluate((island) => new URL(island.getAttribute('component-url')!, document.baseURI).href)
  await page.route(url, async (route) => {
    await ready
    await route.continue()
  })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.reload({ waitUntil: 'commit' })
  // The script of the page, which listens to these buttons, has loaded once this one is ready.
  await expect(page.getByRole('button', { name: 'AI Prompt' })).toBeEnabled()
  await page.getByRole('button', { name: 'Customize' }).click()
  await page.getByRole('switch', { name: 'Emailed code' }).press('Space')
  await expect(page.locator('app-login')).toHaveJSProperty('reset', undefined)
  load()
  await expect(page.locator('app-login').getByRole('button', { name: 'Use a passkey' })).toBeVisible()
  await expect(page.locator('app-login').getByRole('button', { name: 'Email me a code' })).toHaveCount(0)
  expect(errors).toEqual([])
})

for (const [query, id] of [
  ['email preferences', 'notification-settings'],
  ['user registration', 'validated-signup'],
  ['sign in', 'login'],
  ['active sessions', 'account-security'],
  ['explain a code change', 'code-walkthrough'],
  ['direct message', 'chat'],
  ['trading', 'broker-chatroom'],
  ['chart-from-table', 'chart-from-table'],
  ['approve tool', 'agent-workspace'],
  ['selected records', 'chart-from-table'],
])
  test(`The site search finds ${id} for "${query}" in its first three results`, async ({ page }) => {
    await page.goto('./')
    await page.locator('[data-open-search]:visible').first().click()
    const palette = page.locator('c2-command.search-palette__command')
    await palette.getByRole('combobox').fill(query)
    const results = () => palette.evaluate((command) => (command as Command).visibleItems.slice(0, 3).map((item) => item.value))
    await expect.poll(results).toContain(`/web-components/blocks/${id}/`)
  })

test('on a phone, the site menu leads to every block', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('./')
  await page.getByRole('button', { name: 'Open site menu' }).click()
  await page.getByRole('link', { name: 'Blocks', exact: true }).click()
  await expect(page).toHaveURL(/\/blocks\/$/)
  // The page's script adds the click listener of this server-rendered button.
  await page.waitForLoadState('load')
  await page.getByRole('button', { name: 'Browse this section' }).click()
  const menu = page.getByRole('navigation').filter({ has: page.getByRole('link', { name: 'Code walkthrough' }) })
  for (const { title } of blocks) await expect(menu.getByRole('link', { name: title, exact: true })).toBeInViewport()
  await menu.getByRole('link', { name: 'Code walkthrough' }).click()
  await expect(page).toHaveURL(/\/blocks\/code-walkthrough\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Code walkthrough')
})

test('the page of a block leads to an app that uses it', async ({ page }) => {
  await page.goto(path)
  await page.getByRole('link', { name: 'Support Inbox example' }).click()
  const app = page.frameLocator('iframe[title="Support Inbox demo"]')
  await app.getByRole('button', { name: 'Email notifications' }).click()
  await expect(app.getByRole('switch', { name: /Daily summary/ })).toBeVisible()
})
