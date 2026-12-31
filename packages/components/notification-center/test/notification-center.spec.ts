import { test, expect, accessible, watch, wheelOver } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
// A local shape: importing the component's types would declare c2-relative-time a second time next to its own suite.
type NotificationCenter = HTMLElement & {
  notifications: { id: string | number; title?: string; time?: string; read?: boolean; group?: string; actionLabel?: string }[]
  groupBy: string
}

const center = (page: Page) => page.locator('c2-notification-center')
const readState = (page: Page) =>
  center(page).evaluate((element: NotificationCenter) => Object.fromEntries(element.notifications.map((item) => [item.id, !!item.read])))
const ITEMS = `notifications='[
  {"id":"a","title":"Ana requested your review","body":"#388 Add bar list","time":"2026-10-14T09:58:00","avatar":{"name":"Ana Lima"}},
  {"id":"b","title":"Deploy succeeded","time":"2026-10-14T08:00:00","read":true,"href":"#deploy"},
  {"id":"c","title":"Ben commented","body":"Looks good","time":"2026-10-13T16:00:00","avatar":{"name":"Ben Ode"}},
  {"id":"d","title":"Weekly digest","time":"2026-10-01T09:00:00","read":true}
]'`

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-14T10:00:00'))
})

test('lists the notifications by day, newest first, unread ones named as such, with the unread count', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center ${ITEMS}></c2-notification-center>`)
  await expect(center(page)).toHaveHostAria('role', 'region')
  await expect(center(page)).toHaveHostAria('aria-label', 'Notifications')
  await expect(page.getByRole('list', { name: 'Today' }).getByRole('button', { name: 'Unread: Ana requested your review' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Today' }).getByRole('link', { name: 'Deploy succeeded' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Yesterday' }).getByRole('button', { name: 'Unread: Ben commented' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Thursday, October 1' })).toBeVisible()
  await expect(center(page).locator('c2-badge')).toHaveAttribute('aria-hidden', 'true')
  await expect(center(page).locator('.visually-hidden', { hasText: '2 unread' })).toHaveCount(1)
  await expect(center(page).locator('[part="time"]').first()).toHaveText(/2 min/)
  await accessible(page)
})

test('activating an item fires notification-click and marks it read; the toggle marks it unread again', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center ${ITEMS}></c2-notification-center>`)
  await watch(center(page), 'read-change')
  await page.getByRole('button', { name: 'Unread: Ana requested your review' }).click()
  expect((await readState(page)).a).toBe(true)
  await expect(page.getByRole('button', { name: 'Ana requested your review', exact: true })).toBeVisible()
  await page.getByRole('listitem').filter({ hasText: 'Ana requested' }).getByRole('button', { name: 'Mark as unread' }).click()
  expect((await readState(page)).a).toBe(false)
  expect(JSON.parse((await center(page).getAttribute('data-events'))!)).toEqual([
    { ids: ['a'], read: true },
    { ids: ['a'], read: false },
  ])
})

test('a cancelled notification-click keeps the item unread and stops the link', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center ${ITEMS}></c2-notification-center>`)
  await center(page).evaluate((element: NotificationCenter) => element.addEventListener('notification-click', (event) => event.preventDefault()))
  await page.getByRole('button', { name: 'Unread: Ben commented' }).click()
  expect((await readState(page)).c).toBe(false)
  await page.getByRole('link', { name: 'Deploy succeeded' }).click()
  expect(page.url()).not.toContain('#deploy')
})

test('mark all as read, the Unread filter and its empty state, and Load more', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center has-more ${ITEMS}></c2-notification-center>`)
  await page.getByRole('button', { name: 'Unread', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Unread', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(center(page).locator('.item')).toHaveCount(2)
  await page.getByRole('button', { name: 'Mark all as read' }).click()
  expect(Object.values(await readState(page))).toEqual([true, true, true, true])
  await expect(page.getByRole('status')).toHaveText('All notifications marked as read')
  await expect(center(page).locator('[part="empty"]')).toHaveText('You’re all caught up')
  await expect(page.getByRole('button', { name: 'Mark all as read' })).toBeDisabled()
  await watch(center(page), 'load-more')
  await page.getByRole('button', { name: 'Load more' }).click()
  expect(JSON.parse((await center(page).getAttribute('data-events'))!)).toEqual([null])
  await accessible(page)
})

