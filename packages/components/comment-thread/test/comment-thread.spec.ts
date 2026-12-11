import { test, expect, accessible, watch } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
// Local shapes: importing the component's types would declare c2-reaction-bar and c2-relative-time a second time next to their own suites.
type ThreadComment = { id: string | number; author: { id?: string; name: string }; body: string; reactions?: unknown[] }
type CommentThread = HTMLElement & { comments: ThreadComment[] }

const thread = (page: Page) => page.locator('c2-comment-thread')
const events = async (page: Page) => JSON.parse((await thread(page).getAttribute('data-events'))!)
const bodies = (page: Page) => thread(page).locator('[part="body"]')

const ANA = { id: 'ana', name: 'Ana Diaz' }
const BEN = { id: 'ben', name: 'Ben Ito' }
const COMMENTS = JSON.stringify([
  { id: 1, author: ANA, body: 'Should this be a token?', time: '2026-10-14T08:00:00Z' },
  { id: 2, author: BEN, body: '@Ana yes, the medium radius.', time: '2026-10-14T09:00:00Z' },
  { id: 3, author: ANA, body: 'Done.\nThanks!', time: '2026-10-14T09:30:00Z' },
])

const scenario = (attributes = '', user = BEN, lang = 'en') =>
  `<div lang="${lang}"><c2-comment-thread quote="the medium radius" current-user='${JSON.stringify(user)}' comments='${COMMENTS}' ${attributes}></c2-comment-thread></div>`

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-14T10:00:00Z'))
})

test('shows the quote, the comments as articles with mentions, and edit and delete on your own comments only', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  await expect(thread(page)).toHaveHostAria('role', 'region')
  await expect(thread(page)).toHaveHostAria('aria-label', 'Comment thread')
  await expect(thread(page).locator('[part="quote"]')).toContainText('the medium radius')
  await expect(page.getByRole('article')).toHaveCount(3)
  await expect(page.getByRole('article').first()).toHaveAccessibleName(/^Ana Diaz, /)
  await expect(thread(page).locator('[part="mention"]')).toHaveText(['@Ana'])
  await expect(bodies(page).nth(2)).toHaveText('Done.\nThanks!')
  await expect(page.getByRole('button', { name: "Edit Ben Ito's comment" })).toHaveCount(1)
  await expect(page.getByRole('button', { name: "Edit Ana Diaz's comment" })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Resolve' })).toBeVisible()
  await accessible(page)
})

test('a reply fires comment-add and is appended; Ctrl+Enter sends too; a cancelled one is not appended', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  await watch(thread(page), 'comment-add')
  const composer = page.getByRole('textbox', { name: 'Reply…' })
  await composer.fill('Looks good')
  await page.getByRole('button', { name: 'Reply', exact: true }).click()
  await expect(bodies(page)).toHaveCount(4)
  await expect(bodies(page).last()).toHaveText('Looks good')
  await expect(composer).toHaveValue('')
  await thread(page).evaluate((element: CommentThread) => element.addEventListener('comment-add', (event) => event.preventDefault()))
  await composer.fill('Second thought')
  await composer.press('Control+Enter')
  expect(await events(page)).toEqual([{ body: 'Looks good' }, { body: 'Second thought' }])
  await expect(bodies(page)).toHaveCount(4)
  const added = await thread(page).evaluate((element: CommentThread) => element.comments.at(-1) as ThreadComment)
  expect(added).toMatchObject({ author: BEN, body: 'Looks good' })
  expect(String(added.id)).toMatch(/^local-/)
})

test('editing your comment fires comment-edit and marks it edited; Escape cancels', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  await watch(thread(page), 'comment-edit')
  await page.getByRole('button', { name: "Edit Ben Ito's comment" }).click()
  const editor = page.getByRole('textbox', { name: 'Edit comment' })
  await expect(editor).toBeFocused()
  await editor.press('Escape')
  await expect(editor).toHaveCount(0)
  await expect(page.getByRole('button', { name: "Edit Ben Ito's comment" })).toBeFocused()
  await page.getByRole('button', { name: "Edit Ben Ito's comment" }).click()
  await page.getByRole('textbox', { name: 'Edit comment' }).fill('@Ana yes, --c2-theme--radius-md.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(bodies(page).nth(1)).toHaveText('@Ana yes, --c2-theme--radius-md.')
  await expect(thread(page).locator('[part="time"]').nth(1)).toContainText('edited')
  expect(await events(page)).toEqual([{ id: 2, body: '@Ana yes, --c2-theme--radius-md.' }])
})

