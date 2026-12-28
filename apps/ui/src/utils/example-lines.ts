/** A line of the code beside a live example. A line that a control of the example added or changed is marked. */
export interface Line {
  text: string
  marked: boolean
}
export const line = (text: string, marked = false): Line => ({ text, marked })

/** The lines as the code of a page. They were escaped and coloured by the build (`example-code.ts`): none comes from its reader. */
export const linesHtml = (lines: Line[], coloured: Record<string, string>) =>
  lines.map(({ text, marked }) => `<span class="line${marked ? ' is-marked' : ''}">${coloured[text]}</span>`).join('\n')