test('the text follows the page language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr"><c2-notification-center ${ITEMS}></c2-notification-center></div>`)
  await expect(page.getByRole('list', { name: 'Aujourd’hui' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Hier' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Non lue : Ben commented' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tout marquer comme lu' })).toBeVisible()
})

test('numeric ids work and survive a read change, the filter switch is announced, and the unread count is read', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-notification-center group-by="none" notifications='[{"id":1,"title":"One","time":"2026-10-14T09:00:00"},{"id":2,"title":"Two","time":"2026-10-14T08:00:00"},{"title":"No id"}]'></c2-notification-center>`,
  )
  await expect(center(page).locator('.visually-hidden').first()).toHaveText('2 unread')
  await page.getByRole('button', { name: 'Unread: One' }).click()
  expect(await center(page).evaluate((element: NotificationCenter) => element.notifications.length)).toBe(3)
  expect(await readState(page)).toMatchObject({ 1: true, 2: false })
  await watch(center(page), 'filter-change')
  await page.getByRole('button', { name: 'Unread', exact: true }).click()
  expect(JSON.parse((await center(page).getAttribute('data-events'))!)).toEqual([{ filter: 'unread' }])
})

test('a long body ends in an ellipsis on one line, and the line-clamp variable shows more of it', async ({ page, renderScenario }) => {
  const body = 'Wed 1 Mar 09:00–10:00, frozen, 12 pallets. Waiting for a door before the carrier can confirm the slot.'
  await renderScenario(
    `<c2-notification-center style="width: 320px" notifications='[{"id":1,"title":"Request","body":"${body}","time":"2026-10-14T09:00:00"}]'></c2-notification-center>`,
  )
  const part = center(page).locator('[part="body"]')
  const lineHeight = await part.evaluate((element) => parseFloat(getComputedStyle(element).lineHeight) || 20)
  const height = () => part.evaluate((element) => element.getBoundingClientRect().height)
  expect(await height()).toBeLessThan(lineHeight * 1.5)
  await center(page).evaluate((element: HTMLElement) => element.style.setProperty('--c2-notification-center__body--line-clamp', 'none'))
  await expect.poll(height).toBeGreaterThan(lineHeight * 1.5)
})

const ACTIONS = `group-by="none" notifications='[
  {"id":"n1","title":"“Groceries” deleted","body":"From Personal","time":"2026-10-14T09:59:00","actionLabel":"Undo"},
  {"id":"n2","title":"Export failed","time":"2026-10-14T09:58:00","read":true,"href":"#export","actionLabel":"Retry"},
  {"id":"n3","title":"Ana commented","time":"2026-10-14T09:57:00","read":true}
]'`

test('an item’s action is a button after its title that fires notification-action only', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-notification-center ${ACTIONS}></c2-notification-center>`)
  const undo = page.getByRole('button', { name: 'Undo: “Groceries” deleted' })
  await expect(undo).toHaveText('Undo')
  await expect(center(page).locator('[part="action"]')).toHaveText(['Undo', 'Retry'])
  await center(page).evaluate((element) => {
    const log: string[] = []
    Object.assign(window, { log })
    for (const type of ['notification-action', 'notification-click', 'read-change'])
      element.addEventListener(type, (event) => log.push(`${type} ${(event as CustomEvent).detail.notification?.id ?? ''}`))
  })
  await page.getByRole('button', { name: 'Unread: “Groceries” deleted' }).focus()
  await tab()
  await expect(undo).toBeFocused()
  await page.keyboard.press('Enter')
  // The action of a link item does not follow the link.
  await page.getByRole('button', { name: 'Retry: Export failed' }).click()
  expect(page.url()).not.toContain('#export')
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual(['notification-action n1', 'notification-action n2'])
  expect(await readState(page)).toEqual({ n1: false, n2: true, n3: true })
  await accessible(page)
})

test('an action the app removes once it is done hands focus to its item', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center ${ACTIONS}></c2-notification-center>`)
  await center(page).evaluate((element: NotificationCenter) =>
    element.addEventListener('notification-action', async (event) => {
      const { id } = (event as CustomEvent<{ notification: { id: string } }>).detail.notification
      await new Promise(requestAnimationFrame)
      element.notifications = element.notifications.map((item) => (item.id === id ? { ...item, title: '“Groceries” is back', actionLabel: undefined } : item))
    }),
  )
  await page.getByRole('button', { name: 'Undo: “Groceries” deleted' }).press('Enter')
  await expect(page.getByRole('button', { name: 'Unread: “Groceries” is back' })).toBeFocused()
  await expect(center(page).locator('[part="action"]')).toHaveText(['Retry'])
})

