/** Turns a text style into measured, placed runs: several lines, a width to keep to, and runs in fonts of their own. */
import { textWidth, type Mark, type MarkStyle, type TextRun } from './scene.js'

export interface TextFont {
  font?: string
  fontSize?: number
  fontWeight?: number | string
  fontFamily?: string
}

/** Space around a run: top, right, bottom, left. */
type Padding = readonly [number, number, number, number]

export interface TextStyle extends TextFont {
  text?: string
  x?: number
  y?: number
  align?: 'left' | 'center' | 'right'
  verticalAlign?: 'top' | 'middle' | 'bottom'
  color?: string
  fill?: string
  opacity?: number
  lineHeight?: number
  /** Cuts or wraps the text to `width`, as `overflow` says. */
  width?: number
  overflow?: 'truncate' | 'break' | 'breakAll' | 'none'
  ellipsis?: string
  /** With `lineOverflow: 'truncate'`, the lines past this height are left out. */
  height?: number
  lineOverflow?: 'truncate'
  /** A halo behind the characters. */
  textBorderColor?: string
  textBorderWidth?: number
  /** Fonts by name, for the runs written `{name|text}`. */
  rich?: Record<string, TextFont & { color?: string; fill?: string; padding?: Padding }>
}

/** What a chart's own text falls back to. */
export interface TextDefaults {
  fontSize: number
  fontFamily: string
  color: string
}

export interface TextBox {
  x: number
  y: number
  width: number
  height: number
}

const fontOf = (style: TextFont, base: TextFont, defaults: TextDefaults): string =>
  style.font ??
  `${style.fontWeight ?? base.fontWeight ?? 400} ${style.fontSize ?? base.fontSize ?? defaults.fontSize}px ${style.fontFamily ?? base.fontFamily ?? defaults.fontFamily}`

const NONE: Padding = [0, 0, 0, 0]

const sizeOf = (font: string): number => parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '12')

/** `text` cut to `width` with an ellipsis, found by halving. */
export function truncate(text: string, width: number, font: string, ellipsis = '...'): string {
  if (textWidth(text, font) <= width) return text
  const room = width - textWidth(ellipsis, font)
  if (room <= 0) return ''
  let [low, high] = [0, text.length]
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (textWidth(text.slice(0, middle), font) <= room) low = middle
    else high = middle - 1
  }
  return low > 0 ? text.slice(0, low) + ellipsis : ''
}

/** `text` broken at its spaces so that no line is wider than `width`; a word wider than that keeps a line to itself. */
function wrap(text: string, width: number, font: string): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word
    if (line && textWidth(longer, font) > width) {
      lines.push(line)
      line = word
    } else line = longer
  }
  lines.push(line)
  return lines
}

interface Part {
  text: string
  font: string
  fill: string
  padding?: Padding
}

/** Lays a text out around its anchor. `null` when there is nothing to draw. */
export function layoutText(style: TextStyle, defaults: TextDefaults): { runs: TextRun[]; box: TextBox } | null {
  const text = style.text === undefined || style.text === null ? '' : String(style.text)
  if (!text) return null
  const font = fontOf(style, {}, defaults)
  const fill = style.fill ?? style.color ?? defaults.color
  const { width, rich } = style
  let lines: Part[][]
  if (rich) {
    lines = text.split('\n').map((line) => parts(line, style, rich, font, fill, defaults))
  } else {
    let plain = text.split('\n')
    if (width !== undefined && style.overflow === 'truncate') plain = plain.map((line) => truncate(line, width, font, style.ellipsis))
    if (width !== undefined && (style.overflow === 'break' || style.overflow === 'breakAll')) plain = plain.flatMap((line) => wrap(line, width, font))
    lines = plain.map((line) => [{ text: line, font, fill }])
  }
  const heights = lines.map((line) => style.lineHeight ?? Math.max(...line.map(({ font, padding: [above, , below] = NONE }) => sizeOf(font) + above + below)))
  if (style.lineOverflow === 'truncate' && style.height !== undefined) {
    let used = 0
    const kept = heights.findIndex((height) => (used += height) > style.height! + 0.5)
    if (kept >= 0) lines = lines.slice(0, kept)
  }
  const total = heights.slice(0, lines.length).reduce((sum, height) => sum + height, 0)
  const [x, y] = [style.x ?? 0, style.y ?? 0]
  const { align = 'left', verticalAlign = 'top' } = style
  let top = verticalAlign === 'middle' ? y - total / 2 : verticalAlign === 'bottom' ? y - total : y
  const box: TextBox = { x, y: top, width: 0, height: total }
  const runs: TextRun[] = []
  lines.forEach((line, index) => {
    const measured = line.map(({ text, font, padding: [, right, , left] = NONE }) => textWidth(text, font) + left + right)
    const wide = measured.reduce((sum, value) => sum + value, 0)
    let left = align === 'center' ? x - wide / 2 : align === 'right' ? x - wide : x
    if (wide > box.width) [box.x, box.width] = [left, wide]
    line.forEach((part, at) => {
      const [above, , below, before] = part.padding ?? NONE
      if (part.text) runs.push({ text: part.text, x: left + before, y: top + (heights[index] + above - below) / 2, font: part.font, fill: part.fill })
      left += measured[at]
    })
    top += heights[index]
  })
  return runs.length > 0 ? { runs, box } : null
}

function parts(line: string, style: TextStyle, rich: NonNullable<TextStyle['rich']>, font: string, fill: string, defaults: TextDefaults): Part[] {
  const found: Part[] = []
  let from = 0
  for (const match of line.matchAll(/\{(\w+)\|([^}]*)\}/g)) {
    if (match.index > from) found.push({ text: line.slice(from, match.index), font, fill })
    const named = rich[match[1]] ?? {}
    found.push({ text: match[2], font: fontOf(named, style, defaults), fill: named.fill ?? named.color ?? fill, padding: named.padding })
    from = match.index + match[0].length
  }
  if (from < line.length || found.length === 0) found.push({ text: line.slice(from), font, fill })
  return found
}

/** A text as a mark. `extra` carries what places it: its level, datum, clip and turn. */
export function textMark(style: TextStyle, defaults: TextDefaults, extra: Omit<Mark, 'text' | 'style'> & { style?: MarkStyle } = {}): Mark | null {
  const laid = layoutText(style, defaults)
  if (!laid) return null
  const halo = style.textBorderColor && style.textBorderWidth ? { stroke: style.textBorderColor, lineWidth: style.textBorderWidth } : {}
  return { ...extra, text: laid.runs, style: { ...halo, opacity: style.opacity, ...extra.style } }
}
