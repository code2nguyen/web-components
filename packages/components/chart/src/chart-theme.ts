/**
 * Turns the element's own CSS custom properties into plain values a canvas engine can use.
 *
 * This is the one place the package has to work around the fact that a chart is not DOM: `::part()` and
 * `var()` never reach a canvas, so the theme has to be *read* and handed over as strings and numbers.
 *
 * Colours are read through hidden probe elements rather than `getPropertyValue`, because a custom
 * property whose value is a `var()` chain or a `color-mix()` comes back from `getPropertyValue` as the
 * author's literal text — which no engine can parse. The computed `color` of a probe is always a resolved
 * `rgb(…)`. The probes live in the shadow root under `display: none`, so they cost no layout.
 */
import { isServer, type ReactiveController, type ReactiveControllerHost } from 'lit'

/** The slice of the host this controller needs: a reactive element with a shadow root to probe. */
type ThemeHost = ReactiveControllerHost & HTMLElement & { readonly renderRoot?: ParentNode }

/** Number of series colours in the palette; matches `--c2-chart__series-1…8--color`. */
export const PALETTE_SIZE = 8

/**
 * The colours the probe block exposes, in DOM order. `chart.scss` emits one `i:nth-child(n)` rule per
 * entry, so this list and that loop must stay in step.
 */
export const PROBE_COLORS = [
  'series-1',
  'series-2',
  'series-3',
  'series-4',
  'series-5',
  'series-6',
  'series-7',
  'series-8',
  'axis',
  'grid',
  'text',
  'muted',
  'tooltip-background',
  'tooltip-text',
  'crosshair',
  'positive',
  'negative',
  'surface',
] as const

/** Resolved, engine-ready theme values. Every colour is a computed `rgb(…)`. */
export interface ChartTheme {
  /** The categorical series palette, longest-lived of the chart tokens. */
  palette: string[]
  /** Primary text colour, used for labels the chart draws itself. */
  color: string
  /** Secondary text colour, used for axis tick labels. */
  mutedColor: string
  axisColor: string
  gridColor: string
  surface: string
  tooltipBackground: string
  tooltipColor: string
  crosshairColor: string
  /** Colours for charts with an inherent direction (candlestick, gauge thresholds). */
  positive: string
  negative: string
  fontFamily: string
  /** Base text size resolved to pixels for engines whose APIs accept only numbers. */
  fontSize: number
  /** Axis-label size resolved independently from `--c2-chart__axis--font-size`. */
  axisFontSize: number
  lineWidth: number
  pointRadius: number
  /** Stroke width of the grid lines, from `--c2-chart__grid--width`. */
  gridWidth: number
  /** Roundedness of a bar's value end, expressed as a 0–0.5 share of its width. */
  barRadius: number
  /** Opacity the other series keep while one is highlighted from the legend. */
  dimmedOpacity: number
}

const FALLBACK: ChartTheme = {
  palette: ['#0265dc', '#ea580c', '#0f766e', '#db2777', '#a16207', '#7c3aed', '#0891b2', '#52525b'],
  color: '#18181b',
  mutedColor: '#71717a',
  axisColor: '#71717a',
  gridColor: '#e4e4e7',
  surface: '#ffffff',
  tooltipBackground: '#18181b',
  tooltipColor: '#fafafa',
  crosshairColor: '#a1a1aa',
  positive: '#16a34a',
  negative: '#dc2626',
  fontFamily: 'inherit',
  fontSize: 12,
  axisFontSize: 12,
  lineWidth: 2,
  pointRadius: 2.5,
  gridWidth: 1,
  barRadius: 0,
  dimmedOpacity: 0.25,
}

/**
 * The variables the scripts read by name, many of which no stylesheet mentions: with the ones the stylesheets do
 * mention, everything a chart's look can depend on. `chart-theme.test.ts` fails when a script reads one that is missing here.
 */
