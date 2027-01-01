import { property } from '@c2n/core/lit-helper.js'
import { numberFormat } from './chart-format.js'
import { ChartBase } from './chart-base.js'
import type { ChartAdapter, ChartBuildContext } from './chart-adapter.js'
import { createEchartsAdapter, type EchartsOptions } from './engines/echarts-adapter.js'
import type { EchartsFeature } from './engines/echarts-loader.js'
import type { ChartFrame } from './chart-types.js'
import type { ChartTheme } from './chart-theme.js'

/** Multiplies the opacity of every style block a series option can carry. */
export function dimSeries(option: Record<string, unknown>, opacity: number): Record<string, unknown> {
  const dimmed: Record<string, unknown> = { ...option }
  for (const key of ['itemStyle', 'lineStyle', 'areaStyle', 'label']) {
    const style = option[key] as { opacity?: number } | undefined
    if (key === 'areaStyle' && !style) continue
    dimmed[key] = { ...style, opacity: (style?.opacity ?? 1) * opacity }
  }
  return dimmed
}

/**
 * The ECharts half of the hierarchy. A concrete chart declares the engine modules it needs and how one
 * series is configured; everything else — theme, text styles, the disabled built-in tooltip and legend —
 * is settled here.
 *
 * Defines no tag and is never registered.
 */
export abstract class EchartsChartBase extends ChartBase {
  protected override readonly plotPixels = true

  /**
   * An axis tick in the chart locale, with every decimal the tick itself has: ECharts places ticks on round steps
   * (0.001, 1.0855, 2500), so their own digits are what tells neighbours apart; the tooltip's two fraction digits would
   * write 1.0850 and 1.0855 alike.
   */
  protected formatTick(tick: number): string {
    // An axis ECharts cannot settle may hand over NaN or Infinity: no digits to count.
    if (!Number.isFinite(tick)) return String(tick)
    // Rounded to 12 significant digits first, so float noise (0.30000000000000004) adds no digits; read from the
    // exponential form, so 1e-7 counts 7 decimals rather than none.
    const [mantissa, exponent] = Number(tick.toPrecision(12)).toExponential().split('e')
    const decimals = Math.max(0, (mantissa.split('.')[1] ?? '').length - Number(exponent))
    // Past what a fixed format can write (Intl stops at 20 decimals): scientific, rather than a row of zeros.
    const options: Intl.NumberFormatOptions = decimals > 20 ? { notation: 'scientific', maximumFractionDigits: 6 } : { maximumFractionDigits: decimals }
    return numberFormat(this.intlLocale, options).format(tick)
  }

  protected override readonly engineName = 'echarts' as const

  /** Which ECharts renderer to use. SVG prints and scales crisply; canvas is faster with many marks. */
  @property({ type: String }) renderer: 'canvas' | 'svg' = 'canvas'

  /** Whether engine updates wait for the next frame. See `createEchartsAdapter`; a chart turns it off only for a reason. */
  protected readonly lazyEngineUpdates: boolean = true

  /** The ECharts modules this chart type needs registered. Keeps the rest of the library unloaded. */
  protected abstract readonly features: readonly EchartsFeature[]

  /** The option object for one series. */
  protected abstract seriesOption(index: number, context: ChartBuildContext): Record<string, unknown>

  /** Grid and axes for a cartesian chart. The pie and gauge charts override this to contribute neither. */
  protected coordinateSystem(context: ChartBuildContext): Record<string, unknown> {
    const { theme } = context
    const axisLine = { lineStyle: { color: theme.gridColor } }
    const axisLabel = { color: theme.axisColor, fontSize: theme.axisFontSize }
    // ECharts writes a number tick its own way, in English whatever `locale` says: format it as the tooltip does.
    const valueLabel = { ...axisLabel, formatter: (tick: number) => this.formatTick(tick) }
    // ECharts draws split lines on a value or time x axis by default, in its own light grey: theme them too.
    const splitLine = { lineStyle: { color: theme.gridColor, width: theme.gridWidth } }
    const xType = this.xType === 'time' ? 'time' : this.xType === 'category' ? 'category' : 'value'
    return {
      grid: { left: 48, right: 16, top: 16, bottom: 32, containLabel: false },
      xAxis: {
        type: xType,
        axisLine,
        axisLabel: xType === 'value' ? valueLabel : axisLabel,
        splitLine,
        data: context.labels,
        minInterval: xType === 'time' && this.frame?.days ? 86_400_000 : 0,
      },
      yAxis: { type: 'value', axisLine, axisLabel: valueLabel, splitLine },
    }
  }

