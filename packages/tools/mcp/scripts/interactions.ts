import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import type { Interaction } from '../src/registry-types.ts'
import { exampleSlug, themeExampleCss } from './gallery.ts'
import { readFences, splitStyle } from './fences.ts'

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const interactionSchema = z.object({
  kind: z.literal('interaction'),
  category: z.string().min(1),
  description: z.string().min(1),
  hint: z.string().min(1),
  labels: z.record(slug, z.object({ label: z.string().min(1), value: z.string().min(1) })).optional(),
  title: z.string().min(1),
  intents: z.array(z.string()).min(1),
  components: z.array(slug).min(1),
  gallery: z.object({ id: slug, slug: z.string().min(1) }).optional(),
  controls: z
    .object({
      dots: z.object({ label: z.string(), choices: z.record(z.string(), z.string()), default: z.string(), css: z.literal('--c2-slider__marker--size') }),
      time: z.object({ label: z.string(), attribute: z.literal('show-value') }),
    })
    .optional(),
  outcomes: z.array(z.string()).min(1),
  accessibility: z.string().min(1),
})

const read = (file: string) => readFileSync(file, 'utf8')
const optional = (file: string) => (existsSync(file) ? read(file) : '')

// Resolve the same authored card for Astro and the registry without executing its module.
export function readInteractions(root: string): Record<string, Interaction> {
  const content = join(root, 'apps/ui/src/content')
  const base = join(content, 'patterns')
  const pkg = JSON.parse(read(join(root, 'packages/umbrella/package.json')))
  const { tokens } = JSON.parse(read(join(root, 'packages/tools/theme/dist/tokens.json')))
  const entries: Record<string, Interaction> = {}
  const cards = new Set<string>()
  for (const dir of readdirSync(base, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue
    const id = slug.parse(dir.name)
    const folder = join(base, id)
    const meta = interactionSchema.parse(JSON.parse(read(join(folder, 'pattern.json'))))
    for (const component of meta.components) {
      if (!pkg.exports['./' + component]) throw new Error(`${id}: unknown component ${component}`)
    }
    const local = join(folder, 'example.html')
    const cssFile = join(folder, 'example.css')
    let html: string
    let css: string
    if (meta.gallery) {
      const key = meta.gallery.id + '/' + meta.gallery.slug
      if (cards.has(key) || existsSync(local) || existsSync(cssFile)) throw new Error(`${id}: competing sources for ${key}`)
      cards.add(key)
      const used = new Set<string>()
      const card = readFences(read(join(content, 'gallery', meta.gallery.id + '.mdx'))).find(
        (fence) => fence.meta.tag === 'MdxCodeBlock' && exampleSlug(fence.section, fence.meta.label ?? 'Example', used) === meta.gallery?.slug,
      )
      if (!card || card.meta.interaction !== id) throw new Error(`${id}: missing gallery binding ${key}`)
      const source = splitStyle(card.body)
      html = source.html
      css = source.css ?? ''
    } else {
      html = read(local)
      css = optional(cssFile)
    }
    const setup = optional(join(folder, 'setup.js'))
    if (!html.trim() || /<script\b/i.test(html) || /<\/script/i.test(setup)) throw new Error(`${id}: invalid example source`)
    if (meta.controls && (!setup || !/<c2-slider\b/.test(html) || !meta.controls.dots.choices[meta.controls.dots.default]))
      throw new Error(`${id}: incomplete scrubber`)
    // Component registration comes from the declared public entries, never local dependencies.
    if (/\bimport\s*(?:[('"`*{]|[\w$])|\bexport\s+(?:\*|\{[^}]*\})\s*from\b/.test(setup)) throw new Error(`${id}: setup must be self-contained`)
    entries[id] = { ...meta, id, version: pkg.version, html, css: themeExampleCss(css, tokens).css, setup }
  }
  return entries
}