export const SCRIPT_VARIABLES: readonly string[] = [
  '--c2-chart--font-family',
  '--c2-chart--height',
  '--c2-chart--padding',
  '--c2-chart--width',
  '--c2-chart__annotation--color',
  '--c2-chart__annotation-line--border-style',
  '--c2-chart__annotation-line--border-width',
  '--c2-chart__annotation-range--opacity',
  '--c2-chart__arc--gap',
  '--c2-chart__arc--width',
  '--c2-chart__area--opacity',
  '--c2-chart__ask--color',
  '--c2-chart__axis-label--display',
  '--c2-chart__axis-line--color',
  '--c2-chart__bar--border-radius',
  '--c2-chart__bar--thickness',
  '--c2-chart__bid--color',
  '--c2-chart__bin--gap',
  '--c2-chart__cell--border-radius',
  '--c2-chart__cell--gap',
  '--c2-chart__cell--max-size',
  '--c2-chart__cell-label--font-size',
  '--c2-chart__cell__dimmed--opacity',
  '--c2-chart__connector--color',
  '--c2-chart__connector--width',
  '--c2-chart__grid--width',
  '--c2-chart__group--gap',
  '--c2-chart__gutter--width',
  '--c2-chart__level--align',
  '--c2-chart__level--border-radius',
  '--c2-chart__level--gap',
  '--c2-chart__level--max-width',
  '--c2-chart__level--min-width',
  '--c2-chart__line--width',
  '--c2-chart__link--curveness',
  '--c2-chart__link--opacity',
  '--c2-chart__link__hover--opacity',
  '--c2-chart__marginal--size',
  '--c2-chart__mid-label--background-color',
  '--c2-chart__mid-label--color',
  '--c2-chart__mid-line--color',
  '--c2-chart__negative--color',
  '--c2-chart__neutral--color',
  '--c2-chart__node--border-radius',
  '--c2-chart__node--gap',
  '--c2-chart__node--width',
  '--c2-chart__overlay--color',
  '--c2-chart__overlay--width',
  '--c2-chart__percentile--color',
  '--c2-chart__percentile--width',
  '--c2-chart__point--radius',
  '--c2-chart__positive--color',
  '--c2-chart__region-label--font-size',
  '--c2-chart__region__hover--opacity',
  '--c2-chart__region__selected--opacity',
  '--c2-chart__ribbon--opacity',
  '--c2-chart__ribbon__hover--opacity',
  '--c2-chart__series__dimmed--opacity',
  '--c2-chart__set--fill-opacity',
  '--c2-chart__set--stroke-width',
  '--c2-chart__set-label--font-size',
  '--c2-chart__set-label--font-weight',
  '--c2-chart__set-overlap__highlight--fill-opacity',
  '--c2-chart__set__dimmed--fill-style',
  '--c2-chart__set__dimmed--opacity',
  '--c2-chart__set__highlight--fill-opacity',
  '--c2-chart__slice--border',
  '--c2-chart__tile--border-radius',
  '--c2-chart__tile--gap',
  '--c2-chart__tone-negative--color',
  '--c2-chart__tone-positive--color',
]

const variableNames = new WeakMap<object, string[]>()

/** Every `--c2-chart…` variable a chart class can read: those in its stylesheets and {@link SCRIPT_VARIABLES}. */
function chartVariables(host: ThemeHost): string[] {
  const type = host.constructor as unknown as { elementStyles?: readonly { cssText?: string }[] }
  const cached = variableNames.get(type)
  if (cached) return cached
  const css = (type.elementStyles ?? []).map((style) => style.cssText ?? '').join('')
  const names = [...new Set([...SCRIPT_VARIABLES, ...(css.match(/--c2-chart[\w-]+/g) ?? [])])]
  variableNames.set(type, names)
  return names
}

/** Whether every web font of a family list has loaded; a list the browser cannot read (`inherit`) has none. */
function fontLoaded(family: string): boolean {
  try {
    return !family || document.fonts.check(`12px ${family}`)
  } catch {
    return true
  }
}

/** The classes `@c2n/theme` reads, on `<html>` or on a part of the page. */
const THEME_CLASSES = ['c2-dark', 'c2-light']

const hasClass = (value: string | null, name: string) => (value ?? '').split(/\s+/).includes(name)

