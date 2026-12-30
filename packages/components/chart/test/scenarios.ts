/**
 * Scenario page for the chart suite.
 *
 * Charts load their engine through a dynamic `import()`, so `updateComplete` resolves long before
 * anything is drawn. Every scenario therefore waits for each chart's `chart-ready` before flagging the
 * page, and the specs additionally assert `:state(ready)` on the element itself.
 *
 * The page also counts engine calls, which is what lets the perf spec assert the init/update split
 * without measuring wall-clock time.
 */
import './translations'
import '../src/line-chart'
import '../src/area-chart'
import '../src/bar-chart'
import '../src/sparkline'
import '../src/pie-chart'
import '../src/gauge-chart'
import '../src/radar-chart'
import '../src/pyramid-chart'
import '../src/butterfly-chart'
import '../src/scatter-chart'
import '../src/bubble-chart'
import '../src/candlestick-chart'
import '../src/overlap-chart'
import * as overlapLayout from '../src/overlap-layout'
import '../src/chord-chart'
import '../src/sankey-chart'
import '../src/treemap-chart'
import '../src/waterfall-chart'
import '../src/radial-bar-chart'
import '../src/histogram-chart'
import '../src/chart-series'
import '../src/chart-legend'
import '../src/chart-tooltip'
import type { ChartAdapter, ChartAdapterEvents } from '../src/chart-adapter'
import type { ChartBase } from '../src/chart-base'

import type { EngineCounts } from './scenario-api'

const counts: EngineCounts = { created: 0, setData: 0, setOptions: 0, resize: 0 }
let adapterEvents: ChartAdapterEvents | undefined

/**
 * Wraps the adapter an element creates so every engine call is counted. Patching the prototype keeps the
 * production code free of test hooks.
 */
function instrument(element: ChartBase): void {
  const target = element as unknown as { createAdapter(): Promise<ChartAdapter> }
  const original = target.createAdapter.bind(target)
  target.createAdapter = async () => {
    const adapter = await original()
    counts.created += 1
    const create = adapter.create.bind(adapter)
    adapter.create = (host, options, data, events) => {
      adapterEvents = events
      return create(host, options, data, events)
    }
    const setData = adapter.setData.bind(adapter)
    adapter.setData = (data) => {
      counts.setData += 1
      setData(data)
    }
    const setOptions = adapter.setOptions.bind(adapter)
    adapter.setOptions = (options, mode) => {
      counts.setOptions += 1
      setOptions(options, mode)
    }
    const resize = adapter.resize.bind(adapter)
    adapter.resize = (width, height) => {
      counts.resize += 1
      resize(width, height)
    }
    return adapter
  }
}

function series(count: number, length: number): Record<string, number>[] {
  return Array.from({ length }, (_, index) => {
    const row: Record<string, number> = { t: index }
    for (let s = 0; s < count; s += 1) row[`s${s}`] = Math.sin((index + s * 10) / 8) * 50 + 60 + s * 12
    return row
  })
}

const main = document.querySelector('main') as HTMLElement
const params = new URLSearchParams(location.search)
const scenario = params.get('scenario') ?? 'default'

/** Resolves once every chart on the page has drawn, or immediately when there are none. */
function whenDrawn(elements: Element[]): Promise<unknown> {
  return Promise.all(
    elements.map(
      (element) =>
        new Promise<void>((resolve) => {
          if (element.matches(':state(ready)')) return resolve()
          element.addEventListener('chart-ready', () => resolve(), { once: true })
          // An empty, loading or error chart never draws; it is still a finished scenario.
          element.addEventListener('chart-error', () => resolve(), { once: true })
          setTimeout(resolve, 3000)
        }),
    ),
  )
}

