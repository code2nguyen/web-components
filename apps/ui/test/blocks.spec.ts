import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { targets, type BlockSource } from '../src/blocks/catalog'

const path = './blocks/notification-settings/'

test('Preview and Source share the available width and preserve the draft', async ({ page }) => {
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
  await expect(preview.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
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
  await expect(preview.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
})

test('save actions expand and collapse smoothly unless reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(path)
  const form = page.locator('.notification-settings')
  await expect(form.getByRole('switch', { name: /Mentions/ })).toBeChecked()
  const toggle = () =>
    form.evaluate(async (root) => {
      const actions = root.querySelector<HTMLElement>('[data-notification-actions]')!
      const before = actions.offsetHeight
      root.querySelector<HTMLElement>('c2-switch[name="digest"]')!.click()
      await new Promise(requestAnimationFrame)
      const motion = actions.getAnimations().find((animation) => animation instanceof CSSTransition && animation.transitionProperty === 'height')
      if (!motion) return { before, after: actions.offsetHeight, midway: null }
      // Sample the transition itself so this assertion does not depend on frame rate.
      motion.pause()
      motion.currentTime = Number(motion.effect!.getTiming().duration) / 2
      const midway = actions.offsetHeight
      motion.finish()
      return { before, after: actions.offsetHeight, midway }
    })

  const opened = await toggle()
  expect(opened.before).toBe(0)
  expect(opened.midway).toBeGreaterThan(0)
  expect(opened.midway).toBeLessThan(opened.after)
  const closed = await toggle()
  expect(closed.midway).toBeGreaterThan(0)
  expect(closed.midway).toBeLessThan(closed.before)
  expect(closed.after).toBe(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await toggle()).toEqual({ before: 0, after: opened.after, midway: null })
  await expect(form.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
})

test('finishing a save leaves focus on the toolbar if the user moved there', async ({ page }) => {
  await page.goto(path)
  const settings = page.locator('app-notification-settings')
  const action = page.getByRole('button', { name: 'AI Prompt' })
  await expect(action).toBeEnabled()
  await settings.evaluate((el) => {
    Object.assign(el, { onSave: () => new Promise<void>((resolve) => el.addEventListener('finish-save', () => resolve(), { once: true })) })
  })
  await settings.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await settings.getByRole('button', { name: 'Save', exact: true }).click()
  await action.focus()
  await expect(action).toBeFocused()
  await settings.dispatchEvent('finish-save')
  await expect(settings.locator('[data-notification-message]').getByRole('status')).toHaveText('Preferences saved.')
  await expect(action).toBeFocused()
})

test('discard confirmation fades after three seconds and releases its space', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(path)
  const preview = page.locator('[data-notification-preview]')
  const message = preview.locator('[data-notification-message]')
  const status = message.getByRole('status')
  await preview.getByRole('switch', { name: /Weekly digest/ }).press('Space')
  await preview.getByRole('button', { name: 'Discard' }).click()
  await expect(status).toHaveText('Changes discarded.')
  expect(await status.evaluate((node) => node.getAnimations()[0].effect!.getTiming())).toMatchObject({ delay: 3000, duration: 200 })
  await expect(status).toBeEmpty()
  await expect(message).toHaveCSS('height', '0px')
})

test('save errors persist until resolved and the retry confirmation fades after three seconds', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(path)
  const preview = page.locator('[data-notification-preview]')
  const status = preview.locator('[data-notification-message] [role="status"]')
  const save = preview.getByRole('button', { name: 'Save', exact: true })
  const digest = preview.getByRole('switch', { name: /Weekly digest/ })
  await digest.press('Space')
  await preview.getByRole('button', { name: 'Discard' }).click()
  await expect(status).toHaveText('Changes discarded.')
  await digest.press('Space')
  await preview.getByRole('switch', { name: 'Fail next save' }).press('Space')
  await save.click()
  await expect(status).toHaveText('Could not save. Try again.')
  await preview.getByRole('switch', { name: /Mentions/ }).press('Space')
  // An unresolved error must survive edits and outlast the success message.
  await page.waitForTimeout(3300)
  await expect(status).toHaveText('Could not save. Try again.')
  await expect(status).toHaveCSS('opacity', '1')
  await save.click()
  await expect(status).toHaveText('Could not save. Try again.')
  await expect(status).toHaveText('Preferences saved.')
  const opacity = await status.evaluate((node) => {
    const [fade] = node.getAnimations()
    fade.pause()
    fade.currentTime = 2999
    const before = Number(getComputedStyle(node).opacity)
    fade.currentTime = 3000 + Number(fade.effect!.getTiming().duration) / 2
    const during = Number(getComputedStyle(node).opacity)
    fade.play()
    return { before, during }
  })
  expect(opacity.before).toBe(1)
  expect(opacity.during).toBeCloseTo(0.5)
  await expect(status).toBeEmpty()
  await expect(preview.locator('[data-notification-message]')).toHaveCSS('height', '0px')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await digest.press('Space')
  await save.click()
  await expect(status).toHaveText('Preferences saved.')
  expect(await status.evaluate((node) => node.getAnimations()[0].effect!.getTiming())).toMatchObject({ delay: 3000, duration: 0 })
  await expect(status).toBeEmpty()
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
  await expect(help).toContainText('Select Save again to retry.')
  await expect(info).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()
  await info.click()
  await expect(help).toBeVisible()
  await expect(fail).not.toBeChecked()
})