/** The element a node inherits its variables from: the slot it is shown in, its parent, or the host of its shadow root. */
export const parentOf = (node: Element): Element | null => node.assignedSlot ?? node.parentElement ?? ((node.parentNode as ShadowRoot | null)?.host || null)

/**
 * Resolves and caches the host's chart theme, and invalidates it whenever the page's colour scheme moves.
 *
 * Three independent triggers, because an app may use any of them: the `data-theme` / `class` attribute on
 * `<html>` (what a site toggle sets) or on the part of the page the chart is in, the OS preference, and the
 * `c2n-theme-change` event the docs site happens to fire. None of them is required for the component to work.
 *
 * Pages also put classes on `<html>` that have nothing to do with colour (a scroll lock, an open dialog), and a
 * rebuild is the most expensive thing a chart does, so a `class` change rebuilds only when it moved something the
 * chart reads. On the other ancestors only `data-theme` and the theme's own classes count.
 */
export class ChartThemeController implements ReactiveController {
  #host: ThemeHost
  #onChange: () => void
  #theme?: ChartTheme
  #colors = new Map<string, string>()
  /** What the cached theme was resolved from, to tell a class that recolours the chart from one that does not. */
  #signature = ''
  #resolvedFromFallback = false
  /** The theme was read while the chart was in no slot, where the browser gives it no computed style. */
  #unrendered = false
  #observer?: MutationObserver
  /** The elements around the chart whose theme is observed. */
  #watched = new Set<Element>()
  #watchFrame = 0
  #media?: MediaQueryList

  constructor(host: ThemeHost, onChange: () => void) {
    this.#host = host
    this.#onChange = onChange
    host.addController(this)
  }

  /** The resolved theme, computed on first read after each invalidation. */
  get theme(): ChartTheme {
    if (!this.#theme) {
      this.#theme = this.#resolve()
      this.#signature = this.#resolvedFromFallback ? '' : this.#readSignature()
    }
    return this.#theme
  }

  /** Drops the cached theme and tells the host to rebuild its engine options. */
  invalidate(): void {
    this.#theme = undefined
    this.#unrendered = false
    this.#colors.clear()
    this.#onChange()
  }