function build(): void {
  switch (scenario) {
    case 'two-series':
      main.innerHTML = `
        <c2-line-chart id="chart" x-field="t" legend="bottom">
          <c2-chart-series field="s0" label="First"></c2-chart-series>
          <c2-chart-series field="s1" label="Second"></c2-chart-series>
        </c2-line-chart>`
      break
    case 'linked-chrome':
      main.innerHTML = `
        <c2-line-chart id="linked-chart" x-field="t">
          <c2-chart-series field="s0" label="First"></c2-chart-series>
          <c2-chart-series field="s1" label="Second"></c2-chart-series>
        </c2-line-chart>
        <c2-chart-legend for="linked-chart"></c2-chart-legend>
        <c2-chart-tooltip for="linked-chart" position="inline"></c2-chart-tooltip>`
      break
    case 'empty':
      main.innerHTML = `<c2-line-chart id="chart" data="[]"></c2-line-chart>`
      break
    case 'loading':
      main.innerHTML = `<c2-line-chart id="chart" loading></c2-line-chart>`
      break
    case 'states-fr':
      main.innerHTML = `<div lang="fr"><c2-line-chart id="chart" data="[]"></c2-line-chart><c2-bar-chart id="loading-chart" loading></c2-bar-chart></div>`
      break
    case 'error':
      main.innerHTML = `<c2-line-chart id="chart" error="Metrics unavailable"></c2-line-chart>`
      break
    case 'slots':
      main.innerHTML = `
        <c2-line-chart id="chart" x-field="t" legend="bottom">
          <c2-chart-series field="s0" label="First"></c2-chart-series>
          <span slot="empty">Nothing here</span>
          <div slot="actions"><button type="button">Export</button></div>
        </c2-line-chart>`
      break
    case 'sparkline':
      main.innerHTML = `<c2-sparkline id="chart" data="[1, 4, 2, 8, 5, 12]"></c2-sparkline>`
      break
    case 'bar':
      main.innerHTML = `
        <c2-bar-chart id="chart" label-field="team" x-type="category">
          <c2-chart-series field="shipped" label="Shipped"></c2-chart-series>
        </c2-bar-chart>`
      break
    case 'rounded-bar':
      main.innerHTML = `
        <c2-bar-chart id="chart" style="--c2-chart__bar--border-radius:0.5" label-field="team" x-type="category">
          <c2-chart-series field="shipped" label="Shipped"></c2-chart-series>
        </c2-bar-chart>`
      break
    case 'grouped-bars':
      // The first series is smaller than the second in every band: if the two were drawn on the same x
      // rather than side by side, the second would cover the first completely and its colour would vanish.
      main.innerHTML = `
        <c2-bar-chart id="chart" label-field="quarter" x-type="category" legend="none">
          <c2-chart-series field="small" label="Small" color="#0000ff"></c2-chart-series>
          <c2-chart-series field="large" label="Large" color="#ff0000"></c2-chart-series>
        </c2-bar-chart>`
      break
    case 'stacked-bars':
    case 'percent-bars':
    case 'horizontal-bars':
    case 'horizontal-grouped-bars':
    case 'labelled-bars':
    case 'labelled-stacked-bars': {
      const attributes = {
        'stacked-bars': 'stack="normal"',
        'percent-bars': 'stack="percent"',
        'horizontal-bars': 'stack="normal" orientation="horizontal"',
        'horizontal-grouped-bars': 'orientation="horizontal"',
        'labelled-bars': 'value-labels',
        'labelled-stacked-bars': 'stack="normal" value-labels',
      }[scenario]
      main.innerHTML = `
        <c2-bar-chart id="chart" label-field="quarter" x-type="category" legend="none" animation="none" ${attributes}>
          <c2-chart-series field="small" label="Small" color="#0000ff"></c2-chart-series>
          <c2-chart-series field="large" label="Large" color="#ff0000"></c2-chart-series>
        </c2-bar-chart>`
      break
    }
    case 'combo':
    case 'combo-right':
    case 'combo-stacked':
    case 'combo-percent':
    case 'combo-horizontal':
    case 'combo-grouped':
    case 'combo-area': {
      // `over` is higher than either bar and lower than the two of them stacked, but for the last row.
      const attributes: Record<string, string> = {
        'combo-stacked': 'stack="normal"',
        'combo-percent': 'stack="percent"',
        'combo-horizontal': 'orientation="horizontal" value-labels',
      }
      const line = {
        'combo-right': '<c2-chart-series field="rate" label="Rate" type="line" axis="right" color="#00ff00"></c2-chart-series>',
        'combo-area': '<c2-chart-series field="over" label="Over" type="area" color="#00ff00"></c2-chart-series>',
      }[scenario as string]
      main.innerHTML = `
        <c2-bar-chart id="chart" label-field="quarter" x-type="category" legend="none" animation="none" ${attributes[scenario] ?? ''}>
          <c2-chart-series field="small" label="Small" color="#0000ff"></c2-chart-series>
          ${scenario === 'combo' || scenario === 'combo-right' || scenario === 'combo-horizontal' ? '' : '<c2-chart-series field="large" label="Large" color="#ff0000"></c2-chart-series>'}
          ${line ?? '<c2-chart-series field="over" label="Over" type="line" line-width="4" color="#00ff00"></c2-chart-series>'}
        </c2-bar-chart>`
      break
    }
    case 'mixed-lines':
      main.innerHTML = `
        <c2-line-chart id="chart" x-field="t" legend="none" animation="none">
          <c2-chart-series field="s0" label="First" color="#0000ff" type="area"></c2-chart-series>
          <c2-chart-series field="s1" label="Second" color="#ff0000"></c2-chart-series>
        </c2-line-chart>`
      break
    case 'mixed-areas':
      main.innerHTML = `
        <c2-area-chart id="chart" x-field="t" legend="none" animation="none">
          <c2-chart-series field="s0" label="First" color="#0000ff"></c2-chart-series>
          <c2-chart-series field="s1" label="Second" color="#ff0000" type="line"></c2-chart-series>
        </c2-area-chart>`
      break
    case 'dual-axis':
      // Two quantities three orders of magnitude apart: on one scale the small one is a flat line.
      main.innerHTML = `
        <c2-line-chart id="chart" x-field="t" legend="none">
          <c2-chart-series field="revenue" label="Revenue"></c2-chart-series>
          <c2-chart-series field="rate" label="Rate" axis="right"></c2-chart-series>
        </c2-line-chart>`
      break
    case 'wide-values':
      main.innerHTML = `<c2-line-chart id="chart" x-field="t" legend="none" animation="none"><c2-chart-series field="balance"></c2-chart-series></c2-line-chart>`
      break
    case 'intraday':
      main.innerHTML = `<c2-line-chart id="chart" x-type="time" x-field="at" legend="none"><c2-chart-series field="v"></c2-chart-series></c2-line-chart>`
      break
    case 'pie':
      main.innerHTML = `
        <c2-pie-chart id="chart" label-field="channel" inner-radius="0.5" labels="outside" label-content="percent">
          <c2-chart-series field="revenue"></c2-chart-series>
        </c2-pie-chart>`
      break
    case 'gauge':
      main.innerHTML = `
        <c2-gauge-chart id="chart" label-field="metric" max="100" pointer="none" marks="none" precision="1" value-suffix="%">
          <c2-chart-series field="value" label="Attainment"></c2-chart-series>
        </c2-gauge-chart>`
      break
    case 'radar':
      main.innerHTML = `
        <c2-radar-chart id="chart" label-field="metric" max="100" shape="circle" points="none">
          <c2-chart-series field="current" label="Current"></c2-chart-series>
          <c2-chart-series field="target" label="Target"></c2-chart-series>
        </c2-radar-chart>`
      break
    case 'butterfly':
      main.innerHTML = `
        <c2-butterfly-chart id="chart" label-field="age">
          <c2-chart-series field="men" label="Men"></c2-chart-series>
          <c2-chart-series field="women" label="Women"></c2-chart-series>
        </c2-butterfly-chart>`
      break
    case 'pyramid':
      main.innerHTML = `
        <c2-pyramid-chart id="chart" label-field="plan">
          <c2-chart-series field="accounts" label="Accounts"></c2-chart-series>
        </c2-pyramid-chart>`
      break
    case 'scatter':
      main.innerHTML = `
        <c2-scatter-chart id="chart" x-field="risk" symbol-size="14">
          <c2-chart-series field="return" label="Portfolio"></c2-chart-series>
        </c2-scatter-chart>`
      break
    case 'candlestick':
      main.innerHTML = `<c2-candlestick-chart id="chart" label-field="date"></c2-candlestick-chart>`
      break
    case 'overlap':
    case 'overlap-uniform':
    case 'overlap-selectable':
    case 'overlap-select-set':
      main.innerHTML = `
        <c2-overlap-chart id="chart" set-labels="around" ${scenario === 'overlap-uniform' ? 'layout="uniform" labels="percent"' : ''} ${scenario === 'overlap-selectable' ? 'selectable' : ''} ${scenario === 'overlap-select-set' ? 'selectable selection="set"' : ''}>
          <c2-chart-series field="web" label="Web app"></c2-chart-series>
          <c2-chart-series field="mobile" label="Mobile app"></c2-chart-series>
          <c2-chart-series field="api" label="Public API"></c2-chart-series>
        </c2-overlap-chart>`
      break
    case 'overlap-too-many':
      main.innerHTML = `
        <c2-overlap-chart id="chart">
          <c2-chart-series field="a"></c2-chart-series>
          <c2-chart-series field="b"></c2-chart-series>
          <c2-chart-series field="c"></c2-chart-series>
          <c2-chart-series field="d"></c2-chart-series>
        </c2-overlap-chart>`
      break
    case 'chord':
      main.innerHTML = `<c2-chord-chart id="chart" source-field="from" target-field="to" value-field="amount"></c2-chord-chart>`
      break
    case 'chord-bipartite':
      main.innerHTML = `<c2-chord-chart id="chart" layout="bipartite" legend="bottom" legend-action="toggle"></c2-chord-chart>`
      break
    case 'sankey':
      main.innerHTML = `<c2-sankey-chart id="chart" source-field="from" target-field="to" value-field="amount"></c2-sankey-chart>`
      break
    case 'waterfall':
      main.innerHTML = `<c2-waterfall-chart id="chart" label-field="item" total-field="total" total-label="Net income"><c2-chart-series field="amount" label="Amount"></c2-chart-series></c2-waterfall-chart>`
      break
    case 'radial':
      main.innerHTML = `<c2-radial-bar-chart id="chart" label-field="ring" max-field="goal" color-field="color" value-suffix=" kcal" style="width: 320px; height: 320px"><c2-chart-series field="value" label="Today"></c2-chart-series><strong slot="center" id="total">420</strong></c2-radial-bar-chart>`
      break
    case 'radial-dial':
      main.innerHTML = `<c2-radial-bar-chart id="chart" label-field="category" max="500" sweep="270" labels="none" legend="bottom" legend-action="toggle" style="width: 320px; height: 360px"><c2-chart-series field="spent" label="Spent"></c2-chart-series></c2-radial-bar-chart>`
      break
    case 'treemap':
      main.innerHTML = `<c2-treemap-chart id="chart" label-field="ticker" group-field="sector"><c2-chart-series field="cap" label="Market cap"></c2-chart-series></c2-treemap-chart>`
      break
    case 'treemap-color':
      main.innerHTML = `<c2-treemap-chart id="chart" label-field="ticker" group-field="sector" color-field="change" color-label="Change" color-suffix="%" label-content="name-value"><c2-chart-series field="cap" label="Market cap"></c2-chart-series></c2-treemap-chart>`
      break
    case 'family':
      main.innerHTML = `
        <c2-line-chart style="--c2-chart--color:rgb(1,2,3)" x-field="t"><c2-chart-series field="s0"></c2-chart-series></c2-line-chart>
        <c2-area-chart x-field="t"><c2-chart-series field="s0"></c2-chart-series></c2-area-chart>
        <c2-bar-chart x-field="t"><c2-chart-series field="s0"></c2-chart-series></c2-bar-chart>
        <c2-sparkline></c2-sparkline>
        <c2-pie-chart label-field="t"><c2-chart-series field="s0"></c2-chart-series></c2-pie-chart>
        <c2-gauge-chart label-field="t"><c2-chart-series field="s0"></c2-chart-series></c2-gauge-chart>
        <c2-radar-chart label-field="t"><c2-chart-series field="s0"></c2-chart-series></c2-radar-chart>
        <c2-pyramid-chart label-field="t"><c2-chart-series field="s0"></c2-chart-series></c2-pyramid-chart>
        <c2-scatter-chart x-field="t"><c2-chart-series field="s0"></c2-chart-series></c2-scatter-chart>
        <c2-candlestick-chart label-field="t"></c2-candlestick-chart>`
      break
    case 'inferred':
      // No series children at all: the chart must work out what to plot from the rows themselves.
      main.innerHTML = `<c2-line-chart id="chart" x-field="month"></c2-line-chart>`
      break
    case 'grid':
      // The scenario page loads no theme, so the grid colour is set here: without one the lines paint nothing
      // and the test could not tell `grid="y"` from `grid="none"`.
      main.innerHTML = `
        <c2-line-chart id="chart" style="--c2-chart__grid--color:#ff0000" x-field="month" legend="none">
          <c2-chart-series field="revenue"></c2-chart-series>
        </c2-line-chart>`
      break
    case 'stepped':
      // The path builder has to be in place for the very first frame, or this draws as a plain line.
      main.innerHTML = `
        <c2-line-chart id="chart" x-field="month" curve="step" legend="none">
          <c2-chart-series field="revenue" label="Revenue"></c2-chart-series>
        </c2-line-chart>`
      break
    case 'wrapped':
      // Mimics the docs site, where every element of an example is its own Astro island, so each
      // definition reaches the chart wrapped in one or more hosts rather than as a direct child.
      main.innerHTML = `
        <c2-line-chart id="chart" x-field="month" legend="bottom">
          <astro-island><c2-chart-series field="revenue" label="Revenue"></c2-chart-series></astro-island>
          <astro-island><c2-chart-series field="cost" label="Cost"></c2-chart-series></astro-island>
        </c2-line-chart>`
      break
    case 'centred':
      // The docs site centres every example in a flex frame, which makes the chart a flex item. The plot
      // is absolutely positioned and contributes no intrinsic width, so a chart that does not claim one
      // collapses to its legend — and with no legend, to nothing at all.
      main.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;width:900px">
          <c2-line-chart id="chart" x-field="month" legend="none"></c2-line-chart>
        </div>`
      break
    case 'deferred-layout':
      // Mirrors an island inside a responsive app shell: the chart connects while its container has no width,
      // then becomes measurable after the surrounding layout settles.
      main.innerHTML = `
        <div id="deferred-layout" style="width:0">
          <c2-line-chart id="chart" x-field="month" legend="none"></c2-line-chart>
        </div>`
      break
    case 'perf':
      main.innerHTML = `
        <c2-line-chart id="chart" x-field="t">
          <c2-chart-series field="s0"></c2-chart-series>
        </c2-line-chart>`
      break
    default:
      main.innerHTML = `
        <c2-line-chart id="chart" x-field="t">
          <c2-chart-series field="s0" label="First"></c2-chart-series>
        </c2-line-chart>`
  }

  const chart = main.querySelector(
    'c2-line-chart, c2-area-chart, c2-bar-chart, c2-sparkline, c2-pie-chart, c2-gauge-chart, c2-radar-chart, c2-pyramid-chart, c2-butterfly-chart, c2-scatter-chart, c2-candlestick-chart, c2-overlap-chart, c2-chord-chart, c2-sankey-chart, c2-waterfall-chart, c2-treemap-chart, c2-radial-bar-chart, c2-bullet-chart, c2-boxplot-chart, c2-sunburst-chart',
  ) as ChartBase | null
  if (!chart) return
  instrument(chart as unknown as ChartBase)

  if (scenario === 'bar' || scenario === 'rounded-bar') {
    chart.data = [
      { team: 'Core', shipped: 18 },
      { team: 'Web', shipped: 24 },
      { team: 'Infra', shipped: 11 },
    ]
  } else if (scenario === 'pie') {
    chart.data = [
      { channel: 'Direct', revenue: 4200 },
      { channel: 'Search', revenue: 3100 },
      { channel: 'Social', revenue: 1800 },
    ]
  } else if (scenario.startsWith('overlap')) {
    chart.data = [
      { sets: ['web'], size: 18420 },
      { sets: ['mobile'], size: 12960 },
      { sets: ['api'], size: 4310 },
      { sets: ['web', 'mobile'], size: 6880 },
      { sets: ['web', 'api'], size: 2150 },
      { sets: ['mobile', 'api'], size: 1020 },
      { sets: ['web', 'mobile', 'api'], size: 740 },
    ]
  } else if (scenario === 'chord') {
    chart.data = [
      { from: 'EUR', to: 'USD', amount: 40 },
      { from: 'USD', to: 'EUR', amount: 30 },
      { from: 'EUR', to: 'GBP', amount: 20 },
      { from: 'GBP', to: 'USD', amount: 10 },
      // A second row for the same pair is summed, and rows that cannot be a ribbon are left out.
      { from: 'EUR', to: 'USD', amount: 2 },
      { from: 'GBP', to: 'GBP', amount: 5 },
      { from: 'USD', to: 'JPY', amount: 0 },
      { from: 'JPY', amount: 3 },
    ]
  } else if (scenario === 'chord-bipartite') {
    chart.data = [
      { source: 'Q1', target: 'France', value: 3 },
      { source: 'Q1', target: 'Japan', value: 1 },
      { source: 'Q2', target: 'France', value: 2 },
      { source: 'Q2', target: 'Canada', value: 4 },
      { source: 'Q3', target: 'Japan', value: 5 },
    ]
  } else if (scenario === 'sankey') {
    chart.data = [
      { from: 'Subscriptions', to: 'Revenue', amount: 840 },
      { from: 'Services', to: 'Revenue', amount: 160 },
      { from: 'Revenue', to: 'Gross profit', amount: 690 },
      { from: 'Revenue', to: 'Cost of revenue', amount: 290 },
      { from: 'Gross profit', to: 'Operating expenses', amount: 520 },
      { from: 'Gross profit', to: 'Net profit', amount: 170 },
      { from: 'Operating expenses', to: 'R&D', amount: 280 },
      { from: 'Operating expenses', to: 'Sales', amount: 240 },
      // A second row for the same pair is summed, and rows that cannot be a link are left out.
      { from: 'Revenue', to: 'Cost of revenue', amount: 20 },
      { from: 'Services', to: 'Revenue', amount: 0 },
      { from: 'Tax', amount: 3 },
    ]
  } else if (scenario === 'radial') {
    chart.data = [
      { ring: 'Move', value: 420, goal: 600, color: '#fa114f' },
      { ring: 'Exercise', value: 24, goal: 30, color: '#92e82a' },
      // Past the goal: a full ring and a second lap.
      { ring: 'Stand', value: 15.6, goal: 12, color: '#1eeaef' },
    ]
  } else if (scenario === 'radial-dial') {
    chart.data = [
      { category: 'Housing', spent: 460 },
      { category: 'Food', spent: 320 },
      { category: 'Transport', spent: 120 },
      { category: 'Leisure', spent: null },
    ]
  } else if (scenario === 'waterfall') {
    chart.data = [
      // A total row with a value opens the bridge at that level.
      { item: 'Revenue', amount: 420, total: true },
      { item: 'Cost of sales', amount: -180 },
      { item: 'Services', amount: 35 },
      { item: 'Gross profit', total: true },
      { item: 'Operating expenses', amount: -95 },
      // A row with no value changes nothing and draws no bar.
      { item: 'Pending', amount: null },
      { item: 'Tax', amount: -40 },
    ]
  } else if (scenario === 'treemap' || scenario === 'treemap-color') {
    chart.data = [
      { sector: 'Technology', ticker: 'AAPL', cap: 3400, change: 1.2 },
      { sector: 'Technology', ticker: 'MSFT', cap: 3100, change: -0.4 },
      { sector: 'Technology', ticker: 'NVDA', cap: 2900, change: 3.1 },
      { sector: 'Energy', ticker: 'XOM', cap: 480, change: -1.5 },
      { sector: 'Energy', ticker: 'CVX', cap: 300, change: 0 },
      { sector: 'Health', ticker: 'LLY', cap: 700, change: 0.6 },
      // No positive size: left out.
      { sector: 'Health', ticker: 'ZERO', cap: 0, change: 2 },
    ]
  } else if (scenario === 'gauge') {
    chart.data = [{ metric: 'Target', value: 78 }]
  } else if (scenario === 'butterfly') {
    chart.data = [
      { age: '60+', men: 1960, women: 2610 },
      { age: '40–59', men: 2480, women: 2530 },
      { age: '20–39', men: 2950, women: 2880 },
      { age: '0–19', men: 2410, women: 2295 },
    ]
  } else if (scenario === 'pyramid') {
    chart.data = [
      { plan: 'Starter', accounts: 4870 },
      { plan: 'Enterprise', accounts: 42 },
      { plan: 'Team', accounts: 1260 },
      { plan: 'Business', accounts: 318 },
    ]
  } else if (scenario === 'radar') {
    chart.data = [
      { metric: 'Quality', current: 82, target: 90 },
      { metric: 'Speed', current: 74, target: 85 },
      { metric: 'Reliability', current: 91, target: 88 },
      { metric: 'Efficiency', current: 68, target: 80 },
      { metric: 'Coverage', current: 77, target: 84 },
    ]
  } else if (scenario === 'scatter') {
    chart.data = [
      { risk: 8, return: 6.2 },
      { risk: 12, return: 9.1 },
      { risk: 18, return: 11.8 },
      { risk: 23, return: 8.7 },
    ]
  } else if (scenario === 'candlestick') {
    chart.data = [
      { date: 'Mon', open: 182, close: 187, low: 180, high: 189 },
      { date: 'Tue', open: 187, close: 184, low: 182, high: 190 },
      { date: 'Wed', open: 184, close: 191, low: 183, high: 193 },
      { date: 'Thu', open: 191, close: 188, low: 186, high: 194 },
    ]
  } else if (scenario === 'dual-axis') {
    chart.data = [
      { t: 1, revenue: 1200, rate: 3.1 },
      { t: 2, revenue: 1450, rate: 3.4 },
      { t: 3, revenue: 1310, rate: 2.9 },
    ]
  } else if (scenario === 'wide-values') {
    chart.data = [
      { t: 1, balance: 1_480_000 },
      { t: 2, balance: 1_520_000 },
      { t: 3, balance: 1_505_000 },
    ]
  } else if (scenario === 'intraday') {
    const base = Date.UTC(2024, 0, 1, 9)
    chart.data = Array.from({ length: 6 }, (_, index) => ({ at: base + index * 900_000, v: 10 + index }))
  } else if (scenario.startsWith('combo')) {
    chart.data = [
      { quarter: 'Q1', small: 20, large: 80, over: 90, rate: 0.52 },
      { quarter: 'Q2', small: 25, large: 90, over: 100, rate: 0.55 },
      { quarter: 'Q3', small: 15, large: 70, over: 160, rate: 0.58 },
    ]
  } else if (scenario === 'grouped-bars' || scenario.endsWith('-bars')) {
    chart.data = [
      { quarter: 'Q1', small: 20, large: 80 },
      { quarter: 'Q2', small: 25, large: 90 },
      { quarter: 'Q3', small: 15, large: 70 },
    ]
  } else if (scenario === 'grid' || scenario === 'stepped') {
    chart.data = [
      { month: 1, revenue: 20 },
      { month: 2, revenue: 60 },
      { month: 3, revenue: 40 },
    ]
  } else if (scenario === 'inferred' || scenario === 'wrapped' || scenario === 'centred' || scenario === 'deferred-layout') {
    chart.data = [
      { month: 1, revenue: 128, cost: 74 },
      { month: 2, revenue: 141, cost: 79 },
      { month: 3, revenue: 132, cost: 81 },
    ]
  } else if (scenario === 'perf') {
    chart.data = series(1, 100)
  } else if (scenario === 'family') {
    for (const element of main.querySelectorAll<ChartBase>(
      'c2-line-chart, c2-area-chart, c2-bar-chart, c2-pie-chart, c2-gauge-chart, c2-radar-chart, c2-pyramid-chart, c2-scatter-chart',
    )) {
      element.data = series(1, 4)
    }
    const sparkline = main.querySelector<ChartBase>('c2-sparkline')
    if (sparkline) sparkline.data = [4, 7, 5, 9]
    const candlestick = main.querySelector<ChartBase>('c2-candlestick-chart')
    if (candlestick) {
      candlestick.data = [
        { t: 'A', open: 1, close: 2, low: 0, high: 3 },
        { t: 'B', open: 2, close: 1, low: 0, high: 3 },
      ]
    }
  } else if (!['empty', 'loading', 'error', 'sparkline', 'states-fr'].includes(scenario)) {
    chart.data = series(2, 40)
  }

  if (scenario === 'deferred-layout') {
    requestAnimationFrame(() => {
      const container = document.querySelector<HTMLElement>('#deferred-layout')
      if (container) container.style.width = '900px'
    })
  }

  window.chartScenario = {
    counts: () => ({ ...counts }),
    append: (count: number) => {
      for (let index = 0; index < count; index += 1) {
        chart.appendPoint(1000 + index, [Math.random() * 100, Math.random() * 100])
      }
    },
    setData: (points: number) => {
      chart.data = series(1, points)
    },
    hover: (detail) => adapterEvents?.hover(detail),
    element: () => chart,
    overlapLayout,
  }
}

build()

void whenDrawn(
  Array.from(
    main.querySelectorAll(
      'c2-line-chart, c2-area-chart, c2-bar-chart, c2-sparkline, c2-pie-chart, c2-gauge-chart, c2-pyramid-chart, c2-butterfly-chart, c2-scatter-chart, c2-candlestick-chart, c2-overlap-chart, c2-chord-chart, c2-sankey-chart, c2-waterfall-chart, c2-treemap-chart, c2-radial-bar-chart, c2-bullet-chart, c2-boxplot-chart, c2-sunburst-chart',
    ),
  ),
).then(() => {
  main.dataset.ready = 'true'
  document.documentElement.dataset.modulesReady = 'true'
})
