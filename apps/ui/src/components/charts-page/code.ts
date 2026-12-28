import { line, type Line } from '../../utils/example-lines'

/**
 * The code beside the live example of the Charts page. It has to produce the example: `test/charts-page.spec.ts` runs what
 * the page shows. What another chart, or a switch, changes is marked.
 */
export const TYPES = { line: 'Line', area: 'Area', bar: 'Bar' } as const
export type ChartType = keyof typeof TYPES
export interface Choice {
  type: ChartType
  legend: boolean
  live: boolean
}
export const FIRST: Choice = { type: 'line', legend: true, live: false }

export const INSTALL = 'npm install @c2n/components uplot'

export function codeOf({ type, legend, live }: Choice): Line[] {
  const tag = `c2-${type}-chart`
  const other = type !== FIRST.type
  // Bars start at zero on their own: their length is the value.
  const attributes = ['label-field="month"', type !== 'bar' && 'y-min="0"', !legend && 'legend="none"'].filter(Boolean).join(' ')
  return [
    line(`<${tag} ${attributes}>`, other || !legend),
    line('  <c2-chart-series field="revenue" label="Revenue"></c2-chart-series>'),
    line('  <c2-chart-series field="costs" label="Costs"></c2-chart-series>'),
    line(`</${tag}>`, other),
    line(''),
    line('<script type="module">'),
    line(`  import '@c2n/components/chart/${type}-chart'`, other),
    line(''),
    line(`  const chart = document.querySelector('${tag}')`, other),
    line("  // [{ month: 'Jan', revenue: 82, costs: 61 }, …]"),
    line("  chart.data = await fetch('/api/revenue').then((response) => response.json())"),
    ...(live ? [line(''), line("  new WebSocket('/api/revenue').onmessage = ({ data }) => chart.updateData(JSON.parse(data))", true)] : []),
    line('</script>'),
  ]
}
