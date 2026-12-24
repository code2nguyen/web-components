/**
 * The `@c2n/theme` design tokens.
 *
 * Tokens follow the component variable grammar with the pseudo-component prefix `c2-theme` and no part
 * segment: `--c2-theme--<name>`. The generated `base.css` maps every `@c2n/*` component variable onto one
 * of them, keeping the component's own default as the innermost fallback, e.g.
 * `--c2-list--border-top: var(--c2-theme--border, var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-outline, #e4e4e7))`.
 *
 * Keep this file to erasable TypeScript syntax: the theme generator imports it directly under Node.
 */

export const TOKEN_PREFIX = '--c2-theme--'

const STRONG_VARIANT = 'color-mix(in srgb, var(--c2-theme--color-on-surface-variant, #6b6b74) 65%, var(--c2-theme--color-on-surface, #18181b))'

export type TokenCategory = 'color' | 'font' | 'radius' | 'border' | 'focus' | 'disabled' | 'motion' | 'shadow' | 'chart'

export interface TokenDef {
  /** Full custom property name, e.g. `--c2-theme--color-primary`. */
  name: string
  category: TokenCategory
  /** Light value. `null` means "not set by default" (the component fallback applies). */
  light: string | null
  /** Dark value; omitted when the token is theme-invariant. */
  dark?: string
  description: string
}

function token(name: string, category: TokenCategory, light: string | null, description: string, dark?: string): TokenDef {
  return { name: `${TOKEN_PREFIX}${name}`, category, light, dark, description }
}

