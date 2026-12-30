import { html, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit'
import { state } from 'lit/decorators.js'
import { classMap } from 'lit/directives/class-map.js'
import { styleMap } from 'lit/directives/style-map.js'
import { customElement } from '@c2n/core/element-helper.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { taskIconCatalog, type TaskIconName } from '@c2n/task-icons/task-icon-names.js'
import { suggestTaskIcon } from '@c2n/task-icons/suggest-task-icon.js'
import {
  TodoList,
  todoColorIndex,
  todoHighlights,
  todoListIcons,
  todoPens,
  type TodoListEventMap,
  type TodoListIcon,
  type TodoPen,
  type TodoProgress,
} from './todo-list.js'
import { CROSS, TICK, isRecord, isTodoColor, renderTaskIcon } from './shared.js'
import { customTodoListMessages } from './custom-todo-list-messages.js'
import styles from './custom-todo-list.scss?inline'

/**
 * The default backgrounds of the customize panel, in order: `default` (position 0) follows the component's CSS
 * variables and the theme, then background 1 is paper, 2 mint and so on. The look stores a background by position;
 * these names are only read from older looks.
 */
export const todoBackgrounds = ['default', 'paper', 'mint', 'sky', 'blush', 'sand', 'night'] as const
export type TodoBackground = (typeof todoBackgrounds)[number]

export type TodoDensity = 'cozy' | 'compact'
export type TodoDoneMark = 'tick' | 'cross'

/** The default palettes, in order (palette 1 is classic): each sets the accent, the pens and the highlighters, in a light and a dark variant. */
export const todoPalettes = ['classic', 'soft', 'earth', 'ocean'] as const
export type TodoPalette = (typeof todoPalettes)[number]

/**
 * A background of the customize panel. `value` is the list's surface and `color` its text; the softer surfaces and
 * lines are mixed from the two unless given. `dark` picks the palettes' dark variant, and is worked out from a hex or
 * `rgb()` `value` when missing.
 */
export interface TodoBackgroundOption {
  name?: string
  value: string
  color?: string
  /** Secondary text: the progress summary, notes, a checked task. */
  muted?: string
  /** Borders, dividers and the progress track. */
  line?: string
  /** Chips, a hovered row and the panels. */
  soft?: string
  dark?: boolean
}

/** What a palette paints, in one variant. `pens` and `highlights` are values by position, like the lists they recolour. */
export interface TodoPaletteColors {
  /** The ticks, the progress and the Add button. */
  accent: string
  pens?: string[]
  highlights?: string[]
  /** How much of a highlighter is mixed into the background, in percent. */
  strength?: number
}

/** A palette of the customize panel: its light colours, and optionally the ones it takes on a dark background. */
export interface TodoPaletteOption extends TodoPaletteColors {
  name?: string
  dark?: Partial<TodoPaletteColors>
}

/** What the customize panel changes. Every key is optional: a missing key keeps the authored look. */
export interface TodoListLook {
  /** Position in `backgrounds`; `0` is the default background. A default background's name is read as its position. */
  background?: number | TodoBackground
  /** Position in `palettes`. A default palette's name is read as its position. */
  palette?: number | TodoPalette
  pen?: TodoPen
  doneMark?: TodoDoneMark
  progress?: TodoProgress
  density?: TodoDensity
  /** The list's icon, one of `todoListIcons` or `none` for an empty one; wins over the `icon` attribute. */
  icon?: TodoListIcon | 'none'
}

export interface TodoLookChangeEventDetail {
  look: TodoListLook
}

/** Where the `actions` slot sits in the header: before the built-in customize button, or after it. */
export type TodoActionsPlacement = 'start' | 'end'

/** Events fired by {@link CustomTodoList}, keyed for `addEventListener`: those of `c2-todo-list`, and `look-change`. */
export interface CustomTodoListEventMap extends TodoListEventMap {
  'look-change': CustomEvent<TodoLookChangeEventDetail>
}

export interface CustomTodoList {
  addEventListener: TypedAddEventListener<CustomTodoList, CustomTodoListEventMap>
  removeEventListener: TypedRemoveEventListener<CustomTodoList, CustomTodoListEventMap>
}

const LIST_ICON_COLUMNS = 4
const v = (name: string) => `--c2-todo-list__${name}`
// The mark of a dropped task when the cross stands for done.
const DASH = 'M5 12.5c4.6-.6 9.3-.6 14 .2'

const listIconOf = (name: unknown) => todoListIcons.find((entry) => entry.name === name)

/** Whether the application gave a list of its own, rather than leaving the defaults. */
const hasColors = (value: unknown) => Array.isArray(value) && value.some(isTodoColor)

/**
 * The backgrounds used while `backgrounds` is unset (position 0, the default background, is not in the list). Each sets
 * its surfaces and its text colour; the pens and highlighters on it come from a palette. The values are set inline on
 * an element inside the shadow root, so a viewer's choice wins over the variables an application sets on the host;
 * `Reset` removes them and hands the look back.
 */
export const defaultTodoBackgrounds: readonly TodoBackgroundOption[] = [
  { name: 'Paper', value: '#fbf8f1', color: '#2a2622', muted: '#6f665b', line: '#e6dfd2', soft: '#f3eee3' },
  { name: 'Mint', value: '#f1faf5', color: '#10281f', muted: '#43645a', line: '#cfe6da', soft: '#e2f3ea' },
  { name: 'Sky', value: '#f2f7fe', color: '#0f1f35', muted: '#475b76', line: '#d3e1f4', soft: '#e4eefb' },
  { name: 'Blush', value: '#fdf3f5', color: '#2d1520', muted: '#744857', line: '#f1d6de', soft: '#f9e5ea' },
  { name: 'Sand', value: '#f8f1e4', color: '#2b2014', muted: '#6d5a41', line: '#e8dcc6', soft: '#f0e6d3' },
  { name: 'Night', value: '#1a1a1f', color: '#f1f0ee', muted: '#a3a0a8', line: '#2e2e35', soft: '#26262c', dark: true },
]

interface Preset {
  surface: string
  ink: string
  muted: string
  line: string
  soft: string
  dark: boolean
}

/** A background as the list paints it: the missing surfaces mixed from its surface and text. */
function presetOf(option: TodoBackgroundOption): Preset {
  const dark = option.dark ?? isDark(option.value)
  const ink = option.color ?? (dark ? '#f4f4f5' : '#18181b')
  const mix = (percent: number) => `color-mix(in srgb, ${ink} ${percent}%, ${option.value})`
  return { surface: option.value, ink, muted: option.muted ?? mix(62), line: option.line ?? mix(14), soft: option.soft ?? mix(6), dark }
}

function presetVars(preset: Preset): Record<string, string> {
  const vars: Record<string, string> = {
    [v('container--background-color')]: preset.surface,
    [v('container--color')]: preset.ink,
    [v('container--border')]: `1px solid ${preset.line}`,
    [v('meta--color')]: preset.muted,
    [v('label__done--color')]: preset.muted,
    [v('track--color')]: preset.line,
    [v('chip--background-color')]: preset.soft,
    [v('row__divider--color')]: preset.line,
    [v('row__hover--background-color')]: preset.soft,
    [v('panel--background-color')]: preset.soft,
    [v('mark--color')]: preset.muted,
    [v('add--border-color')]: preset.line,
    [v('on-accent--color')]: preset.dark ? '#0b1220' : '#ffffff',
  }
  if (preset.dark) vars[v('container--box-shadow')] = '0 24px 60px rgba(0, 0, 0, 0.45)'
  return vars
}

/**
 * The palettes used while `palettes` is unset. Every one is checked by script: each pen, and each background's text
 * colour, reads at 4.5:1 or better on every default background, plain and under each of the palette's highlighters,
 * in the matching light or dark variant. Each accent reads at 4.5:1 or better on every light background (its dark
 * variant on night), and so does the Add button's text on it: white on the light accent, near-black on the dark one.
 */
export const defaultTodoPalettes: readonly TodoPaletteOption[] = [
  // Bright and clear: the default pens and highlighters, a blue accent.
  {
    name: 'Classic',
    accent: '#0255bb',
    pens: ['#0255bb', '#ad1f1f', '#0c645e', '#6d34d2', '#585860'],
    highlights: ['#facc15', '#22c55e', '#3b82f6', '#ec4899', '#f97316', '#8b5cf6'],
    strength: 22,
    dark: { accent: '#67abff', pens: ['#67abff', '#f88686', '#2dd4bf', '#b198fa', '#a5a5ad'], strength: 18 },
  },
  // Light and airy: pale highlighters laid on thick, soft pens, a lavender accent.
  {
    name: 'Soft',
    accent: '#6a4bb0',
    pens: ['#3552a0', '#a8334a', '#2c6656', '#62469a', '#4f5460'],
    highlights: ['#fde9a8', '#bdecd6', '#cfe2fb', '#f9d3e4', '#fddcc0', '#e2dcfb'],
    strength: 55,
    dark: { accent: '#cdbbf4', pens: ['#a3bdf7', '#f5a8b3', '#95dcc4', '#cdbbf4', '#cfd3da'], strength: 16 },
  },
  // Warm and muted: mustard, sage and clay highlighters, a sienna accent.
  {
    name: 'Earth',
    accent: '#9a4a26',
    pens: ['#34507a', '#923926', '#465f33', '#664673', '#554b44'],
    highlights: ['#d4a017', '#8fae7e', '#7d98b3', '#c98a8a', '#d2764a', '#9c7aa6'],
    strength: 30,
    dark: { accent: '#eba993', pens: ['#aec0da', '#eba993', '#bdd3a2', '#d1b7dc', '#dad1c8'], strength: 18 },
  },
  // Cool: sand, seafoam, coral and periwinkle highlighters, a teal accent.
  {
    name: 'Ocean',
    accent: '#0b6b64',
    pens: ['#0b4a82', '#a83341', '#0c615d', '#5344a6', '#434f60'],
    highlights: ['#e8d9a8', '#86d6c5', '#86c8f2', '#f3a493', '#f6b98f', '#aab6f2'],
    strength: 36,
    dark: { accent: '#5eead4', pens: ['#93c8ff', '#ffa8b2', '#84e3d9', '#bdb5ff', '#cfd8e3'], strength: 18 },
  },
]

/**
 * A palette's variables. Over the default pen and highlighter lists it sets the documented `--c2-todo-list__pen-*` /
 * `--c2-todo-list__highlight-*` variables (so the urgent and won't-do red follow it too); over a list the application
 * gave, it sets that list's positions directly.
 */
function paletteVars(palette: TodoPaletteOption, dark: boolean, customPens: boolean, customHighlights: boolean): Record<string, string> {
  const colors: TodoPaletteColors = dark ? { ...palette, ...palette.dark } : palette
  const strength = colors.strength ?? (dark ? 18 : 22)
  const vars: Record<string, string> = {
    [v('accent--color')]: colors.accent,
    [v('on-accent--color')]: dark ? '#0b1220' : '#ffffff',
    '--_highlight-strength': `${strength}%`,
  }
  colors.pens?.forEach((value, position) => {
    if (customPens) vars[`--_pen-${position + 1}`] = value
    else if (position < todoPens.length) vars[v(`pen-${todoPens[position]}--color`)] = value
  })
  if (!customPens && colors.pens?.[1]) vars[v('dropped--color')] = colors.pens[1]
  colors.highlights?.forEach((value, position) => {
    if (customHighlights) vars[`--_highlight-${position + 1}`] = value
    else if (position < todoHighlights.length) vars[v(`highlight-${todoHighlights[position]}--color`)] = value
  })
  return vars
}

const isBackgroundOption = (entry: unknown): entry is TodoBackgroundOption => isRecord(entry) && typeof entry.value === 'string'
const isPaletteOption = (entry: unknown): entry is TodoPaletteOption => isRecord(entry) && typeof entry.accent === 'string'

/** The look with its background and palette as positions, so the list, its storage and `look-change` carry numbers. */
function normalizeLook(look: TodoListLook): TodoListLook {
  if (typeof look.background !== 'string' && typeof look.palette !== 'string') return look
  const { background, palette, ...rest } = look
  const backgroundIndex = background === 'default' || background === 0 ? 0 : todoColorIndex(background, todoBackgrounds.slice(1))
  const paletteIndex = todoColorIndex(palette, todoPalettes)
  return { ...rest, ...(backgroundIndex !== undefined ? { background: backgroundIndex } : {}), ...(paletteIndex ? { palette: paletteIndex } : {}) }
}

const COMPACT_VARS: Record<string, string> = {
  [v('row--padding')]: '5px 8px',
  [v('mark--size')]: '24px',
  [v('icon--size')]: '18px',
  [v('container--gap')]: '12px',
}

// The pens' defaults, as in the stylesheet's `$theme` map, for the one place a pen is referenced from script.
const PEN_DEFAULTS: Record<TodoPen, string> = { blue: '#0265dc', red: '#dc2626', green: '#0f766e', violet: '#7c3aed', graphite: '#71717a' }

const PROGRESS_OPTIONS: [TodoProgress, 'progressRing' | 'progressBar' | 'progressHero' | 'progressNone'][] = [
  ['ring', 'progressRing'],
  ['bar', 'progressBar'],
  ['hero', 'progressHero'],
  ['none', 'progressNone'],
]

/** Keep only the keys of a stored look that are still valid, so a stale or edited entry cannot break the list. */
function sanitizeLook(value: unknown): TodoListLook {
  if (!isRecord(value)) return {}
  const look: TodoListLook = {}
  const background = value.background === 'default' || value.background === 0 ? 0 : todoColorIndex(value.background, todoBackgrounds.slice(1))
  if (background !== undefined) look.background = background
  const palette = todoColorIndex(value.palette, todoPalettes)
  if (palette) look.palette = palette
  if ((todoPens as readonly unknown[]).includes(value.pen)) look.pen = value.pen as TodoPen
  if (value.doneMark === 'tick' || value.doneMark === 'cross') look.doneMark = value.doneMark
  if (PROGRESS_OPTIONS.some(([option]) => option === value.progress)) look.progress = value.progress as TodoProgress
  if (value.density === 'cozy' || value.density === 'compact') look.density = value.density
  if (value.icon === 'none' || listIconOf(value.icon)) look.icon = value.icon as TodoListIcon | 'none'
  return look
}

/** Whether a `#rgb`, `#rrggbb` or `rgb()` colour is dark enough to call for light pens. */
function isDark(color: string): boolean {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1]
  const full = hex?.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex
  const channels = full
    ? [0, 2, 4].map((index) => Number.parseInt(full.slice(index, index + 2), 16))
    : color
        .match(/[\d.]+/g)
        ?.slice(0, 3)
        .map(Number)
  if (!channels || channels.length < 3) return false
  const [r, g, b] = channels.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.2
}

