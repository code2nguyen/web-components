// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders charts to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/**
 * Butterfly charts with their two series declared as children and no `data`: loading, empty and in error. The server
 * cannot see the children, so it must not conclude the chart has too few series.
 */
export async function renderCharts(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/butterfly-chart')
  await import('../src/heatmap-chart')
  await import('../src/sparkline')
  await import('../src/bullet-chart')
  await import('../src/histogram-chart')
  await import('../src/chart-series')
  const series = html`<c2-chart-series field="men" label="Men"></c2-chart-series><c2-chart-series field="women" label="Women"></c2-chart-series>`
  return collectResultSync(
    render(html`
      <c2-butterfly-chart id="loading" label-field="age" loading>${series}<span slot="loading">Fetching the figures…</span></c2-butterfly-chart>
      <c2-butterfly-chart id="empty" label-field="age">${series}<span slot="empty">Nothing recorded yet.</span></c2-butterfly-chart>
      <c2-butterfly-chart id="invalid" label-field="age"><c2-chart-series field="men" label="Men"></c2-chart-series></c2-butterfly-chart>
      <c2-heatmap-chart
        id="heatmap"
        style="--c2-chart__scale-start--color: rgb(1, 2, 3); --c2-chart__scale-end--color: rgb(250, 240, 230)"
        x-field="x"
        y-field="y"
        value-field="v"
        data='[{"x":"a","y":"p","v":1},{"x":"b","y":"p","v":9}]'
      ></c2-heatmap-chart>
      <p>Revenue <c2-sparkline id="spark" data="[3,5,4,8]" style="--c2-chart--width: 40px"></c2-sparkline></p>
      <c2-sparkline id="button" data="[3,5,4,8]" style="--c2-chart--width: 200px"
        ><span slot="actions" style="display: block; width: 80px; height: 32px">Export</span></c2-sparkline
      >
      <c2-histogram-chart id="single" value-field="v" data='[{"v":1},{"v":2},{"v":2}]'
        ><span slot="actions" style="display: block; height: 32px">Export</span></c2-histogram-chart
      >
      <c2-bullet-chart id="filled" value-field="v" data='[{"v":1}]'><span slot="actions" style="display: block; height: 32px">Export</span></c2-bullet-chart>
      <c2-heatmap-chart id="bare" legend="none" x-field="x" y-field="y" value-field="v" data='[{"x":"a","y":"p","v":1}]'></c2-heatmap-chart>
    `),
  )
}
