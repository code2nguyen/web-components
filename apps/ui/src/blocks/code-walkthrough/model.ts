export interface CodeFile {
  language: string
  code: string
}
export interface WalkthroughStep {
  id: string
  title: string
  body: string
  file: string
  lines: [from: number, to: number]
}
export interface Walkthrough {
  title: string
  intro: string
  files: Record<string, CodeFile>
  steps: WalkthroughStep[]
}
export interface WalkthroughDisplay {
  lineNumbers: boolean
  wrap: boolean
}
export interface WalkthroughOptions {
  initial?: Walkthrough
  display?: WalkthroughDisplay
  // Space above the pinned code, in pixels. Use the height of a sticky page header plus a margin.
  offset?: number
  onStepChange?: (step: WalkthroughStep) => void
}

export const defaultDisplay: WalkthroughDisplay = { lineNumbers: true, wrap: true }

export const defaults: Walkthrough = {
  title: 'Search orders by customer',
  intro: 'Filter on the server, then show how many orders matched.',
  files: {
    'orders.ts': {
      language: 'typescript',
      code: [
        "import { orders } from './data'",
        '',
        'export function GET(request: Request) {',
        '  const { searchParams } = new URL(request.url)',
        "  const query = searchParams.get('q')?.trim().toLowerCase() ?? ''",
        '',
        '  const matches = orders.filter((order) =>',
        '    order.customer.toLowerCase().includes(query),',
        '  )',
        '',
        '  return Response.json({ orders: matches, total: matches.length })',
        '}',
      ].join('\n'),
    },
    'search.ts': {
      language: 'typescript',
      code: [
        'export async function searchOrders(query: string, signal: AbortSignal) {',
        '  const params = new URLSearchParams({ q: query })',
        "  const response = await fetch('/api/orders?' + params, { signal })",
        "  if (!response.ok) throw new Error('Search failed')",
        '',
        '  const { orders, total } = await response.json()',
        "  return { orders, label: total === 1 ? '1 order' : total + ' orders' }",
        '}',
      ].join('\n'),
    },
  },
  steps: [
    {
      id: 'read',
      title: 'Read the query',
      body: 'Take the search text from the URL, so a filtered list can be shared as a link. Trim it and ignore case. A missing value becomes an empty string.',
      file: 'orders.ts',
      lines: [4, 5],
    },
    {
      id: 'filter',
      title: 'Filter the orders',
      body: 'Compare the customer name in lower case too. An empty query matches every order, so the full list needs no special case.',
      file: 'orders.ts',
      lines: [7, 9],
    },
    {
      id: 'count',
      title: 'Show the count',
      body: 'Back in the browser, read the total from the response and turn it into a label. Pass an abort signal so a newer search can cancel this one.',
      file: 'search.ts',
      lines: [6, 7],
    },
  ],
}

// Ids carry a prefix because two walkthroughs on one page can share step names.
export const headingId = (prefix: string, step: WalkthroughStep) => prefix + '-' + step.id

export const contents = (steps: WalkthroughStep[], prefix: string) => steps.map((step) => ({ id: headingId(prefix, step), label: step.title }))

export const stepAt = (steps: WalkthroughStep[], prefix: string, id: string | null) => steps.find((step) => headingId(prefix, step) === id) ?? steps[0]

// The code viewer reads a typed \n in one-line code as a line break. A real one at the end keeps the text as written.
const oneLine = (code: string) => (!code.includes('\n') && code.includes('\\n') ? code + '\n' : code)

export const fileCode = (guide: Walkthrough, step: WalkthroughStep) => oneLine(guide.files[step.file].code)

// The lines of one step, without the indentation they share.
export function excerpt(guide: Walkthrough, { file, lines: [from, to] }: WalkthroughStep) {
  const lines = guide.files[file].code.split('\n').slice(from - 1, to)
  const indent = Math.min(...lines.filter((line) => line.trim()).map((line) => line.search(/\S/)))
  return oneLine(lines.map((line) => line.slice(indent)).join('\n'))
}

const frame = () => new Promise(requestAnimationFrame)
const waiting = new WeakSet<Element>()

// In a hidden tab the list falls back to the first step, which the reader did not reach. Returns whether the walkthrough
// is hidden, and then calls `again` once it is back and the list has settled.
export function waitUntilShown(toc: Element | null | undefined, again: () => void) {
  const root = toc?.closest('.code-walkthrough')
  if (!root || root.getClientRects().length) return false
  if (waiting.has(root)) return true
  waiting.add(root)
  new ResizeObserver(async (_, observer) => {
    if (!root.getClientRects().length) return
    observer.disconnect()
    waiting.delete(root)
    await frame()
    await frame()
    if (root.isConnected) again()
  }).observe(root)
  return true
}

type LineViewer = HTMLElement & { code?: string; highlightLines?: string; wrap?: boolean; updateComplete?: Promise<unknown> }

// c2n-workaround: c2-code-viewer cannot scroll to a line, so scroll its code until the highlighted lines are in the middle.
const revealed = new WeakMap<Element, string>()

function scrollToLines(viewer: LineViewer) {
  const body = viewer.shadowRoot?.querySelector('[part="body"]')
  const [from, to] = (viewer.highlightLines ?? '').split('-').map(Number)
  const lines = body?.querySelectorAll('.line')
  const first = lines?.[from - 1]?.getBoundingClientRect()
  const last = lines?.[to - 1]?.getBoundingClientRect()
  if (!body || !first || !last) return
  const space = Math.max(0, body.clientHeight - (last.bottom - first.top)) / 2
  body.scrollTo({ top: body.scrollTop + first.top - body.getBoundingClientRect().top - space, left: 0, behavior: 'instant' })
}

export async function reveal(viewer: LineViewer | null | undefined, step: string | undefined) {
  if (!viewer || typeof requestAnimationFrame === 'undefined') return
  // Let the framework pass the step on, then let the viewer draw it.
  await frame()
  await viewer.updateComplete
  // A new render of the same lines leaves the reader's own scrolling alone.
  const before = revealed.get(viewer)
  const now = JSON.stringify([step, viewer.highlightLines, viewer.wrap, viewer.code])
  if (now === before) return
  revealed.set(viewer, now)
  scrollToLines(viewer)
  if (before !== undefined) return
  // Turning a phone can bring the pinned code back. A change of height alone, such as a browser toolbar, leaves it to the reader.
  let width = viewer.offsetWidth
  new ResizeObserver(() => {
    if (viewer.offsetWidth === width) return
    width = viewer.offsetWidth
    scrollToLines(viewer)
  }).observe(viewer)
}
// End of the workaround.
