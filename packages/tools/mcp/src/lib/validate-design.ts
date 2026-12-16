/**
 * The design rules of `validate_markup`: markup and CSS that work and still let the screen down. All are warnings.
 *
 * `token-drift`: a literal in the application's CSS where the theme has a token for that job, so the screen stops
 * following the theme (wrong in dark mode, or after a rebrand). A finding needs an exact match, and names the token:
 *
 * - a colour equal to a colour role's light value, on a property that role is for (`roleFor`);
 * - a shadow equal to one of the theme's shadows.
 *
 * It leaves alone what the gallery rewrite leaves alone (`theme-match.ts`): a block that paints a strong coloured
 * background or was designed dark, and the status colours. And, from running it over the example apps and the docs:
 *
 * - a custom property of the application's own (`--brand: #0265dc`) and a `--c2-theme--*` declaration: defining its
 *   tokens, or mapping them onto the theme, is the point of such a line;
 * - a gradient, whose stops were chosen against each other;
 * - text and background that do not both follow: a block that sets one of them to a colour with no role (text on a
 *   white veil, a dark label on a gradient) chose the pair together, and flipping one half would make it unreadable;
 * - a data colour (a chart variable, a series, a segment): the chart palette's job, not a role's;
 * - a radius: the theme's radii are 4, 6 and 8px, which is also what anyone writes without thinking of the theme.
 */
import type { Registry } from '../registry-types.ts'
import { COLOR, keepsLiteral, normalizeColor, propertyOf, themeRoles } from './theme-match.ts'

export type DesignRule = 'token-drift'

interface ThemeIndex {
  roles: Map<string, string[]>
  shadows: Map<string, string>
}

const indexes = new WeakMap<Registry, ThemeIndex>()
const normalizeValue = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')

function themeIndex(registry: Registry): ThemeIndex {
  let index = indexes.get(registry)
  if (!index) {
    const shadows = new Map<string, string>()
    for (const token of registry.theme.tokens) if (token.category === 'shadow' && token.light) shadows.set(normalizeValue(token.light), token.name)
    index = { roles: themeRoles(registry.theme.tokens), shadows }
    indexes.set(registry, index)
  }
  return index
}

/** Any declaration, custom properties whole (`--cw-surface`, `--c2-button__container--color`). */
const DECLARATION = /(--[a-z0-9_-]+|(?<![a-z0-9_-])[a-z][a-z-]*)(\s*:\s*)([^;]+)/gi

/** A component variable that colours data rather than chrome. */
const DATA_COLOR = /^--c2-chart__|series|segment|slice|positive|negative/

const ACCENT = /--color-(primary|error)(-|$)/

/**
 * The role a literal stands for on this property, stricter than the gallery rewrite's choice: a wrong name is worse
 * than no finding, since the correction is what the agent applies. Text takes an `on-*` role, a border an outline
 * role, a background a surface; each may also be the accent (`primary`, `error` and their shades). Grey text equal to
 * an outline role, or a white border, has no role and is left alone.
 */
function roleFor(property: string, candidates: string[]): string | undefined {
  const accent = candidates.find((token) => ACCENT.test(token) && !token.includes('--color-on-'))
  if (/border|outline/.test(property)) return candidates.find((token) => token.includes('--color-outline')) ?? accent
  if (/background|shadow/.test(property)) return candidates.find((token) => /--color-(surface|inverse-surface|scrim)/.test(token)) ?? accent
  if (/(^|-)color$|^fill$|^stroke$|caret/.test(property)) return candidates.find((token) => token.includes('--color-on-')) ?? accent
  return undefined
}

const isText = (property: string) => /(^|-)color$|^fill$|^stroke$|caret/.test(property) && !/border|outline|background/.test(property)
const isBackground = (property: string) => /background/.test(property)
const followsTheme = (value: string) => value.includes('var(') || value.includes('color-mix(') || value.includes('light-dark(')

const why = "so it follows dark mode and the application's theme"

/** Reports token drift in a block of CSS. `offset` is where `css` starts in the file. */
export function checkTokenDrift(registry: Registry, css: string, offset: number, emit: (index: number, rule: DesignRule, message: string) => void) {
  const { roles, shadows } = themeIndex(registry)
  if (!roles.size && !shadows.size) return
  // Innermost blocks, as the gallery rewrite walks them: an `@media` wrapper is walked into.
  for (const block of css.matchAll(/\{([^{}]*)\}/g)) {
    const body = block[1]
    if (keepsLiteral(body)) continue
    const bodyAt = offset + block.index + 1
    // Text and background are a pair: when one of them is a colour the theme has no role for, neither is reported.
    const unpaired = [...body.matchAll(DECLARATION)].some(([, name, , value]) => {
      const property = propertyOf(name.toLowerCase())
      if (!(isText(property) || isBackground(property)) || followsTheme(value)) return false
      if (/gradient\(/.test(value)) return true
      return [...value.matchAll(COLOR)].some((literal) => !roleFor(property, roles.get(normalizeColor(literal[0])) ?? []))
    })
    for (const declaration of body.matchAll(DECLARATION)) {
      const [, name, colon, value] = declaration
      const lower = name.toLowerCase()
      if (lower.startsWith('--') && (!lower.startsWith('--c2-') || lower.startsWith('--c2-theme--'))) continue
      if (/gradient\(/.test(value) || DATA_COLOR.test(lower)) continue
      // Already reads the theme, or mixes its own: not a literal.
      if (followsTheme(value)) continue
      const valueAt = bodyAt + declaration.index + name.length + colon.length
      const property = propertyOf(lower)
      if (/shadow/.test(property)) {
        const token = shadows.get(normalizeValue(value.replace(/\s*!important\s*$/, '')))
        if (token) emit(valueAt, 'token-drift', `\`${value.trim()}\` is the theme's \`${token}\`: write \`var(${token})\` ${why}.`)
        continue
      }
      if (unpaired && (isText(property) || isBackground(property))) continue
      for (const literal of value.matchAll(COLOR)) {
        const token = roleFor(property, roles.get(normalizeColor(literal[0])) ?? [])
        if (!token) continue
        emit(valueAt + literal.index, 'token-drift', `\`${literal[0]}\` is the theme's \`${token}\`: write \`var(${token})\` ${why}.`)
      }
    }
  }
}