test('open a block from navigation, retry a failed save and discard to the new baseline', async ({ page }) => {
  await page.goto('./components/')
  await page.getByRole('link', { name: 'Blocks', exact: true }).click()
  await page
    .locator('article:has(> [data-notification-preview])')
    .getByRole('link', { name: /View block/ })
    .click()
  await expect(page.locator('[data-filename]').first()).toHaveText('notification-settings.html')
  const preview = page.locator('[data-notification-preview]')
  const digest = preview.getByRole('switch', { name: /Weekly digest/ })
  const save = preview.getByRole('button', { name: 'Save', exact: true })
  await digest.press('Space')
  await preview.getByRole('switch', { name: 'Fail next save' }).press('Space')
  await save.click()
  await expect(preview).toContainText('Could not save')
  await expect(digest).toBeChecked()
  await save.click()
  await expect(preview).toContainText('Preferences saved.')
  await digest.press('Space')
  await preview.getByRole('button', { name: 'Discard' }).click()
  await expect(digest).toBeChecked()
  await expect(digest).toBeFocused()
  await digest.press('Space')
  await save.click()
  await preview.getByRole('button', { name: 'Reset preview' }).click()
  await expect(digest).toBeEnabled()
  await expect(digest).not.toBeChecked()
  await expect(save).toBeHidden()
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

for (const id of ['notification-settings', 'chat', 'broker-chatroom'])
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
      expect(files.length).toBe(framework === 'astro' || framework === 'html' ? 3 : 2)
      expect(files.at(-1)?.filename).toBe(id + '.css')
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
        if (framework !== 'html') expect(file.source).not.toMatch(/mountSettings|mountChat|querySelector|addEventListener|\.textContent|\.animate\(/)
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
test('chat holds the submitted message through failure, retry and pending edits', async ({ page }) => {
  await page.goto('./blocks/')
  await page
    .locator('article:has(> [data-chat-preview])')
    .getByRole('link', { name: /View block/ })
    .click()
  await expect(page).toHaveURL(/blocks\/chat\//)
  const chat = page.locator('[data-chat-preview]')
  const field = chat.getByRole('textbox', { name: 'Message' })
  const messages = chat.locator('.bubble')
  const send = chat.getByRole('button', { name: 'Send message' })
  await expect(chat.getByText('No messages yet.', { exact: false })).toBeHidden()
  await expect(send).toBeDisabled()
  await chat.getByRole('button', { name: 'How does Fail next send work?' }).click()
  await expect(page.locator('#send-error-help')).toContainText('first attempt')
  await page.keyboard.press('Escape')
  const fail = chat.getByRole('switch', { name: 'Fail next send' })
  await fail.press('Space')
  await field.fill('See you')
  await field.press('Shift+Enter')
  await field.pressSequentially('at 3')
  await field.press('Enter')
  await expect(chat.getByRole('status')).toContainText('Sending')
  await field.press('Enter')
  await expect(chat.getByRole('status')).toContainText('Couldn’t send')
  await expect(fail).not.toBeChecked()
  await expect(messages).toHaveCount(3)
  await expect(field).toHaveValue('See you\nat 3')
  await chat.getByRole('button', { name: 'Try again' }).click()
  await expect(field).toBeFocused()
  await field.fill('Next draft')
  await expect(messages).toHaveCount(4)
  await expect(messages.last()).toHaveText('See you at 3')
  await expect(field).toHaveValue('Next draft')
  await send.click()
  await expect(field).toHaveValue('')
  await expect(messages).toHaveCount(5)
  await field.fill('Aborted')
  await send.click()
  await chat.getByRole('button', { name: 'Reset preview' }).click()
  await expect(messages).toHaveCount(3)
  await field.fill('After reset')
  await field.press('Enter')
  await expect(messages.last()).toHaveText('After reset')
  await expect(messages).toHaveCount(4)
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
  await expect(chat.locator('[slot="header-time"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Reset defaults' }).click()
  await expect(chat.locator('[slot="header-time"]')).toHaveCount(3)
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
  const background = await container.evaluate((n) => getComputedStyle(n).backgroundColor)
  await field.fill('First')
  await expect(container).not.toHaveCSS('background-color', background)
  await expect(container).toHaveCSS('border', border)
  await expect(container).toHaveCSS('box-shadow', 'none')
  await panel.getByRole('button', { name: 'Send message' }).click()
  const first = rows.nth(11)
  const second = rows.nth(12)
  await expect(first.locator('.bubble')).toHaveJSProperty('value', 'First')
  await expect(first.locator('.delivery')).toHaveText('Sending…')
  await expect(first.locator('.delivery')).toBeInViewport()
  await expect(field).toHaveValue('')
  await field.fill('Second')
  await field.press('Enter')
  await expect(second.locator('.delivery')).toHaveText('Sending…')
  await field.fill('Keep this draft')
  await app.dispatchEvent('finish-2')
  await expect(second.locator('.delivery')).toHaveCount(0)
  await expect(first.locator('.delivery')).toHaveText('Sending…')
  await app.dispatchEvent('fail-1')
  await first.getByRole('button', { name: 'Try again' }).click()
  await expect(first.locator('.delivery')).toHaveText('Sending…')
  await app.dispatchEvent('finish-3')
  await expect(panel.locator('.delivery')).toHaveCount(0)
  const ids = await app.evaluate((el) => (el as HTMLElement & { ids: string[] }).ids)
  expect(ids).toEqual([ids[0], ids[1], ids[0]])
  expect(ids[0]).not.toBe(ids[1])
  await expect(rows).toHaveCount(13)
  await expect(field).toHaveValue('Keep this draft')
})

test('Broker Chatroom edits JSON under the original message and restores both drafts', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const rows = panel.locator('c2-chat-message')
  const trade = rows.nth(9)
  const field = panel.getByRole('textbox', { name: 'Message', exact: true })
  await field.fill('Next question')
  await panel.getByRole('radio', { name: 'JSON' }).click()
  const draft = '{"type":"table"}'
  await writeJson(page, draft)
  await panel.getByRole('radio', { name: 'Text', exact: true }).click()
  const edit = async () => {
    await trade.locator('.report').hover()
    await trade.getByRole('button', { name: 'Edit message' }).click()
    await expect(panel.locator('.cm-content')).toContainText('A-20481')
  }
  await edit()
  await writeJson(page, '{bad')
  const save = panel.locator('.json-actions').getByRole('button', { name: 'Save' })
  await save.click()
  await expect(panel.locator('footer [role=status]')).toContainText('Invalid JSON')
  await panel.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(field).toHaveValue('Next question')
  await edit()
  const value = { type: 'value', title: 'Total', value: 33 }
  await writeJson(page, JSON.stringify(value))
  await save.click()
  await expect(trade.locator('c2-stat')).toHaveJSProperty('value', '33')
  await expect(trade.locator('c2-copy-button')).toHaveJSProperty('value', JSON.stringify(value, null, 2))
  await expect(rows).toHaveCount(11)
  await expect(field).toHaveValue('Next question')
  await panel.getByRole('radio', { name: 'JSON' }).click()
  await expect(panel.locator('c2-code-editor')).toHaveJSProperty('value', draft)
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
  await expect(chart).toHaveCSS('height', '196px')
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
  const copy = mine.getByRole('button', { name: 'Copy message' })
  const table = panel.locator('.report[data-type=table]')
  const tableRow = rows.nth(2)
  await expect(panel.locator('.report c2-copy-button')).toHaveCount(0)
  const copyJson = tableRow.getByRole('button', { name: 'Copy message' })
  await expect(table.locator('[data-tone=changed]')).toHaveCSS('font-size', '12px')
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
  await page.mouse.move(0, 0)
  await expect(tableRow.locator('c2-copy-button [part=button]')).toHaveCSS('opacity', '0')
  await copy.focus()
  await page.keyboard.press('Tab')
  await expect(mine.getByRole('button', { name: /Edit message/ })).toBeFocused()
  await expect(edit).toHaveCSS('opacity', '1')
})

test('touch users can reach message actions without hover', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, hasTouch: true, viewport: { width: 390, height: 844 } })
  try {
    await page.goto(brokerPath)
    const panel = page.locator('.broker-chatroom')
    await expect(panel.locator('c2-inline-edit').first()).toHaveCSS('opacity', '1')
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
  const radius = await frame.evaluate((n) => getComputedStyle(n).borderRadius)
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
  await editor.getByRole('textbox', { name: 'JSON message' }).focus()
  await expect(editor.locator('.cm-lineNumbers')).toHaveCount(0)
  const surface = editor.locator('[part=editor]')
  await expect(surface).toHaveCSS('border', border)
  await expect(surface).toHaveCSS('border-radius', radius)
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
  await expect(panel.locator('[slot=title]').last()).toHaveText('Maya Chen')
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
  await page.getByRole('switch', { name: 'Sample conversation' }).press('Space')
  await page.getByRole('switch', { name: 'Show times' }).press('Space')
  await expect(panel.getByText('No messages yet.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Receive chart' }).click()
  await expect(panel.getByText('No messages yet.', { exact: false })).toBeHidden()
  await expect(panel.locator('[slot=header-time]')).toHaveCount(0)
  await expect(panel.locator('[slot=title]')).toHaveText('Maya Chen')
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
    await expect(panel.locator('footer [role=status]')).toContainText(error)
    await expect(editor).toHaveJSProperty('value', input)
    await expect(rows).toHaveCount(11)
  }
  await page.getByRole('switch', { name: 'Fail next send' }).press('Space')
  await writeJson(page, example)
  await send.click()
  const retry = panel.getByRole('button', { name: 'Try again' })
  await expect(retry).toBeVisible()
  await expect(rows.last().locator('.delivery')).toContainText('Not sent')
  await expect(editor).toHaveJSProperty('value', '')
  await text.click()
  await retry.click()
  await expect(rows).toHaveCount(12)
  await expect(rows.last().locator('[slot=title]')).toHaveText('Alex Morgan')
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
  await expect(last.locator('[slot=title]')).toHaveText('Sam Rivera')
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
  await expect(last.locator('[slot=title]')).toHaveText('Sam Rivera')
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
  await expect(last.locator('dd')).toHaveText(['Treasury buys', '25m', '3.08%', 'desk’s 5M · 14:49 ↗'])
  await last.locator('.report').hover()
  await last.getByRole('button', { name: 'Copy message' }).click()
  await expect(last.locator('c2-copy-button')).toHaveJSProperty('copied', true)
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())).type).toBe('LF')
  await panel.getByRole('button', { name: 'Trade example' }).click()
  await send.click()
  await expect(last.locator('c2-badge')).toHaveText(['Trade', '✓ In OMS · A-20481'])
  await expect(last.locator('c2-table,c2-line-chart,c2-markdown,dl')).toHaveCount(0)
})
test('split messages leave space opposite the sender and keep wide tables inside the card', async ({ page }) => {
  await page.goto(brokerPath)
  const panel = page.locator('.broker-chatroom')
  const cards = panel.locator('.report')
  await expect(cards).toHaveCount(5)
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const gaps = await cards.evaluateAll((items) =>
      items.map((card) => {
        const row = card.closest('c2-chat-message')!
        const bounds = row.getBoundingClientRect()
        const box = card.getBoundingClientRect()
        const left = box.left - bounds.left
        const right = bounds.right - box.right
        return row.getAttribute('align') === 'left' ? [left, right] : [right, left]
      }),
    )
    for (const [near, far] of gaps) {
      expect(Math.abs(near)).toBeLessThan(1)
      expect(far).toBeGreaterThan(16)
    }
  }
  const viewport = panel.locator('c2-table [part=viewport]')
  await expect.poll(() => viewport.evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(true)
  expect(await panel.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
  await page.getByRole('button', { name: 'Customize' }).click()
  await page.getByRole('switch', { name: 'Align all messages left' }).press('Space')
  await expect
    .poll(() =>
      cards.evaluateAll((items) =>
        items.every((card) => Math.abs(card.getBoundingClientRect().width - card.closest('c2-chat-message')!.getBoundingClientRect().width) < 1),
      ),
    )
    .toBe(true)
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
