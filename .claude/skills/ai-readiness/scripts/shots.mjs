// Screenshots single usage rows and gallery cards of the built docs site, in the light and the dark theme, so a fix
// made for the AI readiness score can be checked by eye: a row that looks like its neighbour, a card cut off, a
// console error. Run `pnpm run ui:build` first; this serves `apps/ui/dist` with `astro preview` itself.
//
//   node .claude/skills/ai-readiness/scripts/shots.mjs <id>[:<label>]… [--gallery] [--sheet] [--port 4394]
//
// `<id>` alone takes every usage row of the component's Docs page (or every gallery card with `--gallery`);
// `<id>:<label>` one row or card. Writes test-results/ai-readiness/shots/<id>--<label>.<theme>.png and prints the
// console errors per page. Exits 1 on a page error.
//
// `--sheet` also lays this run's screenshots out twelve to a page, each under its name, in
// test-results/ai-readiness/shots/sheets/<theme>-<n>.png: read those first when a run takes dozens of images, and
// open a single screenshot only for a card that looks wrong.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COMPONENT_TOPICS } from '../../../../apps/ui/src/data/component-topics.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const require = createRequire(join(root, 'package.json'))
const { chromium } = require('playwright')
const args = process.argv.slice(2)
const gallery = args.includes('--gallery')
const sheet = args.includes('--sheet')
const port = Number(args[args.indexOf('--port') + 1]) || 4394
const targets = args
  .filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--port')
  .map((a) => {
    const [id, ...label] = a.split(':')
    return { id, label: label.join(':') || undefined }
  })
if (targets.length === 0) {
  console.error('usage: shots.mjs <id>[:<label>]… [--gallery]')
  process.exit(2)
}
const out = join(root, 'test-results/ai-readiness/shots')
mkdirSync(out, { recursive: true })
const base = `http://localhost:${port}/web-components`

// Astro 7 backgrounds `astro preview` for an AI agent unless ASTRO_PREVIEW_BACKGROUND is set: keep it in the foreground.
const preview = spawn('pnpm', ['exec', 'astro', 'preview', '--port', String(port)], {
  cwd: join(root, 'apps/ui'),
  stdio: 'ignore',
  detached: true,
  env: { ...process.env, ASTRO_PREVIEW_BACKGROUND: '1' },
})
const stop = () => {
  try {
    process.kill(-preview.pid, 'SIGTERM')
  } catch {
    // already gone
  }
}
process.on('exit', stop)
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`${base}/`)).ok) break
  } catch {
    // not up yet
  }
  await new Promise((done) => setTimeout(done, 500))
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
let failed = false
/** This run's screenshots per theme, for the contact sheets. */
const taken = { light: [], dark: [] }
for (const theme of ['light', 'dark']) {
  // A component whose docs are split into topics has its examples on several pages.
  const pages = targets.flatMap(({ id, label }) =>
    gallery
      ? [{ id, label, path: `/components/${id}/gallery/` }]
      : ['', ...(COMPONENT_TOPICS[id] ?? []).map((topic) => `${topic.id}/`)].map((topic) => ({ id, label, path: `/components/${id}/${topic}` })),
  )
  for (const { id, label, path } of pages) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => message.type() === 'error' && !message.text().startsWith('Failed to load resource') && errors.push(message.text()))
    await page.addInitScript((value) => {
      try {
        localStorage.setItem('c2n-theme', value)
      } catch {
        // no storage in this frame
      }
    }, theme)
    const response = await page.goto(`${base}${path}`, { waitUntil: 'networkidle' }).catch(() => null)
    if (!response?.ok()) {
      // An icon set is documented under /icons/.
      await page.goto(`${base}/icons/${id}/`, { waitUntil: 'networkidle' })
    }
    await page.waitForTimeout(1200)
    const named = label ? `[data-label=${JSON.stringify(label)}]` : '[data-label]'
    // A Docs page's usage rows, or the example frames (gallery cards, icon-page examples).
    const items = page.locator(gallery ? `figure.example${named}` : `section.usage ${named}, .table-example${label ? named : ''}, figure.example${named}`)
    const count = await items.count()
    if (count === 0) console.log(`${theme} ${path}: nothing matches ${label ? `"${label}"` : 'on the page'}`)
    for (let i = 0; i < count; i++) {
      const item = items.nth(i)
      const name = (await item.getAttribute('data-label')) ?? `item-${i + 1}`
      await item.scrollIntoViewIfNeeded()
      await page.waitForTimeout(400)
      // Two labels can spell the same file name (`A/B`, `A B`): number the later one, so neither screenshot is lost.
      const slug = `${id}--${name.replace(/[^a-z0-9]+/gi, '-')}`
      const repeats = taken[theme].filter((shot) => shot.slug === slug).length
      const file = join(out, `${slug}${repeats ? `-${repeats + 1}` : ''}.${theme}.png`)
      await item.screenshot({ path: file })
      taken[theme].push({ file, slug, caption: `${id} · ${name}` })
    }
    if (errors.length) {
      failed = true
      console.log(`${theme} ${id}: ${errors.slice(0, 3).join(' | ')}`)
    }
    await page.close()
  }
}
if (sheet) {
  const sheets = join(out, 'sheets')
  // Emptied first: a sheet left by an earlier, longer run would read as part of this one.
  rmSync(sheets, { recursive: true, force: true })
  mkdirSync(sheets, { recursive: true })
  const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
  const PER_SHEET = 12
  for (const [theme, shots] of Object.entries(taken)) {
    const paper = theme === 'dark' ? '#18181b' : '#f4f4f5'
    const ink = theme === 'dark' ? '#e4e4e7' : '#18181b'
    for (let start = 0; start < shots.length; start += PER_SHEET) {
      const cells = shots
        .slice(start, start + PER_SHEET)
        .map(
          ({ file, caption }) =>
            `<figure><div><img src="data:image/png;base64,${readFileSync(file).toString('base64')}"></div><figcaption>${escape(caption)}</figcaption></figure>`,
        )
        .join('')
      const page = await browser.newPage({ viewport: { width: 1920, height: 1300 } })
      await page.setContent(
        `<style>
          body { margin: 0; padding: 12px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; background: ${paper}; color: ${ink}; font: 13px system-ui, sans-serif; }
          figure { margin: 0; min-width: 0; }
          figure div { height: 380px; display: grid; place-items: center; }
          img { max-width: 100%; max-height: 380px; }
          figcaption { padding-top: 4px; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        </style>${cells}`,
        { waitUntil: 'load' },
      )
      await page.screenshot({ path: join(sheets, `${theme}-${String(start / PER_SHEET + 1).padStart(2, '0')}.png`), fullPage: true })
      await page.close()
    }
  }
  console.log(`Contact sheets in ${sheets}`)
}
await browser.close()
console.log(`Screenshots in ${out}`)
stop()
process.exit(failed ? 1 : 0)