  /**
   * What the options say about the rows, for a chart that writes its own axes from them: their names, a scale. New rows go
   * to the engine without the options; when this has changed, the options go first. `undefined` for a chart whose engine
   * reads all of it from the data, but for a time axis of days.
   */
  protected optionsKey(): string | undefined {
    return this.xType === 'time' && this.frame?.days ? 'days' : undefined
  }

  /** The `optionsKey()` of the options the engine has. */
  #sentKey?: string

  protected override async createAdapter(): Promise<ChartAdapter> {
    // `legend` is always registered: hidden or not, `dispatchAction('legendUnSelect')` is the only public
    // way to toggle a series, so the component depends on the module even when it draws its own legend.
    const adapter = (await (this.drawsWith === 'native'
      ? import('./engines/native/graph.js').then(({ createGraphAdapter }) =>
          createGraphAdapter(this.features, this.renderer, this.lazyEngineUpdates, () => this.intlLocale),
        )
      : createEchartsAdapter([...this.features, 'legend'], this.renderer, this.lazyEngineUpdates))) as unknown as ChartAdapter
    return {
      ...adapter,
      setData: (data) => {
        if (this.optionsKey() !== this.#sentKey) (this.adapter ?? adapter).setOptions(this.buildOptions(this.buildContext()), 'merge')
        adapter.setData(data)
      },
    }
  }

  /**
   * On the built-in engine, with the font the page gives the chart by name. It writes in that font where ECharts falls back
   * to `sans-serif`, and a chart that fits its texts must measure them in the font they are drawn in.
   */
  protected override buildContext(): ChartBuildContext {
    const context = super.buildContext()
    const { theme } = context
    if (theme.fontFamily !== 'inherit' || this.drawsWith !== 'native') return context
    const fontFamily = getComputedStyle(this).fontFamily || 'sans-serif'
    // One object for as long as nothing changes: the charts keep what they computed for a theme by the object.
    if (this.#pageFont?.from !== theme || this.#pageFont.theme.fontFamily !== fontFamily) this.#pageFont = { from: theme, theme: { ...theme, fontFamily } }
    return { ...context, theme: this.#pageFont.theme }
  }

  #pageFont?: { from: ChartTheme; theme: ChartTheme }

  protected override projectData(frame: ChartFrame, context: ChartBuildContext): unknown {
    return this.frameBuilder.echartsView(frame, this.dataShape(context))
  }

  /** Cartesian charts want `[x, y]` pairs; the labelled ones want `{ name, value }`. */
  protected dataShape(_context: ChartBuildContext): 'pairs' | 'values' | 'named' {
    return 'pairs'
  }

  protected override buildOptions(context: ChartBuildContext): unknown {
    this.#sentKey = this.optionsKey()
    const { theme, series } = context
    const animate = this.animation === 'auto' && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const options: EchartsOptions = {
      // A time axis of days has their midnights, and not the reader's.
      useUTC: !!this.frame?.days,
      animation: animate,
      animationDuration: animate ? 500 : 0,
      animationDurationUpdate: 0,
      animationEasing: 'cubicOut',
      color: theme.palette,
      textStyle: {
        fontFamily: theme.fontFamily === 'inherit' ? undefined : theme.fontFamily,
        fontSize: theme.fontSize,
        color: theme.color,
      },
      // The tooltip key is omitted rather than disabled: naming a component at all makes ECharts require
      // its module, and the component draws its own tooltip in the shadow DOM. `legend` stays because
      // `dispatchAction('legendUnSelect')` is the only public way to toggle a series, so we register it.
      legend: { show: false },
      ...this.coordinateSystem(context),
      series: series.map((item, index) => {
        const option: Record<string, unknown> = { name: item.label ?? item.field, ...this.seriesOption(index, context) }
        // A highlighted series comes forward (drawn on top, a heavier line) and the others fade back.
        if (context.highlighted < 0) return option
        if (index !== context.highlighted) return dimSeries(option, theme.dimmedOpacity)
        const lineStyle = option.lineStyle as { width?: number } | undefined
        return { ...option, z: 3, lineStyle: { ...lineStyle, width: (lineStyle?.width ?? theme.lineWidth) + 1 } }
      }),
    }
    return options
  }
}