test('deleting asks first, then fires comment-delete and removes the reply', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  await watch(thread(page), 'comment-delete')
  await page.getByRole('button', { name: "Delete Ben Ito's comment" }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('article')).toHaveCount(2)
  expect(await events(page)).toEqual([{ id: 2 }])
})

test('resolving folds the thread to its first comment; reopening unfolds it', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  await watch(thread(page), 'resolve-change')
  await page.getByRole('button', { name: 'Resolve' }).click()
  await expect(thread(page)).toHaveAttribute('resolved', '')
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(thread(page)).toContainText('Resolved · 2 replies')
  await expect(page.getByRole('textbox', { name: 'Reply…' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Reopen' }).click()
  await expect(page.getByRole('article')).toHaveCount(3)
  expect(await events(page)).toEqual([{ resolved: true }, { resolved: false }])
})

test('edit and delete are icon buttons shown while their comment is hovered or holds focus', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  const edit = page.getByRole('button', { name: "Edit Ben Ito's comment" })
  const remove = page.getByRole('button', { name: "Delete Ben Ito's comment" })
  await expect(edit).toHaveText('')
  await expect(edit).toHaveAttribute('title', "Edit Ben Ito's comment")
  await expect(remove).toHaveAttribute('title', "Delete Ben Ito's comment")
  await page.mouse.move(0, 0)
  await expect(edit).toHaveCSS('opacity', '0')
  await expect(remove).toHaveCSS('opacity', '0')
  await page.getByRole('article').nth(1).hover()
  await expect(edit).toHaveCSS('opacity', '1')
  await expect(remove).toHaveCSS('opacity', '1')
  await page.mouse.move(0, 0)
  await expect(edit).toHaveCSS('opacity', '0')
  await edit.focus()
  await expect(edit).toHaveCSS('opacity', '1')
  await expect(remove).toHaveCSS('opacity', '1')
})

test('no-resolve drops the Resolve button but a resolved thread still folds; each action has a part of its own', async ({ page, renderScenario }) => {
  await renderScenario(scenario('no-resolve'))
  await expect(page.getByRole('button', { name: "Edit Ben Ito's comment" })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Resolve' })).toHaveCount(0)
  await expect(thread(page).locator('[part~="edit-action"]')).toHaveCount(1)
  await expect(thread(page).locator('[part~="delete-action"]')).toHaveCount(1)
  await thread(page).evaluate((element: CommentThread & { resolved: boolean }) => (element.resolved = true))
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Reopen' })).toHaveCount(0)

  await renderScenario(scenario())
  await expect(thread(page).locator('[part~="resolve-action"]')).toHaveText('Resolve')
  await expect(thread(page).locator('[part~="action"]')).toHaveCount(3)
})

test('with a pointer, a comment shows its reaction add button only while hovered or focused', async ({ page, renderScenario }) => {
  await renderScenario(scenario('reactions'))
  const add = (at: number) => page.getByRole('article').nth(at).locator('c2-reaction-bar').locator('[part="add"]')
  const opacity = (at: number) => add(at).evaluate((button) => getComputedStyle(button).opacity)
  await page.mouse.move(0, 0)
  expect(await opacity(0)).toBe('0')
  await page.getByRole('article').nth(1).hover()
  expect(await opacity(1)).toBe('1')
  expect(await opacity(0)).toBe('0')
  await page.mouse.move(0, 0)
  await add(2).focus()
  expect(await opacity(2)).toBe('1')
})

test('a comment without reactions keeps its add button in the header; the first reaction moves it under the text with focus', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(
    scenario('reactions').replace(`"body":"Should this be a token?"`, `"body":"Should this be a token?","reactions":[{"emoji":"👍","count":1}]`),
  )
  const reply = page.getByRole('article').nth(1)
  await expect(page.getByRole('article').first().locator('.meta c2-reaction-bar')).toHaveCount(0)
  await expect(page.getByRole('article').first().locator('.main > c2-reaction-bar')).toHaveCount(1)
  await expect(reply.locator('.meta c2-reaction-bar')).toHaveCount(1)
  await expect(reply.locator('.main > c2-reaction-bar')).toHaveCount(0)

  await reply.locator('.meta c2-reaction-bar').locator('[part="add"]').click()
  await page.getByRole('button', { name: '🎉' }).click()
  await expect(reply.locator('.main > c2-reaction-bar').getByRole('button', { name: /🎉/ })).toBeVisible()
  await expect(reply.locator('.meta c2-reaction-bar')).toHaveCount(0)
  await expect(reply.locator('.main > c2-reaction-bar').locator('[part="add"]')).toBeFocused()
})

test('a long thread folds its middle; without a current user it is read-only; text follows the language', async ({ page, renderScenario }) => {
  const many = JSON.stringify(
    Array.from({ length: 7 }, (_, at) => ({ id: at + 1, author: at % 2 ? BEN : ANA, body: `Comment ${at + 1}`, time: '2026-10-14T09:00:00Z' })),
  )
  await renderScenario(`<div lang="fr"><c2-comment-thread comments='${many}'></c2-comment-thread></div>`)
  await expect(bodies(page)).toHaveText(['Comment 1', 'Comment 2', 'Comment 6', 'Comment 7'])
  await page.getByRole('button', { name: 'Afficher 3 réponses précédentes' }).click()
  await expect(bodies(page)).toHaveCount(7)
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Résoudre' })).toHaveCount(0)
  await expect(thread(page)).toHaveHostAria('aria-label', 'Fil de commentaires')
})

test('reactions are re-fired with the comment id and kept on the comment', async ({ page, renderScenario }) => {
  await renderScenario(
    scenario(`reactions`).replace(`"body":"Should this be a token?"`, `"body":"Should this be a token?","reactions":[{"emoji":"👍","count":1}]`),
  )
  await watch(thread(page), 'reaction-change')
  await page.getByRole('article').first().getByRole('button', { name: /👍/ }).click()
  expect(await events(page)).toEqual([{ id: 1, emoji: '👍', reacted: true, count: 2 }])
  expect(await thread(page).evaluate((element: CommentThread) => element.comments[0].reactions)).toEqual([{ emoji: '👍', count: 2, reacted: true }])
})

test('unfolding replies moves focus to the first one shown; a small collapse-after never folds three replies', async ({ page, renderScenario }) => {
  const many = JSON.stringify(
    Array.from({ length: 6 }, (_, at) => ({ id: at + 1, author: at % 2 ? BEN : ANA, body: `Comment ${at + 1}`, time: '2026-10-14T09:00:00Z' })),
  )
  await renderScenario(
    `<c2-comment-thread comments='${many}'></c2-comment-thread><c2-comment-thread collapse-after="1" comments='${COMMENTS}'></c2-comment-thread>`,
  )
  await page.getByRole('button', { name: 'Show 2 earlier replies' }).click()
  await expect(page.locator('c2-comment-thread').first().locator('[data-id="3"]')).toBeFocused()
  await expect(page.locator('c2-comment-thread').nth(1).locator('[part="body"]')).toHaveCount(3)
})

test('a cancelled reply is not announced; deleting a reply returns focus to the reply box', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  await thread(page).evaluate((element: CommentThread) => element.addEventListener('comment-add', (event) => event.preventDefault(), { once: true }))
  await page.getByRole('textbox', { name: 'Reply…' }).fill('Held for the server')
  await page.getByRole('button', { name: 'Reply', exact: true }).click()
  await page.waitForTimeout(200)
  await expect(thread(page).locator('[role="status"]')).toHaveText('')
  await page.getByRole('button', { name: "Delete Ben Ito's comment" }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Reply…' })).toBeFocused()
})

test('the checks of the Resolve button and of the resolved line are hidden through their parts and reserve no space', async ({ page, renderScenario }) => {
  await renderScenario(scenario())
  const resolveIcon = thread(page).locator('[part="resolve-icon"]')
  const resolve = page.getByRole('button', { name: 'Resolve' })
  await expect(resolveIcon).toBeVisible()
  const width = (await resolve.boundingBox())!.width
  const icon = (await resolveIcon.boundingBox())!.width
  await page.addStyleTag({ content: 'c2-comment-thread::part(resolve-icon), c2-comment-thread::part(resolved-icon) { display: none }' })
  await expect(resolveIcon).toBeHidden()
  // The button lost the icon and the 4px gap after it.
  await expect.poll(async () => Math.round(width - (await resolve.boundingBox())!.width)).toBe(Math.round(icon + 4))

  await resolve.click()
  const line = thread(page).locator('.resolved-line')
  await expect(line).toContainText('Resolved')
  await expect(thread(page).locator('[part="resolved-icon"]')).toBeHidden()
  // The text starts at the start of the line: neither the icon nor its gap is left.
  const textOffset = () =>
    line.evaluate((element) => {
      const range = document.createRange()
      range.selectNodeContents([...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())!)
      const text = [...range.getClientRects()].find((rect) => rect.width > 0)!
      return Math.round(text.left - element.getBoundingClientRect().left)
    })
  expect(await textOffset()).toBe(0)
  // With the rule gone, the icon and its 4px gap come back before the text.
  await page
    .locator('style')
    .last()
    .evaluate((style) => style.remove())
  await expect(thread(page).locator('[part="resolved-icon"]')).toBeVisible()
  expect(await textOffset()).toBe(18)
})
