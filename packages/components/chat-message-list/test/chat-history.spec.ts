import { checkDataRequests } from '../../../../tests/data-requests'
import { test, expect } from '../../../../tests/component-fixture'
import type { ChatHistory } from '../src/chat-history'
import type { Locator } from '@playwright/test'

const rows = (list: Locator) => list.locator('[part=item]')
const top = (list: Locator, text: string) => list.getByText(text, { exact: true }).evaluate((row) => row.getBoundingClientRect().top)
const distance = (list: Locator) => list.getByRole('log').evaluate((el) => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight))

test('100,000 variable-height messages stay windowed across jumps and scrolls, even beyond the browser height cap', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history style="--c2-chat-message-list__content--gap: 32px"></c2-chat-history>')
  const list = page.locator('c2-chat-history')
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.items = Array.from({ length: 100000 }, (_, id) => ({ id, text: 'Message ' + id }))
    chat.renderItem = ({ item, index }) => {
      const row = document.createElement('c2-chat-message')
      row.style.height = index % 3 === 0 ? '135px' : '48px'
      row.textContent = item.text
      return row
    }
  })
  await expect(list.getByText('Message 99999', { exact: true })).toBeInViewport()
  await expect.poll(() => distance(list)).toBe(0)
  await expect.poll(() => rows(list).count()).toBeLessThan(35)
  await list.evaluate((el) => (el as ChatHistory).scrollToIndex(50000))
  await expect(list.getByText('Message 50000', { exact: true })).toBeInViewport()
  const y = await list.getByRole('log').evaluate((el) => el.getBoundingClientRect().top)
  await expect.poll(async () => Math.abs((await top(list, 'Message 50000')) - y)).toBeLessThan(2)
  await list.getByRole('log').evaluate((el) => (el.scrollTop = 0))
  await expect(list.getByText('Message 0', { exact: true })).toBeInViewport()
  await list.getByRole('button', { name: 'Jump to latest message' }).click()
  await expect(list.getByText('Message 99999', { exact: true })).toBeInViewport()
  await expect.poll(() => rows(list).count()).toBeLessThan(35)
})

test('a jump that reaches the bottom keeps following new messages', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  const list = page.locator('c2-chat-history')
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.items = Array.from({ length: 100 }, (_, id) => ({ id, text: 'Row ' + id }))
  })
  await expect(list.getByText('Row 99')).toBeInViewport()
  await list.evaluate((el) => (el as ChatHistory).scrollToIndex(98))
  await expect.poll(() => distance(list)).toBe(0)
  await expect(list).toHaveJSProperty('atBottom', true)
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.items = [...chat.items!, { id: 100, text: 'New' }]
  })
  await expect(list.getByRole('log').getByText('New')).toBeInViewport()
  await expect(list).toHaveJSProperty('unreadCount', 0)
})

test('keeps the anchor during prepend and late media growth, counts only appended items and follows streaming', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history has-more></c2-chat-history>')
  const list = page.locator('c2-chat-history')
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.items = Array.from({ length: 200 }, (_, id) => ({ id, text: 'Row ' + id }))
  })
  await expect(list.getByText('Row 199')).toBeInViewport()
  await list.evaluate((el) => (el as ChatHistory).scrollToIndex(70))
  const y = await list.getByRole('log').evaluate((el) => el.getBoundingClientRect().top)
  const drift = async () => Math.abs((await top(list, 'Row 70')) - y)
  await expect.poll(drift).toBeLessThan(2)
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.items = [...Array.from({ length: 80 }, (_, i) => ({ id: i - 80, text: 'Earlier ' + i })), ...chat.items!, { id: 200, text: 'New' }]
  })
  await expect(list).toHaveJSProperty('unreadCount', 1)
  await expect.poll(drift).toBeLessThan(2)
  // A media load above the anchor changes the scroll height. Wait for the compensation, not just
  // a matching position before the ResizeObserver has delivered its measurements.
  await list.getByText('Row 69', { exact: true }).evaluate((el) => (el.style.height = '190px'))
  await expect.poll(async () => (await top(list, 'Row 70')) - (await top(list, 'Row 69'))).toBe(206)
  await expect.poll(drift).toBeLessThan(2)
  await list.evaluate((el) =>
    el.addEventListener('load-older', () => {
      el.dataset.requested = 'yes'
    }),
  )
  await list.getByRole('log').evaluate((el) => (el.scrollTop = 0))
  await expect(list).toHaveAttribute('data-requested', 'yes')
  await expect(list.getByText('Earlier 0', { exact: true })).toBeInViewport()
  await list.evaluate((el) => (el as ChatHistory).scrollToBottom())
  await expect(list.getByRole('log').getByText('New', { exact: true })).toBeInViewport()
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.items = [...chat.items!.slice(0, -1), { id: 200, text: 'Streaming '.repeat(400) }]
  })
  await expect(list.getByText(/Streaming/)).toBeInViewport()
  await expect.poll(() => distance(list)).toBe(0)
  await expect(list).toHaveJSProperty('unreadCount', 0)
})

