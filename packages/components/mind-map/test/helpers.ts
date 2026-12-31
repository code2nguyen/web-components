import type { Locator, Page } from '@playwright/test'
import { expect } from '../../../../tests/component-fixture'
import type { MindMap } from '../src/mind-map'
import type { MindMapNode } from '../src/mind-map-types'

// Shared by the suites of `c2-mind-map` and `c2-mind-map-editor`.

export const plan: MindMapNode = {
  id: 'root',
  label: 'Q3 launch',
  children: [
    {
      id: 'mkt',
      label: 'Marketing',
      children: [
        {
          id: 'ads',
          label: 'Paid ads',
          children: [
            { id: 'search', label: 'Search' },
            { id: 'social', label: 'Social' },
          ],
        },
        { id: 'seo', label: 'SEO refresh' },
        {
          id: 'event',
          label: 'Launch event',
          children: [
            { id: 'venue', label: 'Venue' },
            { id: 'speakers', label: 'Speakers' },
          ],
        },
      ],
    },
    {
      id: 'eng',
      label: 'Engineering',
      children: [
        {
          id: 'api',
          label: 'Public API',
          children: [
            { id: 'rate', label: 'Rate limits' },
            { id: 'sdks', label: 'SDKs' },
          ],
        },
        { id: 'perf', label: 'Performance' },
        { id: 'mig', label: 'Data migration' },
      ],
    },
    {
      id: 'prod',
      label: 'Product',
      children: [
        { id: 'onb', label: 'Onboarding flow' },
        { id: 'price', label: 'Pricing page' },
        { id: 'notes', label: 'Release notes' },
      ],
    },
    {
      id: 'sup',
      label: 'Support',
      children: [
        { id: 'help', label: 'Help center' },
        { id: 'train', label: 'Agent training' },
      ],
    },
  ],
}

export const small: MindMapNode = {
  id: 'root',
  label: 'Trip',
  children: [
    {
      id: 'a',
      label: 'Alpha',
      side: 'right',
      children: [
        { id: 'a1', label: 'One' },
        { id: 'a2', label: 'Two' },
        { id: 'a3', label: 'Three' },
      ],
    },
    { id: 'b', label: 'Bravo', side: 'left', children: [{ id: 'b1', label: 'Four' }] },
  ],
}

const json = (data: unknown) => JSON.stringify(data).replaceAll("'", '&#39;')

const markup = (tag: string, data: MindMapNode, attributes: string) =>
  `<${tag} label="Launch plan" ${attributes} data='${json(data)}'></${tag}><button id="after">After</button>`
export const mindMap = (data: MindMapNode, attributes = '') => markup('c2-mind-map', data, attributes)
export const mindMapEditor = (data: MindMapNode, attributes = '') => markup('c2-mind-map-editor', data, attributes)

export const host = (page: Page) => page.locator('c2-mind-map, c2-mind-map-editor')
export const topic = (page: Page, name: string) => page.getByRole('treeitem', { name, exact: true })
export const status = (page: Page) => host(page).locator('div.live')
export const focusedId = (page: Page) => host(page).evaluate((map) => (map.shadowRoot!.activeElement as HTMLElement | null)?.dataset.id ?? null)
export const dataOf = (page: Page) => host(page).evaluate((map: MindMap) => map.data)
export const childLabels = async (page: Page, id: string) =>
  host(page).evaluate((map: MindMap, nodeId) => (map.getNode(nodeId)?.children ?? []).map((child) => child.label), id)

/** Waits for the layout: the second render, its measurement and the render it asks for. */
export async function settle(page: Page) {
  await host(page).evaluate(async (map: MindMap) => {
    for (let i = 0; i < 3; i++) {
      await map.updateComplete
      await new Promise((resolve) => requestAnimationFrame(resolve))
    }
  })
}

export async function render(page: Page, renderScenario: (html: string) => Promise<void>, markup: string) {
  await renderScenario(markup)
  await settle(page)
}

export async function box(locator: Locator) {
  const rect = await locator.boundingBox()
  if (!rect) throw new Error('Expected a visible topic')
  return { ...rect, cx: rect.x + rect.width / 2, cy: rect.y + rect.height / 2 }
}

/** Records the map's events on the page, for `events()`. */
export async function record(page: Page) {
  await host(page).evaluate((map) => {
    const log: { type: string; bubbles: boolean; detail: unknown }[] = []
    ;(window as unknown as { mapEvents: typeof log }).mapEvents = log
    for (const type of ['before-change', 'change', 'selection-change', 'node-click']) {
      map.addEventListener(type, (event) => {
        const detail = (event as CustomEvent).detail
        log.push({ type, bubbles: event.bubbles, detail: JSON.parse(JSON.stringify(detail)) })
      })
    }
  })
}

type Logged = {
  type: string
  bubbles: boolean
  detail: { action?: { type: string; node: MindMapNode; parent: MindMapNode | null; index: number }; node?: MindMapNode; data?: MindMapNode }
}
export const events = (page: Page) => page.evaluate(() => (window as unknown as { mapEvents: Logged[] }).mapEvents)

export async function focusTopic(page: Page, name: string) {
  await topic(page, name).focus()
  await expect.poll(() => host(page).evaluate((map) => (map.shadowRoot!.activeElement as HTMLElement | null)?.getAttribute('aria-label'))).toBe(name)
}

export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
}

/** Dispatches the copy event the browser fires for Ctrl/⌘+C and returns what the map wrote on it. */
export async function copy(page: Page): Promise<string | undefined> {
  // Dispatched as is: the system clipboard needs a permission only Chromium can grant, and the map only ever writes to
  // the event's own clipboard data.
  return page.evaluate(() => {
    // Engines differ on the constructor's `clipboardData` (some drop it, Firefox copies it), so the event carries a
    // stand-in defined on itself that records what the map writes.
    const written = new Map<string, string>()
    const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', {
      value: { setData: (type: string, value: string) => written.set(type, value), getData: (type: string) => written.get(type) ?? '' },
    })
    document.dispatchEvent(event)
    return written.get('text/plain')
  })
}

export async function paste(page: Page, text: string) {
  await page.evaluate((pasted) => {
    const data = new DataTransfer()
    data.setData('text/plain', pasted)
    const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: data })
    document.dispatchEvent(event)
  }, text)
}