  /** For the host once it has a box: reads the theme again if it was asked for before the chart was shown in a slot. */
  rendered(): void {
    if (this.#unrendered && getComputedStyle(this.#host).color) this.invalidate()
  }

  /**
   * Resolves a colour expression the shared probe block does not carry — a variable only some charts document,
   * such as `var(--c2-chart__axis-line--color, #e4e4e7)` — to a computed `rgb(…)`, through a scratch probe
   * appended to the probe block for the read. Cached until the next invalidation, like the theme.
   */
  resolveColor(expression: string, fallback: string): string {
    if (isServer || typeof getComputedStyle !== 'function') return fallback
    const cached = this.#colors.get(expression)
    if (cached) return cached
    const block = this.#host.renderRoot?.querySelector<HTMLElement>('.theme-probe')
    // Before the first render there is nowhere to probe; the value is not cached, so the next build reads it.
    if (!block) return fallback
    const probe = document.createElement('i')
    probe.style.color = expression
    block.append(probe)
    const value = engineColor(getComputedStyle(probe).color)
    probe.remove()
    if (!value) {
      this.#unrendered = true
      return fallback
    }
    this.#colors.set(expression, value)
    return value
  }

  hostConnected(): void {
    if (isServer) return
    window.addEventListener('c2n-theme-change', this.#handle)
    if (typeof MutationObserver !== 'undefined') {
      if (!this.#observer) this.#observer = new MutationObserver(this.#handleThemeChange)
      this.#watchAncestors()
      // A wrapper renders the slot the chart goes in after the chart has connected, or once its own module has loaded.
      this.#watchNextFrame()
      for (const node of this.#watched)
        if (node.matches(':not(:defined)')) customElements.whenDefined(node.localName).then(() => this.#watched.has(node) && this.#watchNextFrame())
    }
    if (typeof matchMedia !== 'undefined') {
      if (!this.#media) this.#media = matchMedia('(prefers-color-scheme: dark)')
      this.#media.addEventListener('change', this.#handle)
    }
  }

  hostDisconnected(): void {
    if (isServer) return
    window.removeEventListener('c2n-theme-change', this.#handle)
    this.#observer?.disconnect()
    this.#watched.clear()
    cancelAnimationFrame(this.#watchFrame)
    this.#watchFrame = 0
    this.#media?.removeEventListener('change', this.#handle)
    // The cached theme is dropped too: the element may reconnect under a different theme.
    this.#theme = undefined
    this.#colors.clear()
  }

  /**
   * The host's first committed render creates the colour probes. If an earlier read had to use fallback values,
   * discard only that cached value before ChartBase.updated() synchronizes the engine. This is cache maintenance,
   * not an observable theme change, so it deliberately does not notify the host or schedule another Lit update.
   */
  hostUpdated(): void {
    if (!this.#resolvedFromFallback) return
    this.#theme = undefined
    this.#resolvedFromFallback = false
  }

  #handle = () => this.invalidate()

  /** Observes the elements around the chart, which may have a theme of their own. An ancestor that moves reconnects the chart. */
  #watchAncestors(): Element[] {
    const added: Element[] = []
    for (let node: Element | null = this.#host; node; node = parentOf(node)) {
      if (this.#watched.has(node)) continue
      this.#watched.add(node)
      added.push(node)
      this.#observer?.observe(node, { attributes: true, attributeFilter: ['data-theme', 'class'], attributeOldValue: true })
    }
    return added
  }

  #watchNextFrame(): void {
    if (this.#watchFrame) return
    this.#watchFrame = requestAnimationFrame(() => {
      this.#watchFrame = 0
      const themed = this.#watchAncestors().some((node) => node.matches('[data-theme], .c2-dark, .c2-light'))
      // The theme was read before the chart was in this part of the page.
      if (themed && this.#theme && this.#readSignature() !== this.#signature) this.invalidate()
    })
  }

  #handleThemeChange = (records: MutationRecord[]) => {
    const root = document.documentElement
    const themed = records.some(({ target, attributeName, oldValue }) => {
      const value = (target as Element).getAttribute(attributeName!)
      if (attributeName === 'data-theme') return oldValue !== value
      return target !== root && THEME_CLASSES.some((name) => hasClass(oldValue, name) !== hasClass(value, name))
    })
    // Any other class matters on `<html>` only: elements in the page change theirs all the time.
    if (!themed && !records.some(({ target }) => target === root)) return
    if (themed || !this.#theme || this.#signature === '' || this.#colorsMoved() || this.#readSignature() !== this.#signature) this.invalidate()
  }

  /** The computed value of everything the chart's look can depend on, as one comparable string. */
  #readSignature(): string {
    const style = getComputedStyle(this.#host)
    const values = [style.colorScheme, style.direction, style.color, style.fontFamily, style.fontSize, getComputedStyle(document.documentElement).fontSize]
    for (const name of chartVariables(this.#host)) values.push(style.getPropertyValue(name))
    // A font loader's class changes no value, but the canvas still shows the fallback font it was drawn with.
    for (const family of [style.fontFamily, style.getPropertyValue('--c2-chart--font-family').trim()]) values.push(String(fontLoaded(family)))
    return values.join('\u0000')
  }

  /** True when a colour resolved through {@link resolveColor}, which may name any variable of the page, reads differently now. */
  #colorsMoved(): boolean {
    if (this.#colors.size === 0) return false
    const block = this.#host.renderRoot?.querySelector<HTMLElement>('.theme-probe')
    if (!block) return true
    const probes = Array.from(this.#colors, ([expression, value]) => {
      const probe = document.createElement('i')
      probe.style.color = expression
      return { probe, value }
    })
    // Appended together and read together, so the browser resolves their styles once.
    block.append(...probes.map(({ probe }) => probe))
    const moved = probes.some(({ probe, value }) => engineColor(getComputedStyle(probe).color) !== value)
    for (const { probe } of probes) probe.remove()
    return moved
  }

  #resolve(): ChartTheme {
    if (isServer || typeof getComputedStyle !== 'function') {
      this.#resolvedFromFallback = true
      return FALLBACK
    }

    const style = getComputedStyle(this.#host)
    const probes = this.#host.renderRoot?.querySelectorAll<HTMLElement>('.theme-probe > i')
    const axisFontProbe = this.#host.renderRoot?.querySelector<HTMLElement>('.axis-font-probe')
    // Before the first render there are no probes; the fallback keeps the first paint sane and the
    // controller is invalidated again once the shadow root exists.
    if (!probes || probes.length < PROBE_COLORS.length) {
      this.#resolvedFromFallback = true
      return FALLBACK
    }

    this.#resolvedFromFallback = false
    this.#unrendered = !style.color

    const at = (name: (typeof PROBE_COLORS)[number], fallback: string): string => {
      const index = PROBE_COLORS.indexOf(name)
      const probe = probes[index]
      const value = probe ? engineColor(getComputedStyle(probe).color) : ''
      return value || fallback
    }
    const scalar = (name: string, fallback: number): number => {
      const value = parseFloat(style.getPropertyValue(name))
      return Number.isFinite(value) ? value : fallback
    }
    const pixels = (value: string, fallback: number): number => {
      const parsed = parseFloat(value)
      return Number.isFinite(parsed) ? parsed : fallback
    }

    return {
      palette: PROBE_COLORS.slice(0, PALETTE_SIZE).map((name, index) => at(name, FALLBACK.palette[index])),
      color: at('text', FALLBACK.color),
      mutedColor: at('muted', FALLBACK.mutedColor),
      axisColor: at('axis', FALLBACK.axisColor),
      gridColor: at('grid', FALLBACK.gridColor),
      surface: at('surface', FALLBACK.surface),
      tooltipBackground: at('tooltip-background', FALLBACK.tooltipBackground),
      tooltipColor: at('tooltip-text', FALLBACK.tooltipColor),
      crosshairColor: at('crosshair', FALLBACK.crosshairColor),
      positive: at('positive', FALLBACK.positive),
      negative: at('negative', FALLBACK.negative),
      fontFamily: style.getPropertyValue('--c2-chart--font-family').trim() || FALLBACK.fontFamily,
      fontSize: pixels(style.fontSize, FALLBACK.fontSize),
      axisFontSize: pixels(axisFontProbe ? getComputedStyle(axisFontProbe).fontSize : '', FALLBACK.axisFontSize),
      lineWidth: scalar('--c2-chart__line--width', FALLBACK.lineWidth),
      pointRadius: scalar('--c2-chart__point--radius', FALLBACK.pointRadius),
      gridWidth: Math.max(0, scalar('--c2-chart__grid--width', FALLBACK.gridWidth)),
      barRadius: Math.min(0.5, Math.max(0, scalar('--c2-chart__bar--border-radius', FALLBACK.barRadius))),
      dimmedOpacity: Math.min(1, Math.max(0, scalar('--c2-chart__series__dimmed--opacity', FALLBACK.dimmedOpacity))),
    }
  }
}

/**
 * A computed colour as a string every engine parses. Browsers serialize `color-mix(in srgb, …)` and other colours
 * outside the legacy syntax as `color(srgb r g b [/ a])` with 0–1 channels, which ECharts and uPlot do not read;
 * those are turned back into `rgb()`/`rgba()`. Anything else is returned as it is.
 */
export function engineColor(value: string): string {
  const match = /^color\(srgb\s+([\d.e+-]+)\s+([\d.e+-]+)\s+([\d.e+-]+)(?:\s*\/\s*([\d.e+-]+%?))?\s*\)$/i.exec(value.trim())
  if (!match) return value
  const channel = (text: string) => Math.round(Math.min(1, Math.max(0, Number(text))) * 255)
  const [r, g, b] = [match[1], match[2], match[3]].map(channel)
  if (match[4] === undefined) return `rgb(${r}, ${g}, ${b})`
  const alpha = match[4].endsWith('%') ? Number(match[4].slice(0, -1)) / 100 : Number(match[4])
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`
}
