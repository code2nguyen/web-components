import { createHighlighter } from 'shiki'
import { rawElement } from './raw-element'
import type { Line } from './example-lines'

/** Every line of the samples with its colours, by its text. */
export async function colouredLines(samples: { lines: Line[]; lang: 'html' | 'typescript' }[]): Promise<Record<string, string>> {
  const highlighter = await createHighlighter({ themes: ['github-light', 'github-dark-default'], langs: ['html', 'typescript'] })
  const coloured: Record<string, string> = {}
  for (const { lines, lang } of samples) {
    const html = highlighter.codeToHtml(lines.map(({ text }) => text).join('\n'), {
      lang,
      themes: { light: 'github-light', dark: 'github-dark-default' },
      defaultColor: false,
    })
    const rows = /<code>([\s\S]*)<\/code>/.exec(html)![1]!.split('\n')
    lines.forEach(({ text }, index) => (coloured[text] ??= rows[index]!.replace(/^<span class="line">([\s\S]*)<\/span>$/, '$1')))
  }
  highlighter.dispose()
  return coloured
}

export const copyButton = rawElement(
  'c2-icon-button',
  { class: 'site-icon-button site-icon-button--sm code-block__copy', 'aria-label': 'Copy code', tooltip: 'Copy' },
  '<c2-feather-copy class="code-block__copy-icon"></c2-feather-copy><c2-feather-check class="code-block__check-icon"></c2-feather-check>',
)