export const tokens: TokenDef[] = [
  // Colour roles
  token('color-primary', 'color', '#0265dc', 'Accent colour: filled buttons, selected states, focused borders, links.', '#5aa3ff'),
  token('color-primary-hover', 'color', '#0154b8', 'Accent colour on hover.', '#7bb6ff'),
  token('color-primary-active', 'color', '#01469a', 'Accent colour while pressed.', '#9cc9ff'),
  token('color-on-primary', 'color', '#ffffff', 'Text and icons drawn on the accent colour.', '#032a5c'),
  token('color-primary-container', 'color', '#edf1fe', 'Soft accent surface, e.g. a selected list item.', '#0f2d5c'),
  token('color-primary-glow', 'color', 'rgba(2, 101, 220, 0.2)', 'Accent tint for luminous borders and decorative glows.', 'rgba(90, 163, 255, 0.28)'),
  token('color-surface', 'color', '#ffffff', 'Default surface of inputs, lists, cards, dialogs.', '#18181b'),
  token('color-surface-container-low', 'color', '#fafafa', 'Slightly raised surface: side navigation, read-only fields, subtle hover.', '#1f1f23'),
  token('color-surface-container', 'color', '#f4f4f5', 'Hover surface for rows and icon buttons.', '#27272a'),
  token('color-on-surface', 'color', '#18181b', 'Primary text colour.', '#f4f4f5'),
  token('color-on-surface-variant', 'color', '#6b6b74', 'Secondary text, placeholders, icons, supporting text.', '#a1a1aa'),
  // Secondary text that sits on a container surface (a neutral badge, an unselected segment, an action button): a
  // stronger step than the variant (4.80:1 on `color-surface-container`), with margin for a theme's darker containers.
  // Derived from the two text roles (#4e4e55 by default) so a theme that sets them gets this one too; repeated as the
  // dark value so a nested `data-theme` resolves it locally.
  token(
    'color-on-surface-variant-strong',
    'color',
    STRONG_VARIANT,
    'Secondary text that must stay readable on container surfaces: neutral badges, unselected segments, text actions. Follows the two text roles.',
    STRONG_VARIANT,
  ),
  token('color-outline', 'color', '#d4d4d8', 'Resting border colour of inputs, cards and lists.', '#3f3f46'),
  token('color-outline-variant', 'color', '#e4e4e7', 'Hairline dividers and light borders.', '#27272a'),
  token('color-outline-strong', 'color', '#a1a1aa', 'Border colour on hover.', '#52525b'),
  token('color-error', 'color', '#dc2626', 'Error borders, error text, required indicators.', '#f87171'),
  // Status text and marks an app draws itself (a confirmation line, a "paid" state). The status tones of badge and
  // status-panel use the dark values only (`statusTint` in overrides.ts), so light component defaults are unchanged, and
  // `themeExampleCss` keeps gallery literals of these values as the card's accents (they are often fills, which the
  // light dark values would wash out). Light values match components.
  token('color-success', 'color', '#15803d', 'Success text and marks: a confirmation line, a paid or done state. AA on the surface in both themes.', '#4ade80'),
  token('color-warning', 'color', '#a16207', 'Warning text and marks: a due-soon date, a pending state. AA on the surface in both themes.', '#facc15'),
  token('color-scrim', 'color', 'rgba(9, 9, 11, 0.45)', 'Backdrop behind dialogs and drawers.', 'rgba(0, 0, 0, 0.6)'),
  token('color-inverse-surface', 'color', '#18181b', 'High-contrast surface, e.g. tooltips.', '#f4f4f5'),
  token('color-on-inverse-surface', 'color', '#fafafa', 'Text drawn on the inverse surface.', '#18181b'),
  // A dark block that stays dark in both themes (a terminal, a dark sidebar, an outgoing chat bubble): unlike the
  // inverse surface it does not flip, so it carries no dark value; a brand recolours it once for both themes.
  token('color-dark-surface', 'color', '#18181b', 'Surface of a block that is dark in both themes: terminals, dark sidebars, dark bubbles.'),
  token('color-dark-surface-container', 'color', '#27272a', 'Raised surface inside a dark block: a hovered or selected row, a header strip.'),
  token('color-on-dark-surface', 'color', '#fafafa', 'Text and icons on the dark surface.'),
  token('color-on-dark-surface-variant', 'color', '#a1a1aa', 'Secondary text on the dark surface: metadata, timestamps, muted labels.'),
  token('color-dark-outline', 'color', '#3f3f46', 'Borders and dividers inside a dark block.'),
  // Text on a saturated fill that is not the primary: a danger or success button, a coloured event, a brand badge.
  // `color-on-primary` cannot stand in, since it pairs with the primary and turns dark where the primary lightens.
  token(
    'color-on-fill',
    'color',
    '#ffffff',
    'Text and icons on a saturated colour fill other than the primary: status buttons, coloured events, brand badges.',
  ),
  // Typography
  token('font-family', 'font', null, 'Font family of every component. Unset by default so components inherit the page font.'),
  token('font-size-sm', 'font', '12px', 'Small text: supporting text, tooltips, descriptions, timestamps.'),
  token('font-size-md', 'font', '14px', 'Body text: buttons, inputs, list items, dialog content.'),
  token('font-weight-medium', 'font', '500', 'Medium weight: buttons, headers, tooltips.'),
  token('font-weight-semibold', 'font', '600', 'Semibold weight: dialog titles, list headings, avatars.'),
  // Shape
  token('radius-sm', 'radius', '4px', 'Small radius: checkboxes, link buttons, inline controls.'),
  token('radius-md', 'radius', '6px', 'Default radius: buttons, inputs, list items, tooltips.'),
  token('radius-lg', 'radius', '8px', 'Large radius: cards, panels, popovers.'),
  token('radius-xl', 'radius', '14px', 'Extra large radius: dialogs.'),
  token('radius-full', 'radius', '999px', 'Pill / circle radius: avatars, icon buttons.'),
  // Borders
  token('border-width', 'border', '1px', 'Width of every themed border.'),
  token('border', 'border', null, 'Complete resting border shorthand. Unset by default: it falls back to `border-width solid color-outline`.'),
  // Interaction
  token('focus-ring', 'focus', '2px solid rgba(2, 101, 220, 0.4)', 'Focus-visible outline of every component.', '2px solid rgba(90, 163, 255, 0.5)'),
  token('disabled-opacity', 'disabled', '0.38', 'Opacity of disabled components.'),
  token('motion-scale', 'motion', '1', 'Multiplier applied to every transition and animation duration (0 disables motion).'),
  // Elevation
  token(
    'shadow-sm',
    'shadow',
    '0 1px 3px rgba(0, 0, 0, 0.18)',
    "Shadow of small raised controls, such as an avatar's remove button.",
    '0 1px 3px rgba(0, 0, 0, 0.5)',
  ),
  token('shadow-md', 'shadow', '0 8px 24px rgba(24, 24, 27, 0.08)', 'Shadow of popovers, menus and tooltips.', '0 8px 24px rgba(0, 0, 0, 0.45)'),
  token('shadow-lg', 'shadow', '0 24px 60px rgba(0, 0, 0, 0.25)', 'Shadow of dialogs and drawers.', '0 24px 60px rgba(0, 0, 0, 0.6)'),
  // Data visualisation. The categorical palette is a set: recolour it as a whole, never one slot at a time.
  // Slots 1-4 are the Okabe-Ito core and stay distinguishable under protanopia, deuteranopia and tritanopia;
  // 5-7 add hue and lightness separation, and slot 8 is neutral grey, which no colour deficiency collapses
  // into a chromatic slot. Past four series, label the marks directly rather than relying on hue alone.
  token('chart-series-1', 'chart', '#0265dc', 'First categorical series. Matches the accent, so a single-series chart reads as brand.', '#5aa3ff'),
  token('chart-series-2', 'chart', '#ea580c', 'Second categorical series: orange, the Okabe-Ito counterpart to the blue.', '#fb923c'),
  token('chart-series-3', 'chart', '#0f766e', 'Third categorical series: teal.', '#2dd4bf'),
  token('chart-series-4', 'chart', '#db2777', 'Fourth categorical series: pink.', '#f472b6'),
  token('chart-series-5', 'chart', '#a16207', 'Fifth categorical series: gold, dark enough not to collapse into the orange.', '#fbbf24'),
  token('chart-series-6', 'chart', '#7c3aed', 'Sixth categorical series: violet.', '#a78bfa'),
  token('chart-series-7', 'chart', '#0891b2', 'Seventh categorical series: cyan.', '#22d3ee'),
  token('chart-series-8', 'chart', '#52525b', 'Eighth categorical series: neutral grey, for an "other" or residual bucket.', '#a1a1aa'),
  token(
    'chart-positive',
    'chart',
    '#16a34a',
    'Rising values: an up candle, a positive sparkline. Separate from the accent so direction and brand move independently.',
    '#4ade80',
  ),
  token(
    'chart-negative',
    'chart',
    '#dc2626',
    'Falling values: a down candle, a negative sparkline. Separate from `color-error` so a brand can recolour direction without recolouring failure.',
    '#f87171',
  ),
]

export const tokenNames = tokens.map((t) => t.name)

/** Look up a token by its full name. */
export function getToken(name: string): TokenDef | undefined {
  return tokens.find((t) => t.name === name)
}
