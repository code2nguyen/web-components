#!/usr/bin/env node
/**
 * Every gallery card has the room its component needs: `<GalleryGrid columns>` must not squeeze one.
 *
 * Each grid of the built docs site is laid out twice at the width a laptop gives it: as written, then with one card per
 * row. A card is squeezed when something in it is cut, scrolls sideways or sticks out only as written, or when it is much
 * taller than it is alone (its content wraps). Fix it with fewer cards per row, or `wide=true` on that card's fence: see
 * "Choose how many cards share a row" in `apps/ui/AGENTS.md`.
 *
 * Runs after `pnpm run ui:build`, in about a minute: `node scripts/check-gallery-fit.mjs [component-id…]`.
 */
import { chromium } from '@playwright/test'
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'

const dist = resolve(import.meta.dirname, '../apps/ui/dist')
const base = '/web-components/'
const concurrency = 4
/** How much taller than alone a card may be: one line of text that wraps is fine. */
const TALLER = 1.25

if (!existsSync(join(dist, 'index.html'))) throw new Error('apps/ui/dist is missing: run `pnpm run ui:build` first')
const only = process.argv.slice(2)
const galleries = readdirSync(join(dist, 'components')).filter((id) => {
  const file = join(dist, 'components', id, 'gallery/index.html')
  // With one card per row there is nothing to compare.
  return (!only.length || only.includes(id)) && existsSync(file) && /class="gallery-grid gallery-grid--[23][ "]/.test(readFileSync(file, 'utf8'))
})

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
}
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
  let file = path.startsWith(base) ? join(dist, path.slice(base.length)) : ''
  if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!file.startsWith(dist) || !existsSync(file)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(response)
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`

/** What is cut or sticks out in each card, and how tall its content is. */
const measure = () => {
  // A box of one clipped pixel holds text for a screen reader, such as the table behind a chart: nobody sees it stick out.
  const unseen = (element) => element.clientWidth <= 1 && element.clientHeight <= 1 && getComputedStyle(element).overflow === 'hidden'
  const inside = function* (node) {
    for (const element of node.children) {
      if (unseen(element)) continue
      yield element
      // Its content moves sideways, that is what it is for: only its own box has to fit.
      if (element.matches('c2-carousel, c2-marquee, c2-scroll-area:is([orientation="horizontal"], [orientation="both"])')) continue
      if (element.shadowRoot) yield* inside(element.shadowRoot)
      yield* inside(element)
    }
  }
  return [...document.querySelectorAll(':is(.gallery-grid--2, .gallery-grid--3) > .example')].map((card) => {
    const canvas = card.querySelector('.example__canvas')
    const frame = canvas.getBoundingClientRect()
    let cut = 0
    for (const element of inside(canvas)) {
      if (element.clientWidth < 24) continue
      const style = getComputedStyle(element)
      if (style.visibility === 'hidden' || style.position === 'fixed') continue
      // A field scrolls its own text; what it holds is longer than it at any width.
      const clips = style.overflowX !== 'visible' && !['input', 'textarea'].includes(element.localName)
      const box = element.getBoundingClientRect()
      // A closed panel that waits beside its frame reaches further than what anybody sees.
      const waiting = (inner) => getComputedStyle(inner).visibility === 'hidden' && inner.getBoundingClientRect().right >= box.left + element.scrollWidth - 3
      if ((clips && element.scrollWidth - element.clientWidth > 3 && ![...inside(element)].some(waiting)) || (box.height && box.right > frame.right + 6)) cut++
    }
    const content = [...canvas.children].flatMap((element) => (element.localName === 'astro-island' ? [...element.children] : [element]))
    return { label: card.dataset.label ?? '', cut, height: Math.max(0, ...content.map((element) => element.getBoundingClientRect().height)) }
  })
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })

/** The squeezed cards of a gallery. `wait`: for its components to load and draw, in ms. */
async function check(context, id, wait) {
  const page = await context.newPage()
  try {
    await page.goto(`${origin}${base}components/${id}/gallery/`, { waitUntil: 'load' })
    const settle = () => page.evaluate((ms) => document.fonts.ready.then(() => new Promise((done) => setTimeout(done, ms))), wait)
    // Elements that load when they come into view.
    await page.evaluate(async () => {
      for (let top = 0; top < document.body.scrollHeight; top += 900) {
        window.scrollTo(0, top)
        await new Promise((done) => setTimeout(done, 40))
      }
    })
    await settle()
    const written = await page.evaluate(measure)
    await page.addStyleTag({ content: '.gallery-grid { --columns: 1 !important } .gallery-grid > .example { grid-column: auto !important }' })
    await settle()
    const alone = await page.evaluate(measure)
    const squeezed = written.flatMap((card, index) => {
      const { cut, height } = alone[index]
      const problem =
        card.cut > cut
          ? 'content is cut or scrolls sideways'
          : card.height > height * TALLER + 24
            ? `${Math.round((card.height / height - 1) * 100)}% taller than alone`
            : ''
      return problem ? [{ key: `${id}/${card.label}`, problem }] : []
    })
    return { cards: written.length, squeezed }
  } finally {
    await page.close()
  }
}

const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
await context.route('**/*', (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()))
const queue = [...galleries]
const suspects = []
let cards = 0
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (queue.length) {
      const id = queue.shift()
      const result = await check(context, id, 350)
      cards += result.cards
      if (result.squeezed.length) suspects.push(id)
    }
  }),
)
// Measured again alone and with more time: a busy machine may have measured a component before it was drawn.
const squeezed = []
for (const id of suspects) squeezed.push(...(await check(context, id, 1500)).squeezed)
await browser.close()
server.close()

for (const { key, problem } of squeezed) console.error(`[gallery-fit] ${key}: ${problem}`)
if (squeezed.length) {
  console.error('[gallery-fit] Put fewer cards on a row (`<GalleryGrid columns="2">` or `"1"`), or give the card its own with `wide=true`.')
  process.exitCode = 1
} else console.log(`[gallery-fit] ${cards} cards that share a row have the room they need.`)