/**
 * A `c2-todo-list` the viewer restyles. A palette button in the header opens a panel over the tasks, kept in the window,
 * that styles the whole list: the list's icon, the background (whose text colour and pens follow from it), the palette
 * (its accent, pens and highlighters), the done mark, the density and the progress style. Changes apply at once and win
 * over the CSS variables of the page until **Reset**. Everything else is `c2-todo-list`: the same `tasks`, menus,
 * swipes, events and variables.
 *
 * `look` holds the choices and `look-change` reports them; with `storage-key` they are remembered in `localStorage`,
 * next to the selected filter tab. `look.pen`, which the panel does not offer, sets the accent from script.
 *
 * ```html
 * <c2-custom-todo-list heading="Groceries" storage-key="groceries" tasks='[{"label":"Oat milk"}]'></c2-custom-todo-list>
 * ```
 *
 * @tag c2-custom-todo-list
 *
 * @slot actions - Extra controls at the end of the header. `actions-placement` puts them before (default) or after the customize button.
 *
 * @event {CustomEvent<TodoLookChangeEventDetail>} look-change - The viewer changed the look in the customize panel, or reset it.
 *
 * @cssproperty {color} [--c2-todo-list__panel--background-color=#fafafa] - Background of the customize panel.
 */
@customElement('c2-custom-todo-list')
export class CustomTodoList extends TodoList {
  static override styles = [TodoList.styles, unsafeCSS(styles)]

