import type { Interaction } from '../registry-types.ts'
import type { VariantChanges } from './generate-code.ts'

function escapeAttribute(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
}

// Only the authored opening tag is rewritten. No hydrated DOM or live form state enters either copy.
function customize(html: string, changes: VariantChanges) {
  return html.replace(/<c2-slider(?=\s|>)([^>]*)>/, (_, attributes: string) => {
    const edits = new Map(Object.entries(changes.attributes ?? {}))
    const css = Object.entries(changes.css)
      .map(([name, value]) => `${name}: ${value};`)
      .join(' ')
    if (css) edits.set('style', css)
    const kept = attributes.replace(/\s+([\w-]+)(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/g, (original, name) => (edits.has(name) ? '' : original))
    let added = ''
    for (const [name, value] of edits) {
      if (!/^[a-z][\w-]*$/.test(name) || name.startsWith('on')) throw new Error('Invalid attribute')
      if (value !== 'false') added += value === 'true' ? ` ${name}` : ` ${name}="${escapeAttribute(value)}"`
    }
    return `<c2-slider${kept}${added}>`
  })
}

export function exportInteraction(entry: Interaction, changes: VariantChanges = { css: {} }, labels: Record<string, string> = {}) {
  const { controls } = entry
  const settings: string[] = []
  if (controls) {
    const { dots, time } = controls
    const size = changes.css[dots.css] ?? dots.choices[dots.default]
    const choice = Object.keys(dots.choices).find((name) => dots.choices[name] === size) ?? 'Custom'
    settings.push(`${dots.label} — ${choice} (${size})`, `${time.label} — ${changes.attributes?.[time.attribute] === 'true' ? 'on' : 'off'}`)
  }
  let html = controls ? customize(entry.html, changes) : entry.html
  for (const [key, field] of Object.entries(entry.labels ?? {})) {
    const value = labels[key]?.trim() || field.value
    settings.push(`${field.label} — ${value}`)
    html = html.replace(/^<([a-z0-9-]+)/, (_, tag) => `<${tag} data-${key}="${escapeAttribute(value)}"`)
  }
  const imports = ['@c2n/components/theme.css', ...entry.components.map((id) => '@c2n/components/' + id)]
  const source = [
    entry.css && `<style>\n${entry.css}\n</style>`,
    html,
    `<script type="module">\n${imports.map((path) => `import '${path}'`).join('\n')}\n${entry.setup}</script>`,
  ]
    .filter(Boolean)
    .join('\n\n')
  const prompt = [
    `Implement “${entry.title}” in my project using @c2n/components@${entry.version}. The HTML below runs with an ES module bundler such as Vite.`,
    ...settings,
    entry.accessibility,
    'Verify these behaviors.',
    ...entry.outcomes.map((outcome) => '- ' + outcome),
    '\n```html',
    source,
    '```',
  ].join('\n')
  return { source, prompt }
}