test('focus stays with its notification when the list changes, and never lands on another one’s action', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center ${ACTIONS}></c2-notification-center>`)
  const undo = page.getByRole('button', { name: 'Undo: “Groceries” deleted' })
  await undo.focus()
  // A newer one arrives above it, with an action of its own, and the time of the focused one moves it to the end.
  await center(page).evaluate((element: NotificationCenter) => {
    element.notifications = [{ id: 'n0', title: 'Build failed', time: '2026-10-14T10:30:00', actionLabel: 'Run again' }, ...element.notifications]
  })
  await expect(page.getByRole('button', { name: 'Run again: Build failed' })).toBeVisible()
  await expect(undo).toBeFocused()
  await center(page).evaluate((element: NotificationCenter) => {
    element.notifications = element.notifications.map((item) => (item.id === 'n1' ? { ...item, time: '2026-10-14T08:00:00' } : item))
  })
  await expect(center(page).locator('[part="item-title"]').last()).toHaveText('“Groceries” deleted')
  await expect(undo).toBeFocused()
  // Another group: it is drawn again there, and keeps the focus.
  await center(page).evaluate((element: NotificationCenter) => {
    element.groupBy = 'field'
    element.notifications = element.notifications.map((item) => ({ ...item, group: item.id === 'n1' ? 'Failed' : 'New' }))
  })
  await undo.focus()
  await center(page).evaluate((element: NotificationCenter) => {
    element.notifications = element.notifications.map((item) => (item.id === 'n1' ? { ...item, group: 'Done' } : item))
  })
  await expect(center(page).locator('[part="group-title"]').last()).toHaveText('Done')
  await expect(undo).toBeFocused()
  await center(page).evaluate((element: NotificationCenter) => (element.groupBy = 'none'))
  await expect(center(page).locator('[part="group-title"]')).toHaveCount(0)
  await undo.focus()
  // It goes away: the last one left takes the focus, on the notification itself.
  await center(page).evaluate((element: NotificationCenter) => {
    element.notifications = element.notifications.filter((item) => item.id === 'n0' || item.id === 'n2')
  })
  await expect(page.getByRole('link', { name: 'Export failed' })).toBeFocused()
})

test('marking read under the Unread filter keeps focus on the toggle of the next one, and an id used twice shows both', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center filter="unread" group-by="none" notifications='[
    {"id":"a","title":"First","time":"2026-10-14T09:59:00"},{"id":"b","title":"Second","time":"2026-10-14T09:58:00"},
    {"id":"c","title":"Third","time":"2026-10-14T09:57:00"},{"id":"c","title":"Third again","time":"2026-10-14T09:56:00"}
  ]'></c2-notification-center>`)
  const titles = center(page).locator('[part="item-title"]')
  await expect(titles).toHaveText(['First', 'Second', 'Third', 'Third again'])
  await center(page).locator('[part="toggle"]').first().press('Enter')
  await expect(titles).toHaveText(['Second', 'Third', 'Third again'])
  await expect(center(page).locator('[part="toggle"]').first()).toBeFocused()
})

test('a long action and title stay inside a narrow panel, and the name follows the page language', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div lang="fr"><c2-notification-center style="width: 260px" group-by="none" notifications='[{"id":1,"title":"Le document « Budget prévisionnel 2027 » a été supprimé","time":"2026-10-14T09:00:00","avatar":{"name":"Ana Lima"},"actionLabel":"Annuler la suppression"}]'></c2-notification-center></div>`,
  )
  const action = page.getByRole('button', { name: /^Annuler la suppression : Le document/ })
  const panel = (await center(page).boundingBox())!
  const box = (await action.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(panel.x + panel.width)
  const title = (await center(page).locator('[part="item-title"]').boundingBox())!
  expect(title.width).toBeGreaterThan(100)
})

test('an update that moves the focus to another item does not scroll the page back', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-notification-center ${ITEMS}></c2-notification-center><div style="height: 4000px; padding-top: 2000px"><p id="reading">Read here</p></div>`,
  )
  await center(page).locator('.toggle').first().focus()
  const reading = page.locator('#reading')
  await reading.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  await expect(reading).toBeInViewport()
  await center(page).evaluate(async (element: NotificationCenter & { updateComplete: Promise<boolean> }) => {
    element.notifications = element.notifications.slice(1)
    await element.updateComplete
  })
  await expect(center(page).locator('.toggle').first()).toBeFocused()
  await expect(reading).toBeInViewport()
})

test('focus goes to the pressed filter when the last item goes away', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center ${ACTIONS}></c2-notification-center>`)
  await center(page).evaluate((element: NotificationCenter) => {
    element.notifications = element.notifications.slice(0, 1)
    element.addEventListener('notification-action', () => (element.notifications = []))
  })
  await center(page).locator('.action').focus()
  await page.keyboard.press('Enter')
  await expect(center(page).locator('[part="empty"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'All', exact: true })).toBeFocused()
})

test('the wheel over it moves the page while it has nothing to scroll', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-notification-center ${ITEMS}></c2-notification-center>`)
  expect(await wheelOver(page, center(page).locator('.scroller'))).toBeGreaterThan(0)
})