  /** Where the `actions` slot sits: before the customize button (`start`) or after it (`end`). */
  @property({ attribute: 'actions-placement' }) actionsPlacement: TodoActionsPlacement = 'start'

  /**
   * The backgrounds the customize panel offers, after its default one (position 0, which follows the theme), as
   * `{ value, color, name }` entries: `value` the surface, `color` the text. The look stores the viewer's choice by
   * position, so a dark theme can hand over a list of the same length and order. Unset, the six default backgrounds,
   * which were checked for contrast; a list you give is used as given, and its contrast is yours to choose.
   */
  @property({ converter: jsonPropertyConverter }) backgrounds?: TodoBackgroundOption[]

  /**
   * The palettes the customize panel offers, as `{ name, accent, pens, highlights, strength, dark }` entries: the
   * accent, and pen and highlighter values by position, with optional `dark` overrides used on a dark background.
   * Stored by position like `backgrounds`. Unset, the four default palettes, which were checked for contrast against
   * the default backgrounds; a list you give is used as given.
   */
  @property({ converter: jsonPropertyConverter }) palettes?: TodoPaletteOption[]

  /** The viewer's customization. Set it to apply a look from script; the panel and `storage-key` keep it up to date. */
  @property({ attribute: false }) look: TodoListLook = {}

