/**
 * Matching a CSS literal to the theme: which colour role a literal is, by its value and the property it is assigned
 * to, and which rule blocks to leave as written. Shared by the registry build, which rewrites gallery CSS to theme
 * variables (`scripts/gallery.ts`), and by the validator's `token-drift` rule, which reports where an application's
 * CSS could do the same (`validate-design.ts`).
 */
import { parseCssVarName } from './css-var-name.ts'

export interface ThemeColor {
  name: string
  light: string | null
  dark?: string
}

/** Which tokens suit the property a value is assigned to: text takes the `on-*` roles, surfaces never do. */
export function pickToken(property: string, candidates: string[]): string | undefined {
  const on = (token: string) => token.includes('--color-on-')
  if (/(^|-)(background|fill)(-color)?$|^background|shadow/.test(property)) return candidates.find((token) => !on(token))
  if (/(^|-)color$|^fill$|^stroke$|caret/.test(property) && !/border|outline/.test(property)) {
    return candidates.find(on) ?? candidates.find((token) => !/surface|container|scrim/.test(token))
  }
  if (/border|outline/.test(property)) return candidates.find((token) => token.includes('outline')) ?? candidates.find((token) => !on(token))
  return candidates[0]
}

export const normalizeColor = (value: string) => value.toLowerCase().replace(/\s+/g, '')

/** `#3f3f46` → `[63, 63, 70, 1]`; `rgba(24, 24, 27, 0.55)` → `[24, 24, 27, 0.55]`. */
export function parseColor(color: string): [number, number, number, number] | undefined {
  const hex = /^#([0-9a-f]{3,8})$/i.exec(color)
  if (hex) {
    let digits = hex[1]
    if (digits.length <= 4) digits = [...digits].map((digit) => digit + digit).join('')
    const channel = (at: number) => parseInt(digits.slice(at, at + 2), 16)
    return [channel(0), channel(2), channel(4), digits.length === 8 ? channel(6) / 255 : 1]
  }
  const rgb = /^rgba?\(([^)]*)\)$/i.exec(color)
  if (!rgb) return undefined
  const [r, g, b, a = 1] = rgb[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number)
  return [r, g, b, a]
}

/** Greys (and near-greys such as zinc) are ink and paper; anything with a hue is an accent. */
export const isNeutral = ([r, g, b]: [number, number, number, number]) => Math.max(r, g, b) - Math.min(r, g, b) <= 16

export const COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi

/** The literal colours of a value; one that already reads a variable or a `color-mix()` has been themed. */
export const literalColors = (value: string) =>
  value.includes('var(') || value.includes('color-mix(') || value.includes('light-dark(') ? [] : [...value.matchAll(COLOR)].map((match) => match[0])

export const lightness = ([r, g, b]: [number, number, number, number]) => (Math.max(r, g, b) + Math.min(r, g, b)) / 2 / 255

/** HSL saturation: a pale blue (`#eff6ff`) is fully saturated even though its channels are only 16 apart. */
function saturation([r, g, b]: [number, number, number, number]): number {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const l = (max + min) / 2
  return max === min ? 0 : (max - min) / (l > 0.5 ? 2 - max - min : max + min)
}

/** A pale wash of a hue (`#f3e8ff`, `#eff6ff`): the selected row, the soft badge, the info panel. */
export const isTint = (color: [number, number, number, number]) =>
  color[3] === 1 && lightness(color) >= 0.85 && Math.max(color[0], color[1], color[2]) - Math.min(color[0], color[1], color[2]) >= 4 && saturation(color) >= 0.5

/**
 * A part that is painted rather than read (`--c2-tabs__indicator--color` is the selected pill's fill): its `color` is a
 * surface, so lightening it for dark mode would put light icons on a light fill.
 */
const FILL_PART = /__(?:indicator|track|thumb|bar|fill|progress|marker|dot|ring|beam|swatch|line)(?:__|--)/
export const isTextDeclaration = (name: string, property: string) => isTextProperty(property) && !FILL_PART.test(name)
const isTextProperty = (property: string) =>
  /(^|-)color$|^fill$|^stroke$|caret|^token-|^foreground$/.test(property) && !/border|outline|background/.test(property)

/** A declaration of a `--c2-*` variable or of a plain property: `color: #3f3f46` goes dark in dark mode just the same. */
export const DECLARATION = /(--c2-[a-z0-9_-]+|\b[a-z][a-z-]*)(\s*:\s*)([^;]+)/g
/** The CSS property a declaration sets: its own name, or the one a component variable ends with. */
export const propertyOf = (name: string) => (name.startsWith('--') ? (parseCssVarName(name)?.property ?? '') : name)

/** The colour roles a literal may stand for: light value → role names. */
export function themeRoles(tokens: ThemeColor[]): Map<string, string[]> {
  const byValue = new Map<string, string[]>()
  for (const token of tokens) {
    if (!token.light || !token.name.startsWith('--c2-theme--color-')) continue
    // A theme-invariant colour (the dark-block roles) shares its value with a flipping role; matching a bare literal
    // to it would freeze a colour that has to follow the theme, so only roles with a dark value are candidates.
    if (!token.dark) continue
    // The status roles are for text an app draws; gallery literals of the same value are often fills and borders (a
    // checked switch track), which their light dark values would wash out, so those stay the card's own accents.
    if (token.name === '--c2-theme--color-success' || token.name === '--c2-theme--color-warning') continue
    const key = normalizeColor(token.light)
    byValue.set(key, [...(byValue.get(key) ?? []), token.name])
  }
  return byValue
}

/**
 * A rule block whose colours stay as written: it paints a strong coloured background, so its text was chosen against
 * that colour and must not flip on its own, or it was designed dark (a terminal, a night card), with a dark
 * background or light text chosen against each other.
 */
export function keepsLiteral(body: string): boolean {
  const accentSurface = [...body.matchAll(DECLARATION)].some(([, name, , value]) => {
    if (!/background/.test(propertyOf(name))) return false
    return literalColors(value).some((literal) => {
      const color = parseColor(literal)
      return !!color && color[3] >= 0.5 && !isNeutral(color) && !isTint(color)
    })
  })
  const darkSurface = [...body.matchAll(DECLARATION)].some(([, name, , value]) => {
    const property = propertyOf(name)
    return literalColors(value).some((literal) => {
      const color = parseColor(literal)
      if (!color || color[3] < 0.5) return false
      if (/background/.test(property)) return lightness(color) < 0.35
      return isTextDeclaration(name, property) && lightness(color) >= 0.85
    })
  })
  return accentSurface || darkSurface
}
