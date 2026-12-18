import { dedent } from './usage.ts'

function parseFenceMeta(meta: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const m of meta.matchAll(/([^=,;\s]+)=([^,;]+)/g)) result[m[1]] = m[2].trim()
  return result
}

interface Fence {
  lang: string
  meta: Record<string, string>
  body: string
  /** Nearest `## Heading` above the fence. */
  section?: string
}

export function readFences(body: string): Fence[] {
  const fences: Fence[] = []
  const lines = body.split('\n')
  let section: string | undefined
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const heading = /^##\s+(.+)$/.exec(line)
    if (heading) section = heading[1].trim()
    const open = /^```([a-z]+)\s+(.*)$/.exec(line)
    if (!open) continue
    const bodyLines: string[] = []
    let j = i + 1
    while (j < lines.length && lines[j] !== '```') bodyLines.push(lines[j++])
    fences.push({ lang: open[1], meta: parseFenceMeta(open[2]), body: bodyLines.join('\n').trim(), section })
    i = j
  }
  return fences
}

/**
 * Astro hydration directives (`client:only="lit"`, `client:load`) are how the docs site renders a fence; they mean
 * nothing in the application an agent copies the example into, so the registry never carries them.
 */
export function stripAstroDirectives(html: string): string {
  return html.replace(/\s+client:[a-z]+(?:="[^"]*")?/g, '')
}

export function splitStyle(fence: string): { css?: string; html: string } {
  const html = stripAstroDirectives(fence)
  const style = /<style>([\s\S]*?)<\/style>/.exec(html)
  if (!style) return { html: html.trim() }
  return { css: dedent(style[1]), html: html.replace(style[0], '').trim() }
}