test('requests only nearby pages in both directions and ignores superseded replies', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history><span slot="loading">Fetching history</span></c2-chat-history>')
  const list = page.locator('c2-chat-history')
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.dataSource = {
      total: 100000,
      async getItems({ start, count, signal }) {
        if (start > 99000) {
          await new Promise<void>((resolve) =>
            signal.addEventListener('abort', () => {
              el.dataset.aborted = 'yes'
              resolve()
            }),
          )
        }
        return Array.from({ length: count }, (_, i) => ({ id: start + i, text: 'History ' + (start + i) }))
      },
    }
  })
  await expect(list.getByText('Fetching history')).toBeVisible()
  await list.evaluate((el) => (el as ChatHistory).scrollToIndex(3200))
  await expect(list).toHaveAttribute('data-aborted', 'yes')
  await expect(list.getByText('History 3200', { exact: true })).toBeInViewport()
  await expect(list.getByRole('log')).toHaveAttribute('aria-busy', 'false')
  for (const index of [10, 8000, 1000]) {
    await list.evaluate((el, i) => (el as ChatHistory).scrollToIndex(i), index)
    await expect(list.getByText('History ' + index, { exact: true })).toBeInViewport()
    await expect.poll(() => rows(list).count()).toBeLessThan(55)
  }
})

test('reconnects a paged history and aborts work when removed', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  const list = page.locator('c2-chat-history')
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    let connectedAgain = false
    chat.dataSource = {
      total: 100_000,
      async getItems({ start, count, signal }) {
        if (!connectedAgain)
          await new Promise<void>((resolve) => {
            signal.addEventListener('abort', () => {
              connectedAgain = true
              resolve()
            })
          })
        return Array.from({ length: count }, (_, i) => ({ id: start + i, text: 'Entry ' + (start + i) }))
      },
    }
  })
  await expect(list.getByText('Loading messages…')).toBeVisible()
  await list.evaluate((el) => el.parentNode!.appendChild(el))
  await expect(list.getByText('Entry 99999')).toBeInViewport()
  // At eight million pixels Firefox can round the scroll offset by a CSS pixel.
  await expect.poll(() => distance(list)).toBeLessThanOrEqual(1)
})

test('keeps a renderer node mounted while it grows and the window changes', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  const list = page.locator('c2-chat-history')
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.items = Array.from({ length: 300 }, (_, id) => ({ id, text: 'Photo ' + id }))
    chat.renderItem = ({ item }) => {
      const body = document.createElement('div')
      body.textContent = item.text
      return body
    }
  })
  const photo = list.getByText('Photo 299')
  await expect(photo).toBeInViewport()
  await photo.evaluate((el) => {
    el.style.height = '220px'
  })
  await expect
    .poll(() =>
      rows(list)
        .last()
        .evaluate((el) => el.getBoundingClientRect().height),
    )
    .toBe(220)
  await list.evaluate((el) => (el as ChatHistory).scrollToIndex(294))
  await expect(list.getByText('Photo 294')).toBeInViewport()
  await expect(photo).toHaveCSS('height', '220px')
})

test('supports error recovery, empty data, JSON items', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-chat-history items='[{"id":1,"text":"First"}]'><span slot="error">Unavailable</span><span slot="empty">Empty</span></c2-chat-history>`,
  )
  const list = page.locator('c2-chat-history')
  await expect(list.getByText('First')).toBeVisible()
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    let attempt = 0
    chat.dataSource = {
      total: 1,
      async getItems() {
        if (!attempt++) throw new Error('test')
        return [{ id: 1, text: 'Fetched' }]
      },
    }
  })
  await expect(list.getByText('Unavailable')).toBeVisible()
  await list.evaluate((el) => (el as ChatHistory).retry())
  await expect(list.getByText('Fetched')).toBeVisible()
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.dataSource = undefined
    chat.items = []
  })
  await expect(list.getByText('Empty')).toBeVisible()
  await list.evaluate((el) => ((el as ChatHistory).items = undefined))
  await expect(list.getByText('Empty')).toBeVisible()
})

test('data request controls abort, refresh, retry and ignore stale replies', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-chat-history></c2-chat-history>`)
  await checkDataRequests(page.locator('c2-chat-history'))
})

test('says that it loads or could not, in the language of the page', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-chat-history></c2-chat-history></div>')
  const list = page.locator('c2-chat-history')
  await list.evaluate((el) => {
    ;(el as ChatHistory).dataSource = { total: 1, getItems: () => new Promise((_, reject) => el.addEventListener('fail', () => reject(new Error('test')))) }
  })
  await expect(list.getByRole('status').getByText('Chargement des messages…')).toBeVisible()
  await list.evaluate((el) => el.dispatchEvent(new Event('fail')))
  await expect(list.getByRole('alert')).toHaveText('Impossible de charger les messages.')
  await expect(list.locator('.c2-chat-message-list__visually-hidden').last()).toHaveText('Aller au dernier message')
})

test('reaching the top of local messages asks for older ones', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history has-more></c2-chat-history>')
  const list = page.locator('c2-chat-history')
  await list.evaluate((el) => {
    const chat = el as ChatHistory
    chat.addEventListener('load-older', () => (el.dataset.asked = String(Number(el.dataset.asked ?? 0) + 1)))
    chat.items = Array.from({ length: 30 }, (_, id) => ({ id, text: 'Message ' + id }))
  })
  await expect(list.getByText('Message 29', { exact: true })).toBeInViewport()
  await list.getByRole('log').hover()
  await expect(async () => {
    await page.mouse.wheel(0, -1000)
    await expect(list).toHaveAttribute('data-asked', '1', { timeout: 200 })
  }).toPass()
})