  @state() private panelOpen = false
  /** Whether the customize panel shows the picker for the list's icon. */
  @state() private panelIconOpen = false
  /** Whether the customize panel lists every palette, rather than only the current one. */
  @state() private panelPaletteOpen = false
  /** Whether the default background turned out dark (a dark theme), which picks a palette's dark variant. */
  @state() private darkSurface = false

  private followingViewport = false
  private viewportFrame = 0

  private readonly panelMsg = new LocalizeController(this, customTodoListMessages)

  override connectedCallback(): void {
    super.connectedCallback()
    document.addEventListener('pointerdown', this.handlePressOutsidePanel, true)
  }

  override disconnectedCallback(): void {
    document.removeEventListener('pointerdown', this.handlePressOutsidePanel, true)
    // The browser hides a popover that leaves the page.
    this.closePanel(false)
    this.followViewport(false)
    super.disconnectedCallback()
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed)
    if (changed.has('look') && this.look && (typeof this.look.background === 'string' || typeof this.look.palette === 'string')) {
      this.look = normalizeLook(this.look)
    }
  }

  protected override updated(): void {
    if (this.paletteOf(this.look.palette) && !this.backgroundOf(this.look.background)) {
      // The resolved variable, not the painted colour, which is mid-transition right after a change.
      const surface = getComputedStyle(this).getPropertyValue(v('container--background-color')).trim()
      const dark = isDark(surface || '#ffffff')
      if (dark !== this.darkSurface) this.darkSurface = dark
    }
    this.showPanel()
    super.updated()
  }

  /** Forget the viewer's customization and return to the authored look. */
  resetLook(): void {
    this.look = {}
    this.persist()
    this.dispatchEvent(new CustomEvent<TodoLookChangeEventDetail>('look-change', { detail: { look: {} } }))
  }

  private setLook(patch: TodoListLook): void {
    this.look = sanitizeLook({ ...this.look, ...patch })
    this.persist()
    this.dispatchEvent(new CustomEvent<TodoLookChangeEventDetail>('look-change', { detail: { look: this.look } }))
  }

  /** @internal */
  protected override restoreState(stored: Record<string, unknown>): void {
    this.look = sanitizeLook(stored.look)
    super.restoreState(stored)
  }

  /** @internal */
  protected override storedState(): Record<string, unknown> {
    const look = sanitizeLook(this.look)
    return { ...(Object.keys(look).length > 0 ? { look } : {}), ...super.storedState() }
  }

  // The look, as the list paints it ----------------------------------------------------------------------------------

  /** @internal */
  protected override get iconName(): string {
    return this.look.icon ?? super.iconName
  }

  /** @internal */
  protected override get progressStyle(): TodoProgress {
    return this.look.progress ?? super.progressStyle
  }

  /** @internal */
  protected override get marks(): { done: string; dropped: string } {
    return this.look.doneMark === 'cross' ? { done: CROSS, dropped: DASH } : super.marks
  }

  /** @internal */
  protected override colorVars(): Record<string, string> {
    const { background, density, pen } = this.look
    const preset = this.backgroundOf(background)
    // A background preset or a chosen palette brings the palette's checked pens and highlighters; with neither, the
    // list keeps the application's variables and the theme.
    const palette = this.activePalette()
    const dark = preset ? preset.dark : this.darkSurface
    return {
      // The lists first: a palette the viewer chose recolours their positions.
      ...super.colorVars(),
      ...(preset ? presetVars(preset) : {}),
      ...(palette ? paletteVars(palette, dark, hasColors(this.pens), hasColors(this.highlights)) : {}),
      ...(density === 'compact' ? COMPACT_VARS : {}),
      ...(pen ? { [v('accent--color')]: `var(${v(`pen-${pen}--color`)}, ${PEN_DEFAULTS[pen]})` } : {}),
    }
  }

  // The panel --------------------------------------------------------------------------------------------------------

  private readonly handlePressOutsidePanel = (event: PointerEvent): void => {
    if (!this.panelOpen) return
    const path = event.composedPath()
    const within = (...classes: string[]) => path.some((node) => node instanceof HTMLElement && classes.some((name) => node.classList.contains(name)))
    if (this.panelIconOpen && !within('icon-dropdown')) this.panelIconOpen = false
    if (this.panelPaletteOpen && !within('palette-dropdown')) this.panelPaletteOpen = false
    // A press anywhere else closes the panel, leaving the focus where the press puts it.
    if (!within('panel', 'customize')) this.closePanel(false)
  }

  private handlePanelKey(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    this.closePanel()
  }

  private openPanel(): void {
    this.closePopovers()
    this.panelOpen = !this.panelOpen
    if (this.panelOpen) this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>('.panel [role="radio"][aria-checked="true"]')?.focus()
  }

  private resetFromPanel(): void {
    this.resetLook()
    // Reset disables itself; keep the keyboard in the panel.
    this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>('.panel [role="radio"][aria-checked="true"]')?.focus()
  }

  private closePanel(refocus = true): void {
    this.panelOpen = false
    this.panelIconOpen = false
    this.panelPaletteOpen = false
    if (refocus) this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>('.customize')?.focus()
  }

  // The panel is a fixed-position popover in the top layer, so a short list (a card with a fixed height, a scrolling
  // container) shows all of it, and the tasks stay in view to show the changes. While it is open, a scroll anywhere or
  // a resize moves the palette button, so it is placed again on the next frame.

  private showPanel(): void {
    const panel = this.renderRoot.querySelector<HTMLElement>('.panel')
    this.followViewport(!!panel)
    if (!panel) return
    if (!panel.matches(':popover-open')) panel.showPopover()
    this.placePanel()
  }

  /**
   * Under the palette button, their right edges lined up, or above it; beside the list when neither has room for it,
   * so the tasks stay in view. Always in the window.
   */
  private placePanel(): void {
    const panel = this.renderRoot.querySelector<HTMLElement>('.panel')
    if (!panel?.matches(':popover-open')) return
    const margin = 8
    const gap = 6
    // Scrolls only when taller than the window: otherwise it would clip the dropdowns that float out of it.
    panel.classList.remove('scrolling')
    if (panel.offsetHeight > innerHeight - margin * 2) panel.classList.add('scrolling')
    const anchor = (this.renderRoot.querySelector<HTMLElement>('.customize') ?? this).getBoundingClientRect()
    const width = panel.offsetWidth
    const height = panel.offsetHeight
    const below = innerHeight - margin - anchor.bottom - gap
    const roomAbove = anchor.top - gap - margin
    const list = this.getBoundingClientRect()
    const after = list.right + gap + width <= innerWidth - margin
    const before = list.left - gap - width >= margin
    let side: 'bottom' | 'top' | 'right' | 'left' = height <= below || below >= roomAbove ? 'bottom' : 'top'
    if (height > below && height > roomAbove && (after || before)) side = after ? 'right' : 'left'
    const top = side === 'bottom' ? anchor.bottom + gap : side === 'top' ? anchor.top - gap - height : anchor.top
    const left = side === 'right' ? list.right + gap : side === 'left' ? list.left - gap - width : anchor.right - width
    const x = Math.min(Math.max(margin, left), innerWidth - width - margin)
    const y = Math.min(Math.max(margin, top), innerHeight - height - margin)
    panel.style.left = `${Math.round(x)}px`
    panel.style.top = `${Math.round(y)}px`
    panel.dataset.side = side
  }

  private readonly handleViewportChange = (): void => {
    if (this.viewportFrame) return
    this.viewportFrame = requestAnimationFrame(() => {
      this.viewportFrame = 0
      this.placePanel()
    })
  }

  private followViewport(follow: boolean): void {
    if (follow === this.followingViewport) return
    this.followingViewport = follow
    const method = follow ? 'addEventListener' : 'removeEventListener'
    // Capture: scroll does not bubble, and the scrolling element may be any ancestor.
    window[method]('scroll', this.handleViewportChange, { capture: true, passive: true } as AddEventListenerOptions)
    window[method]('resize', this.handleViewportChange)
    if (!follow && this.viewportFrame) {
      cancelAnimationFrame(this.viewportFrame)
      this.viewportFrame = 0
    }
  }

  private toggleListIconPicker(): void {
    this.panelPaletteOpen = false
    this.panelIconOpen = !this.panelIconOpen
    if (!this.panelIconOpen) return
    this.pendingFocus = () => {
      const grid = this.renderRoot.querySelector<HTMLElement>('.list-icon-grid')
      ;(grid?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? grid?.querySelector<HTMLElement>('.list-icon-option'))?.focus()
    }
  }

  private setListIcon(icon: TodoListIcon | 'none' | undefined): void {
    this.setLook({ icon })
    this.closeListIconPicker()
  }

  private closeListIconPicker(): void {
    this.panelIconOpen = false
    this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>('.icon-dropdown .dropdown-trigger')?.focus()
  }

  private togglePalettes(): void {
    this.panelIconOpen = false
    this.panelPaletteOpen = !this.panelPaletteOpen
    if (!this.panelPaletteOpen) return
    this.pendingFocus = () => {
      const list = this.renderRoot.querySelector<HTMLElement>('.palette-list')
      ;(list?.querySelector<HTMLElement>('[aria-selected="true"]') ?? list?.querySelector<HTMLElement>('[role="option"]'))?.focus()
    }
  }

  private closePalettes(): void {
    this.panelPaletteOpen = false
    this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>('.palette-dropdown .dropdown-trigger')?.focus()
  }

  private handlePaletteListKey(event: KeyboardEvent): void {
    const options = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="option"]')]
    const index = options.indexOf(event.target as HTMLElement)
    let next: number | undefined
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.closePalettes()
    } else if (event.key === 'Tab') {
      this.panelPaletteOpen = false
    } else if (event.key === 'ArrowDown') next = Math.min(index + 1, options.length - 1)
    else if (event.key === 'ArrowUp') next = Math.max(index - 1, 0)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = options.length - 1
    if (next === undefined) return
    event.preventDefault()
    options[next]?.focus()
  }

  private backgroundList(): readonly TodoBackgroundOption[] {
    const list = Array.isArray(this.backgrounds) ? this.backgrounds.filter(isBackgroundOption) : []
    return list.length ? list : defaultTodoBackgrounds
  }

  private paletteList(): readonly TodoPaletteOption[] {
    const list = Array.isArray(this.palettes) ? this.palettes.filter(isPaletteOption) : []
    return list.length ? list : defaultTodoPalettes
  }

  /** The background at a look's position, or `undefined` for the default background and a position the list does not have. */
  private backgroundOf(value: unknown): Preset | undefined {
    const index = value === 'default' ? 0 : todoColorIndex(value, todoBackgrounds.slice(1))
    const option = index ? this.backgroundList()[index - 1] : undefined
    return option ? presetOf(option) : undefined
  }

  private paletteOf(value: unknown): TodoPaletteOption | undefined {
    const index = todoColorIndex(value, todoPalettes)
    return index ? this.paletteList()[index - 1] : undefined
  }

  /** The chosen palette; a chosen background without one brings the first palette, whose colours were checked against it. */
  private activePalette(): TodoPaletteOption | undefined {
    return this.paletteOf(this.look.palette) ?? (this.backgroundOf(this.look.background) ? this.paletteList()[0] : undefined)
  }

  /** @internal */
  protected override renderActions(): TemplateResult {
    const actions = html`<slot name="actions"></slot>`
    const customize = html`<button
      class="customize"
      type="button"
      aria-label=${this.panelMsg.t('customizeLook')}
      aria-expanded=${this.panelOpen ? 'true' : 'false'}
      aria-controls="panel"
      @click=${this.openPanel}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 21.5a9.5 9.5 0 1 1 9.5-9.5c0 2.7-2.1 4-3.9 4h-1.9a1.9 1.9 0 0 0-1.4 3.2 1.4 1.4 0 0 1-2.3 2.3z"></path>
        <circle class="dot" cx="7.5" cy="11.5" r="1.3"></circle>
        <circle class="dot" cx="10.5" cy="7.3" r="1.3"></circle>
        <circle class="dot" cx="15.5" cy="8.3" r="1.3"></circle>
      </svg>
    </button>`
    return this.actionsPlacement === 'end' ? html`${customize}${actions}` : html`${actions}${customize}`
  }

  /** @internal */
  protected override renderOverlay(): TemplateResult | typeof nothing {
    return this.panelOpen ? this.renderPanel() : nothing
  }

  /** A list icon's label in the list's language. */
  private listIconLabel(entry: (typeof todoListIcons)[number] | undefined): string | undefined {
    return entry && this.panelMsg.t('listIcon', entry.name)
  }

  /** A background's name: a default one's in the list's language, else its own, else `Background 2`. */
  private backgroundName(option: TodoBackgroundOption, position: number): string {
    const known = defaultTodoBackgrounds.indexOf(option)
    return (known >= 0 ? this.panelMsg.t('defaultBackground', known + 1) : option.name?.trim()) || this.panelMsg.t('backgroundN', position)
  }

  /** A palette's name: a default one's in the list's language, else its own, else `Palette 2`. */
  private paletteName(option: TodoPaletteOption | undefined, position: number): string {
    const known = option ? defaultTodoPalettes.indexOf(option) : -1
    return (known >= 0 ? this.panelMsg.t('defaultPalette', known + 1) : option?.name?.trim()) || this.panelMsg.t('paletteN', position)
  }

  private renderChevron() {
    return html`<svg class="dropdown-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>`
  }

  /** A tiny list in the palette: a progress ring and a tick in its accent, and three rows under its highlighters. */
  private renderPalettePreview(palette: TodoPaletteOption | undefined) {
    const preset = this.backgroundOf(this.look.background)
    const dark = preset ? preset.dark : this.darkSurface
    const colors: TodoPaletteColors | undefined = palette && dark ? { ...palette, ...palette.dark } : palette
    const style = colors ? { '--_preview-accent': colors.accent, '--_preview-strength': `${colors.strength ?? (dark ? 18 : 22)}%` } : {}
    // Three highlighters: pink, green and blue in the default order, the first three of a shorter list.
    const count = this.colorsOf('highlight').length
    const positions = count >= 4 ? [4, 2, 3] : [1, 2, 3].slice(0, count)
    const rows = positions.map(
      (position) =>
        html`<span
          class="preview-row"
          style=${styleMap({ '--_preview-highlight': colors?.highlights?.[position - 1] ?? `var(--_highlight-${position})` })}
        ></span>`,
    )
    return html`<span class="palette-preview" aria-hidden="true" style=${styleMap(style)}>
      <svg class="preview-ring" viewBox="0 0 20 20">
        <circle class="preview-track" cx="10" cy="10" r="7.5"></circle>
        <circle class="preview-fill" cx="10" cy="10" r="7.5" pathLength="100"></circle>
      </svg>
      <svg class="preview-tick" viewBox="0 0 24 24"><path d=${TICK}></path></svg>
      <span class="preview-rows">${rows}</span>
    </span>`
  }

  /** A dropdown: the current palette on the trigger, every palette in the list it opens. */
  private renderPaletteField() {
    const look = this.look
    const palettes = this.paletteList()
    const chosen = this.paletteOf(look.palette)
    // The position of the palette in use: the chosen one, or the first one a chosen background brings.
    const selected = chosen ? todoColorIndex(look.palette, todoPalettes) : this.backgroundOf(look.background) ? 1 : undefined
    const nameOf = (position: number) => this.paletteName(palettes[position - 1], position)
    const open = this.panelPaletteOpen
    return html`
      <div class="field">
        <span class="field-label" id="palette-label">${this.panelMsg.t('palette')}</span>
        <div class="dropdown palette-dropdown">
          <button
            class="dropdown-trigger"
            type="button"
            aria-labelledby="palette-label"
            aria-describedby="palette-current"
            aria-haspopup="listbox"
            aria-expanded=${open ? 'true' : 'false'}
            aria-controls="palette-options"
            @click=${this.togglePalettes}
          >
            ${this.renderPalettePreview(selected ? palettes[selected - 1] : undefined)}
            <span class="dropdown-value" id="palette-current">${selected ? nameOf(selected) : this.panelMsg.t('fromTheme')}</span>
            ${this.renderChevron()}
          </button>
          ${
            open
              ? html`<div
                  class="dropdown-popup palette-list"
                  id="palette-options"
                  role="listbox"
                  aria-labelledby="palette-label"
                  @keydown=${this.handlePaletteListKey}
                >
                  ${palettes.map((option, index) => {
                    const position = index + 1
                    return html`<button
                      class="dropdown-option"
                      type="button"
                      role="option"
                      aria-selected=${selected === position ? 'true' : 'false'}
                      tabindex=${selected === position || (!selected && position === 1) ? 0 : -1}
                      @click=${() => {
                        // The palette owns the accent: a pen left in the look from script, or stored before the panel
                        // dropped its pen field, would keep the ring and ticks in that pen's colour.
                        this.setLook({ palette: position, pen: undefined })
                        this.closePalettes()
                      }}
                    >
                      ${this.renderPalettePreview(option)}
                      <span class="dropdown-value">${nameOf(position)}</span>
                      <svg class="dropdown-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>
                    </button>`
                  })}
                </div>`
              : nothing
          }
        </div>
      </div>
    `
  }

  /** A dropdown: the current icon on the trigger, the named list icons in the popup it opens. */
  private renderListIconField() {
    const icon = this.headerIcon
    const chosen = this.look.icon
    const suggested = this.heading ? suggestTaskIcon(this.heading) : undefined
    const nameOf = (taskIcon: TaskIconName | undefined) =>
      taskIcon
        ? (this.listIconLabel(todoListIcons.find((entry) => entry.icon === taskIcon)) ?? taskIconCatalog.find((entry) => entry.name === taskIcon)?.title)
        : undefined
    const description = !icon
      ? this.panelMsg.t('empty')
      : chosen
        ? nameOf(icon)
        : this.icon
          ? nameOf(icon)
          : this.panelMsg.t('fromHeading', nameOf(icon) ?? icon)
    const open = this.panelIconOpen
    // One tile in the tab order, the current one; the arrow keys move between the others.
    const current =
      !chosen && suggested
        ? this.panelMsg.t('automatic')
        : chosen === 'none'
          ? this.panelMsg.t('empty')
          : (this.listIconLabel(listIconOf(chosen)) ?? this.panelMsg.t('empty'))
    const tile = (label: string, pressed: boolean, onPick: () => void, content: unknown) =>
      html`<button
        class="icon-option list-icon-option"
        type="button"
        aria-pressed=${pressed ? 'true' : 'false'}
        tabindex=${label === current ? 0 : -1}
        @click=${onPick}
      >
        <span class="list-icon-art" aria-hidden="true">${content}</span>
        <span class="list-icon-label">${label}</span>
      </button>`
    return html`
      <div class="field">
        <span class="field-label" id="icon-label">${this.panelMsg.t('icon')}</span>
        <div class="dropdown icon-dropdown">
          <button
            class="dropdown-trigger"
            type="button"
            aria-labelledby="icon-label"
            aria-describedby="icon-current"
            aria-haspopup="dialog"
            aria-expanded=${open ? 'true' : 'false'}
            @click=${this.toggleListIconPicker}
          >
            <span class=${classMap({ 'list-icon-preview': true, empty: !icon })} aria-hidden="true">${icon ? renderTaskIcon(icon) : nothing}</span>
            <span class="dropdown-value" id="icon-current">${description}</span>
            ${this.renderChevron()}
          </button>
          ${
            open
              ? html`<div
                  class="dropdown-popup panel-icons"
                  role="dialog"
                  aria-label=${this.panelMsg.t('listIconDialog')}
                  @keydown=${(event: KeyboardEvent) => this.moveIconFocus(event, () => this.closeListIconPicker(), LIST_ICON_COLUMNS)}
                >
                  <div class="list-icon-grid">
                    ${suggested ? tile(this.panelMsg.t('automatic'), !chosen, () => this.setListIcon(undefined), renderTaskIcon(suggested)) : nothing}
                    ${tile(this.panelMsg.t('empty'), chosen === 'none', () => this.setListIcon('none'), nothing)}
                    ${todoListIcons.map((entry) => tile(this.panelMsg.t('listIcon', entry.name), chosen === entry.name, () => this.setListIcon(entry.name), renderTaskIcon(entry.icon)))}
                  </div>
                </div>`
              : nothing
          }
        </div>
      </div>
    `
  }

  private renderPanel(): TemplateResult {
    const look = this.look
    // The position of the background in use; 0 is the default one, as is a position the list no longer has.
    const background = this.backgroundOf(look.background) ? todoColorIndex(look.background, todoBackgrounds.slice(1)) : 0
    const progress = this.progressStyle
    const density = look.density ?? 'cozy'
    const doneMark = look.doneMark ?? 'tick'
    const radio = (checked: boolean) => (checked ? 'true' : 'false')
    return html`
      <div class="panel" id="panel" popover="manual" role="region" aria-label=${this.panelMsg.t('customizeList')} @keydown=${this.handlePanelKey}>
        <div class="panel-head">
          <span class="panel-title">${this.panelMsg.t('customizeList')}</span>
          <button class="reset" type="button" ?disabled=${Object.keys(look).length === 0} @click=${this.resetFromPanel}>${this.panelMsg.t('reset')}</button>
          <button
            class="panel-close"
            type="button"
            aria-label=${this.panelMsg.t('closePanel')}
            title=${this.panelMsg.t('closePanel')}
            @click=${() => this.closePanel()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>
          </button>
        </div>
        <p class="hint">${this.panelMsg.t('panelHint')}</p>

        ${this.renderListIconField()}

        <div class="field">
          <span class="field-label" id="background-label">${this.panelMsg.t('background')}</span>
          <div class="swatches" role="radiogroup" aria-labelledby="background-label">
            ${[undefined, ...this.backgroundList()].map((option, position) => {
              const preset = option ? presetOf(option) : undefined
              const name = option ? this.backgroundName(option, position) : this.panelMsg.t('default')
              return html`<button
                class="background-swatch"
                type="button"
                role="radio"
                aria-checked=${radio(background === position)}
                aria-label=${name}
                title=${name}
                style=${styleMap(preset ? { '--_swatch': preset.surface, '--_swatch-ink': preset.ink } : {})}
                @click=${() => this.setLook({ background: position })}
              >
                <span aria-hidden="true">Aa</span>
              </button>`
            })}
          </div>
        </div>

        ${this.renderPaletteField()}

        <div class="field-row">
          <div class="field">
            <span class="field-label" id="mark-label">${this.panelMsg.t('doneMark')}</span>
            <div class="segmented" role="radiogroup" aria-labelledby="mark-label">
              ${(['tick', 'cross'] as const).map(
                (option) =>
                  html`<button
                    class="segment"
                    type="button"
                    role="radio"
                    aria-checked=${radio(doneMark === option)}
                    @click=${() => this.setLook({ doneMark: option })}
                  >
                    <svg class="pen" viewBox="0 0 24 24" aria-hidden="true"><path d=${option === 'tick' ? TICK : CROSS}></path></svg>
                    ${option === 'tick' ? this.panelMsg.t('tick') : this.panelMsg.t('cross')}
                  </button>`,
              )}
            </div>
          </div>
          <div class="field">
            <span class="field-label" id="density-label">${this.panelMsg.t('density')}</span>
            <div class="segmented" role="radiogroup" aria-labelledby="density-label">
              ${(['cozy', 'compact'] as const).map(
                (option) =>
                  html`<button
                    class="segment"
                    type="button"
                    role="radio"
                    aria-checked=${radio(density === option)}
                    @click=${() => this.setLook({ density: option })}
                  >
                    ${option === 'cozy' ? this.panelMsg.t('cozy') : this.panelMsg.t('compact')}
                  </button>`,
              )}
            </div>
          </div>
        </div>

        <div class="field">
          <span class="field-label" id="progress-label">${this.panelMsg.t('progress')}</span>
          <div class="segmented" role="radiogroup" aria-labelledby="progress-label">
            ${PROGRESS_OPTIONS.map(
              ([option, label]) =>
                html`<button
                  class="segment"
                  type="button"
                  role="radio"
                  aria-checked=${radio(progress === option)}
                  @click=${() => this.setLook({ progress: option })}
                >
                  ${this.panelMsg.t(label)}
                </button>`,
            )}
          </div>
        </div>
      </div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-custom-todo-list': CustomTodoList
  }
}
