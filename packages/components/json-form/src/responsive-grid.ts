import { noChange } from 'lit'
import { AsyncDirective, directive, type ElementPart } from 'lit/async-directive.js'
import type { UiOptions, UiGridSizes } from './types'

function positive(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : fallback
}

/** Missing tiers inherit from the next narrower layout. */
export function sizes(value: UiGridSizes) {
  const small = positive(value.small, 1)
  const medium = positive(value.medium, small)
  return { small, medium, large: positive(value.large, medium) }
}

// Each nested grid measures its own content box. Only CSS changes on resize, so editing,
// selection, touched fields and the validation lifecycle are independent of layout.
class ResponsiveGrid extends AsyncDirective {
  private grid?: HTMLElement
  private observer?: ResizeObserver
  private options?: UiOptions
  private width?: number
  private frame = 0

  override render(_options: UiOptions) {
    return noChange
  }

  override update(part: ElementPart, [options]: [UiOptions]) {
    if (this.options === options) return noChange
    this.options = options
    this.grid = part.element as HTMLElement
    if (this.isConnected && !this.observer) this.observe()
    if (this.width !== undefined) this.layout(this.width)
    return noChange
  }

  private observe() {
    this.observer = new ResizeObserver(([entry]) => {
      // Changing the track count also changes the observed height. Write outside
      // the observer delivery cycle and ignore height-only notifications.
      if (this.width === entry.contentRect.width) return
      this.width = entry.contentRect.width
      cancelAnimationFrame(this.frame)
      this.frame = requestAnimationFrame(() => this.layout(entry.contentRect.width))
    })
    this.observer.observe(this.grid!)
  }

  private layout(width: number) {
    const grid = this.grid!
    const { columns, breakpoints, minColumnWidth } = this.options!
    const medium = positive(breakpoints?.medium, 400)
    const large = Math.max(medium, positive(breakpoints?.large, 640))
    const tier = width >= large ? 'large' : width >= medium ? 'medium' : 'small'
    let count = sizes(columns as UiGridSizes)[tier]
    const min = positive(minColumnWidth, 0)
    if (min) {
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 0
      count = Math.min(count, Math.max(1, Math.floor((width + gap) / (min + gap))))
    }
    if (grid.dataset.size !== tier) grid.dataset.size = tier
    if (grid.style.getPropertyValue('--_tracks') !== String(count)) grid.style.setProperty('--_tracks', String(count))
  }

  protected override disconnected() {
    this.observer?.disconnect()
    this.observer = undefined
    cancelAnimationFrame(this.frame)
    this.width = undefined
    this.grid?.style.removeProperty('--_tracks')
    this.grid?.removeAttribute('data-size')
  }

  protected override reconnected() {
    this.observe()
  }
}

export const responsiveGrid = directive(ResponsiveGrid)
