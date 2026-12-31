import type { Page } from '@playwright/test'
import { test, expect } from '../../../../tests/component-fixture'
import type { ChatHistory } from '../src/chat-history'

interface Row {
  id: number | string
  text: string
  data: number
}

async function show(page: Page, heights: number[], height = 700) {
  const list = page.locator('c2-chat-history')
  await list.evaluate(
    (node, [heights, height]) => {
      const chat = node as ChatHistory
      chat.style.height = height + 'px'
      chat.renderItem = ({ item }) => {
        const row = document.createElement('div')
        row.style.height = item.data + 'px'
        row.textContent = item.text
        return row
      }
      chat.items = heights.map((data, id) => ({ id, text: 'm' + id, data }))
    },
    [heights, height] as const,
  )
  return list
}

/** Vertical space between consecutive mounted rows: the list's own gap everywhere, when nothing overlaps. */
const gaps = (page: Page) =>
  page.locator('c2-chat-history').evaluate((node) => {
    const boxes = [...node.shadowRoot!.querySelectorAll('.history-row')].map((row) => row.getBoundingClientRect()).sort((a, b) => a.top - b.top)
    return boxes.slice(1).map((box, index) => Math.round(box.top - boxes[index].bottom))
  })
const change = (page: Page, edit: (rows: Row[]) => Row[]) =>
  page.locator('c2-chat-history').evaluate((node, source) => {
    const chat = node as ChatHistory
    chat.items = new Function('rows', `return (${source})(rows)`)(chat.items)
  }, edit.toString())
const top = (page: Page, text: string) =>
  page
    .getByRole('log')
    .getByText(text, { exact: true })
    .evaluate((row) => Math.round(row.getBoundingClientRect().top))
/** The same once the list has come to rest: WebKit animates a wheel scroll, and rows are measured after a jump. */
const settledTop = async (page: Page, text: string) => {
  let last = NaN
  let still = 0
  await expect
    .poll(
      async () => {
        const now = await top(page, text)
        still = now === last ? still + 1 : 0
        last = now
        return still
      },
      { intervals: [100] },
    )
    .toBeGreaterThanOrEqual(4)
  return last
}

test('removing, inserting or reordering messages keeps every row at its own height', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  await show(page, [40, 40, 300, 40, 200])
  await expect.poll(() => gaps(page)).toEqual([16, 16, 16, 16])
  await change(page, (rows) => rows.filter((row) => row.id !== 1))
  await expect.poll(() => gaps(page)).toEqual([16, 16, 16])
  await change(page, (rows) => [...rows.slice(0, 2), { id: 'new', text: 'new', data: 120 }, ...rows.slice(2)])
  await expect.poll(() => gaps(page)).toEqual([16, 16, 16, 16])
  await change(page, (rows) => [...rows].reverse())
  await expect.poll(() => gaps(page)).toEqual([16, 16, 16, 16])
})

test('deleting the first visible message leaves the reader where they were', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  const list = await show(page, Array(100).fill(80), 400)
  await expect(list).toHaveJSProperty('atBottom', true)
  await list.evaluate((node) => (node as ChatHistory).scrollToIndex(50))
  await expect(list).toHaveJSProperty('atBottom', false)
  await expect(page.getByText('m52', { exact: true })).toBeInViewport()
  const before = await settledTop(page, 'm52')
  await change(page, (rows) => rows.filter((row) => row.id !== 50))
  await expect(page.getByText('m50', { exact: true })).toHaveCount(0)
  await expect(list).toHaveJSProperty('atBottom', false)
  await expect.poll(() => top(page, 'm52')).toBe(before)
})

test('a reply that takes its server id while it is being read stays in place', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  const list = await show(page, [...Array(20).fill(80), 1500], 400)
  await expect(list).toHaveJSProperty('atBottom', true)
  // The tall reply has to be measured first, or the scroll ends in the messages above it.
  await expect.poll(() => page.getByRole('log').evaluate((log) => log.scrollHeight)).toBeGreaterThan(3000)
  // In one step: a wheel scroll can still be moving when the position is read.
  await page.getByRole('log').evaluate((log) => (log.scrollTop -= 600))
  await expect(list).toHaveJSProperty('atBottom', false)
  const before = await settledTop(page, 'm20')
  await change(page, (rows) => rows.map((row) => (row.id === 20 ? { ...row, id: 'server' } : row)))
  await expect(list).toHaveJSProperty('atBottom', false)
  await expect.poll(() => top(page, 'm20')).toBe(before)
})

test('another conversation opens at its latest message, even with a message of the first one', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  const list = await show(page, Array(40).fill(80), 400)
  await expect(list).toHaveJSProperty('atBottom', true)
  await list.evaluate((node) => (node as ChatHistory).scrollToIndex(20))
  await expect(list).toHaveJSProperty('atBottom', false)
  await change(page, (rows) => [rows[0], ...Array.from({ length: 30 }, (_, index) => ({ id: 'b' + index, text: 'b' + index, data: 80 }))])
  await expect(page.getByText('b29', { exact: true })).toBeInViewport()
  await expect(list).toHaveJSProperty('atBottom', true)
  // A short one too, whose greeting is half of it.
  await list.evaluate((node) => (node as ChatHistory).scrollToIndex(15))
  await expect(list).toHaveJSProperty('atBottom', false)
  await change(page, (rows) => [rows[0], { id: 'c', text: 'c', data: 3000 }])
  await expect(list).toHaveJSProperty('atBottom', true)
})

test('deleting a tall first message fills the view from the start', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  const list = await show(page, [1000, ...Array(40).fill(80)], 480)
  await expect(list).toHaveJSProperty('atBottom', true)
  await list.evaluate((node) => (node as ChatHistory).scrollToIndex(0))
  await expect(page.getByText('m0', { exact: true })).toBeInViewport()
  await change(page, (rows) => rows.slice(1))
  await expect(page.getByText('m1', { exact: true })).toBeInViewport()
  await expect(page.getByText('m4', { exact: true })).toBeInViewport()
})

test('older messages loaded with a new date separator keep the reader on the message they were at', async ({ page, renderScenario }) => {
  await renderScenario('<c2-chat-history></c2-chat-history>')
  const list = await show(page, [40, ...Array(60).fill(80)], 400)
  await expect(list).toHaveJSProperty('atBottom', true)
  await list.evaluate((node) => (node as ChatHistory).scrollToIndex(0))
  await expect(page.getByText('m1', { exact: true })).toBeInViewport()
  await change(page, (rows) => [
    { id: 'monday', text: 'monday', data: 40 },
    ...Array.from({ length: 20 }, (_, i) => ({ id: 'o' + i, text: 'o' + i, data: 80 })),
    ...rows.slice(1),
  ])
  await expect(page.getByText('m1', { exact: true })).toBeInViewport()
  await expect(page.getByText('monday', { exact: true })).toHaveCount(0)
})
