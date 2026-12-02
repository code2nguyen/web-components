// The rule every gallery page follows: one card labelled `Default`, showing the component as it ships, so it sets no
// `--c2-*` variable. Shared by `docs:check` (every page) and `check:docs-mdx` (the page an agent just wrote).
const FENCE = /```html\s+([^\n]*\btag=MdxCodeBlock[^\n]*)\n([\s\S]*?)```/g

/** @returns {string | undefined} what is wrong with the page's Default card, if anything */
export function galleryBaselineProblem(source) {
  const baseline = [...source.matchAll(FENCE)].find((match) => /(?:^|[,;\s])label=Default(?:[,;]|$)/.test(match[1]))
  if (!baseline) return 'missing a Default gallery sample'
  if (/--c2-[a-z0-9_-]+\s*:/.test(baseline[2])) return 'Default sample changes a c2n CSS variable'
}
