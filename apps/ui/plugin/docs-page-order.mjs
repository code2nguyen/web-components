/**
 * Puts the live example first on a component's Docs page. The pages (`src/content/components/*.mdx`) are written as a
 * description, `## Import` and `## Usage`; on screen they read as the usage example, the import line, the description
 * and the usage text under "About", then the sections: those of Usage, a level up, and whatever others the page has.
 *
 * The "Usage" and "Import" headings stay in the document for screen readers and for links to `#usage` and `#import`:
 * the example and the import line need no title on screen.
 */
const isHeading = (node, text) => node.type === 'heading' && node.depth === 2 && node.children.length === 1 && node.children[0].value === text
const isExample = (node) => node.type === 'code' && /\btag=UsageBlock\b/.test(node.meta ?? '')

export const DocsPageOrder = () => (tree, file) => {
  if (!/[\\/]content[\\/]components[\\/]/.test(file.path ?? '')) return
  const { children } = tree
  const importAt = children.findIndex((node) => isHeading(node, 'Import'))
  const usageAt = children.findIndex((node) => isHeading(node, 'Usage'))
  if (importAt === -1 || usageAt === -1) return

  const sectionFrom = (start) => {
    const next = children.findIndex((node, index) => index > start && node.type === 'heading' && node.depth <= 2)
    return children.slice(start, next === -1 ? children.length : next)
  }
  const [importHeading, ...importing] = sectionFrom(importAt)
  const [usageHeading, ...using] = sectionFrom(usageAt)
  const example = using.find(isExample)
  for (const heading of [importHeading, usageHeading]) heading.data = { ...heading.data, hProperties: { className: ['visually-hidden'] } }

  const moved = new Set([importHeading, ...importing, usageHeading, ...using])
  const rest = children.filter((node) => !moved.has(node))
  const firstHeading = rest.findIndex((node) => node.type === 'heading')
  const before = firstHeading === -1 ? rest : rest.slice(0, firstHeading)
  const setup = before.filter((node) => node.type === 'mdxjsEsm')
  // `### Editing` under Usage becomes a section of the page, so the import and the description stay near the top.
  const firstTopic = using.findIndex((node) => node.type === 'heading')
  const topics = firstTopic === -1 ? [] : using.slice(firstTopic)
  for (const node of topics) if (node.type === 'heading') node.depth -= 1
  const usageText = (firstTopic === -1 ? using : using.slice(0, firstTopic)).filter((node) => node !== example)
  const about = [...before.filter((node) => node.type !== 'mdxjsEsm'), ...usageText]

  tree.children = [
    ...setup,
    usageHeading,
    ...(example ? [example] : []),
    importHeading,
    ...importing,
    ...(about.length ? [{ type: 'heading', depth: 2, children: [{ type: 'text', value: 'About' }] }, ...about] : []),
    ...topics,
    ...(firstHeading === -1 ? [] : rest.slice(firstHeading)),
  ]
}

/** Keeps a short piece of inline code (`--c2-card--gap`) on one line: a break after its hyphens is hard to read. */
export const WholeCode = () => (tree) => {
  const walk = (node) => {
    if (node.type === 'inlineCode' && node.value.length <= 36) node.data = { ...node.data, hProperties: { className: ['whole'] } }
    node.children?.forEach(walk)
  }
  walk(tree)
}
