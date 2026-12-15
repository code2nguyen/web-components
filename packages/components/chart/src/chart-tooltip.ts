import { html, isServer, unsafeCSS, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit'
import { query } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { ChartLinkedElement, type ChartLinkTarget } from './chart-link.js'
import type { ChartTooltipContext } from './chart-types.js'
import styles from './chart-tooltip.scss?inline'

/**
 * A tooltip linked to a chart by id. It can float beside the hovered point or render inline wherever it is
 * placed in the document. It works with every c2 chart (`c2-line-chart`, `c2-bar-chart`, `c2-pie-chart`, …): give
 * the chart an `id` and the tooltip the same value in `for`.
 *
 * ```html
 * <c2-bar-chart id="visits" data='[{ "day": "Mon", "visits": 42 }]' label-field="day"></c2-bar-chart>
 * <c2-chart-tooltip for="visits" position="inline"></c2-chart-tooltip>
 * ```
 *
 * It is shown only while its chart has a hovered point, and says so through the custom state `:state(open)` rather
 * than by toggling `hidden` on itself: the host keeps exactly the attributes it was authored with, so a
 * server-rendered tooltip matches the hydrated one. An authored `hidden` still hides it.
 *
 * @tag c2-chart-tooltip
 * @references for category:chart
 * @slot - Replaces the generated tooltip body. Use `renderTooltip` for data-driven custom content.
 * @csspart bubble - The tooltip surface.
 * @cssproperty {color} [--c2-chart__tooltip--background-color=#18181b] - Tooltip background.
 * @cssproperty {color} [--c2-chart__tooltip--color=#fafafa] - Tooltip text colour.
 * @cssproperty {font-size} [--c2-chart__tooltip--font-size=12px] - Tooltip font size.
 * @cssproperty {padding} [--c2-chart__tooltip--padding=8px 10px] - Tooltip padding.
 * @cssproperty {border-radius} [--c2-chart__tooltip--border-radius=6px] - Tooltip corner radius.
 * @cssproperty {box-shadow} [--c2-chart__tooltip--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)] - Tooltip shadow.
 * @cssproperty {pixel} [--c2-chart__tooltip--gap=6px] - Gap between tooltip rows.
 * @cssproperty {pixel} [--c2-chart__legend-marker--size=10px] - Size of the colour swatch in a tooltip row.
 * @cssproperty {border-radius} [--c2-chart__legend-marker--border-radius=999px] - Corner radius of a tooltip row's colour swatch.
 */
@customElement('c2-chart-tooltip')
export class ChartTooltip extends ChartLinkedElement {
  static override styles: CSSResultGroup = unsafeCSS(styles)

  /** Whether the tooltip follows the hovered point or occupies its authored HTML position. */
  @property({ type: String, reflect: true }) position: 'floating' | 'inline' = 'floating'

  /** Preferred side of the hovered point when `position="floating"`. Flips at viewport edges. */
  @property({ type: String, reflect: true }) placement: 'top' | 'bottom' | 'start' | 'end' = 'top'

  /** Renders the tooltip body. Property only. */
  @property({ attribute: false }) renderTooltip?: (context: ChartTooltipContext) => unknown

  // Visibility is a custom state, never the `hidden` attribute: this element would otherwise write on its own host
  // as it upgrades, which a hydrating framework reports — and `createElement` rejects outright.
  private readonly internals = this.attachInternals()

  @query('.bubble') private bubble?: HTMLElement
  #context: ChartTooltipContext | null = null
  #handleViewportChange = (): void => this.#position()

  override connectedCallback(): void {
    super.connectedCallback()
    if (isServer) return
    window.addEventListener('resize', this.#handleViewportChange)
    // modern-web-ignore: scroll-listener-visual keeps the floating tooltip on its hovered point; anchor positioning would be a rewrite
    window.addEventListener('scroll', this.#handleViewportChange, true)
  }

  override disconnectedCallback(): void {
    if (!isServer) {
      window.removeEventListener('resize', this.#handleViewportChange)
      window.removeEventListener('scroll', this.#handleViewportChange, true)
    }
    super.disconnectedCallback()
  }

  #handleTooltipChange = (event: Event): void => {
    const next = (event as CustomEvent<ChartTooltipContext | null>).detail
    const contentChanged = !sameTooltipContent(this.#context, next)
    this.#context = next
    this.#setOpen(!!next)
    if (contentChanged) this.requestUpdate()
    void this.updateComplete.then(() => this.#position())
  }

  protected override chartConnected(chart: ChartLinkTarget): void {
    chart.registerTooltipPresenter(this)
    chart.addEventListener('tooltip-change', this.#handleTooltipChange)
    this.#handleTooltipChange(new CustomEvent('tooltip-change', { detail: chart.getTooltipContext() }))
  }

  protected override chartDisconnected(chart: ChartLinkTarget): void {
    chart.removeEventListener('tooltip-change', this.#handleTooltipChange)
    chart.unregisterTooltipPresenter(this)
    this.#context = null
    this.#setOpen(false)
  }

  #setOpen(open: boolean): void {
    if (open) this.internals.states.add('open')
    else this.internals.states.delete('open')
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed)
    if (changed.has('position') || changed.has('placement') || changed.has('renderTooltip')) this.#position()
  }

  protected override render(): TemplateResult {
    const context = this.#context
    return html`
      <div class="bubble" part="bubble" role="tooltip">
        <slot>
          ${
            context
              ? (this.renderTooltip?.(context) ??
                html`
                  <div>${context.formattedX}</div>
                  ${context.entries.map(
                    (entry) => html`
                      <div class="row">
                        <span class="marker" style="background:${entry.color}"></span>
                        <span class="label">${entry.series.label ?? entry.series.field}</span>
                        <span class="value">${entry.formatted}</span>
                      </div>
                    `,
                  )}
                `)
              : undefined
          }
        </slot>
      </div>
    `
  }

  #position(): void {
    // The host is pinned to the viewport's corner by its stylesheet and the bubble is moved inside it: nothing is
    // written on the host, which a hydrating framework would report as a mismatch.
    if (this.position === 'inline') {
      this.bubble?.style.removeProperty('translate')
      return
    }
    const context = this.#context
    const chart = this.chart
    const bubble = this.bubble
    if (!context || !chart || !bubble) return

    const plot = chart.getPlotBounds()
    const bounds = bubble.getBoundingClientRect()
    const anchorX = plot.left + context.px
    const anchorY = plot.top + context.py
    const gap = 10
    const edge = 8
    let placement = this.placement
    if (placement === 'top' && anchorY - bounds.height - gap < edge) placement = 'bottom'
    else if (placement === 'bottom' && anchorY + bounds.height + gap > window.innerHeight - edge) placement = 'top'
    else if (placement === 'start' && anchorX - bounds.width - gap < edge) placement = 'end'
    else if (placement === 'end' && anchorX + bounds.width + gap > window.innerWidth - edge) placement = 'start'

    let left = anchorX - bounds.width / 2
    let top = placement === 'top' ? anchorY - bounds.height - gap : anchorY + gap
    if (placement === 'start' || placement === 'end') {
      left = placement === 'start' ? anchorX - bounds.width - gap : anchorX + gap
      top = anchorY - bounds.height / 2
    }
    left = Math.max(edge, Math.min(left, window.innerWidth - bounds.width - edge))
    top = Math.max(edge, Math.min(top, window.innerHeight - bounds.height - edge))
    bubble.style.translate = `${left}px ${top}px`
  }
}

function sameTooltipContent(previous: ChartTooltipContext | null, next: ChartTooltipContext | null): boolean {
  if (!previous || !next) return previous === next
  if (previous.index !== next.index || previous.entries.length !== next.entries.length) return false
  return previous.entries.every((entry, index) => entry.seriesIndex === next.entries[index]?.seriesIndex && entry.formatted === next.entries[index]?.formatted)
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-chart-tooltip': ChartTooltip
  }
}
