import { test, expect } from '../../../../tests/component-fixture'
import type { ChatMessageList } from '../src/chat-message-list'

test('uses local estimates for unseen rows, falls back on invalid values and preserves the visible anchor when estimates change', async ({
  page,
  renderScenario,
}) => {
  await renderScenario('<c2-chat-message-list></c2-chat-message-list>')
  const list = page.locator('c2-chat-message-list')
  const log = list.getByRole('log')
  const height = () => log.evaluate((el) => el.scrollHeight)
  await list.evaluate((el) => {
    const chat = el as ChatMessageList
    chat.estimateItemHeight = ({ item, index }) => (item.data === 'chart' ? 200 : [0, NaN, -1, Infinity][index % 4])
    chat.items = Array.from({ length: 1000 }, (_, id) => ({ id, text: 'Entry ' + id, data: id < 400 ? 'chart' : 'text' }))
    chat.renderItem = ({ item }) => {
      const row = document.createElement('div')
      row.style.height = '64px'
      row.textContent = item.text
      return row
    }
  })
  const defaultHeight = 1000 * 64 + 999 * 16 + 32
  await expect.poll(height).toBe(defaultHeight + 400 * 136)
  await list.evaluate((el) => (el as ChatMessageList).scrollToIndex(500))
  const y = await log.evaluate((el) => el.getBoundingClientRect().top)
  const drift = async () => Math.abs((await log.getByText('Entry 500', { exact: true }).evaluate((el) => el.getBoundingClientRect().top)) - y)
  await expect.poll(drift).toBeLessThan(2)
  await list.evaluate((el) => {
    ;(el as ChatMessageList).estimateItemHeight = ({ index }) => (index < 400 ? 300 : 64)
  })
  await expect.poll(height).toBe(defaultHeight + 400 * 236)
  await expect.poll(drift).toBeLessThan(2)
  await list.evaluate((el) => {
    ;(el as ChatMessageList).estimateItemHeight = undefined
  })
  await expect.poll(height).toBe(defaultHeight)
  await expect.poll(drift).toBeLessThan(2)
  await expect(list).toHaveJSProperty('unreadCount', 0)
})

test('appending and editing local messages reuse estimates at unchanged indices', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-message-list></c2-chat-message-list>')
  const calls = await page.locator('c2-chat-message-list').evaluate(async (el) => {
    const chat = el as ChatMessageList
    const indices: number[] = []
    chat.estimateItemHeight = ({ index, item }) => {
      indices.push(index)
      return item.data === 'chart' ? 240 : 70
    }
    chat.items = Array.from({ length: 10_000 }, (_, id) => ({ id, text: String(id) }))
    await chat.updateComplete
    indices.length = 0
    chat.items = [...chat.items, { id: 10_000, text: 'New' }]
    await chat.updateComplete
    chat.items = chat.items.map((item) => (item.id === 25 ? { ...item, data: 'chart' } : item))
    await chat.updateComplete
    return indices
  })
  expect(calls).toEqual([10_000, 25])
})

test('measured heights override estimates across prepends, streaming edits and estimator changes', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-message-list></c2-chat-message-list>')
  const list = page.locator('c2-chat-message-list')
  const log = list.getByRole('log')
  await list.evaluate((el) => {
    const chat = el as ChatMessageList
    chat.estimateItemHeight = () => 200
    chat.items = Array.from({ length: 100 }, (_, id) => ({ id, text: 'Entry ' + id }))
    chat.renderItem = ({ item }) => {
      const row = document.createElement('div')
      row.style.height = item.id === 50 ? '130px' : '64px'
      row.textContent = item.text
      return row
    }
    chat.scrollToIndex(50)
  })
  const pos = (text: string) => log.getByText(text, { exact: true }).evaluate((el) => el.getBoundingClientRect().top)
  const y = await log.evaluate((el) => el.getBoundingClientRect().top)
  await expect.poll(async () => (await pos('Entry 51')) - (await pos('Entry 50'))).toBe(146)
  await list.evaluate((el) => {
    const chat = el as ChatMessageList
    chat.items = [{ id: -1, text: 'Earlier' }, ...chat.items!, { id: 100, text: 'New' }]
  })
  await expect(list).toHaveJSProperty('unreadCount', 1)
  await expect.poll(async () => Math.abs((await pos('Entry 50')) - y)).toBeLessThan(2)
  await list.evaluate((el) => {
    const chat = el as ChatMessageList
    chat.estimateItemHeight = () => 350
    chat.items = chat.items!.map((item) => (item.id === 50 ? { ...item, text: 'Edited' } : item))
  })
  await expect.poll(async () => (await pos('Entry 51')) - (await pos('Edited'))).toBe(146)
  await expect.poll(async () => Math.abs((await pos('Edited')) - y)).toBeLessThan(2)
})

test('estimates fetched pages only, preserving measurements and leaving unloaded pages at 64px', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-message-list></c2-chat-message-list>')
  const list = page.locator('c2-chat-message-list')
  const log = list.getByRole('log')
  await list.evaluate((el) => {
    const chat = el as ChatMessageList
    chat.estimateItemHeight = ({ item }) => Number(item.data)
    chat.dataSource = {
      total: 1024,
      async getItems({ start, count }) {
        return Array.from({ length: count }, (_, i) => ({ id: start + i, text: 'Entry ' + (start + i), data: start + i === 1023 ? 160 : 120 }))
      },
    }
    chat.renderItem = ({ item }) => {
      const row = document.createElement('div')
      row.style.height = '120px'
      row.textContent = item.text
      return row
    }
  })
  await expect(log.getByText('Entry 1023')).toBeInViewport()
  // Only the last page is loaded. Its last row is actually 120px, not the predicted 160.
  const height = () => log.evaluate((el) => el.scrollHeight)
  const total = 1024 * 64 + 1023 * 16 + 32
  await expect.poll(height).toBe(total + 64 * 56)
  await list.evaluate((el) => (el as ChatMessageList).scrollToIndex(510))
  await expect(log.getByText('Entry 510', { exact: true })).toBeInViewport()
  await expect.poll(height).toBe(total + 3 * 64 * 56)
  const y = await log.evaluate((el) => el.getBoundingClientRect().top)
  await expect
    .poll(async () => Math.abs((await log.getByText('Entry 510', { exact: true }).evaluate((el) => el.getBoundingClientRect().top)) - y))
    .toBeLessThan(2)
  await list.evaluate((el) => {
    ;(el as ChatMessageList).estimateItemHeight = undefined
  })
  await expect.poll(height).toBeLessThan(total + 64 * 56)
  await expect.poll(height).toBeGreaterThan(total)
})
