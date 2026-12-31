import { html } from 'lit'
import type { Flow, FlowNode } from '@c2n/components/flow'
import { withKeyIcons } from './flow-schema-icons'

/**
 * Makes the flow examples live. `[data-flow-demo="custom"]` draws its nodes with `renderNode` (a kind, the step's metric
 * and a progress bar); `[data-flow-demo="schema"]` is a database schema with key and link icons on its columns.
 */

interface TrainingStep {
  kind: string
  progress: number
  metric: string
}

const seeded = new WeakSet<Element>()

function renderTrainingNode({ node, status }: { node: FlowNode; status: string }) {
  const step = node.data as TrainingStep
  const fill = status === 'success' ? '#16a34a' : 'var(--c2-theme--color-primary, #0265dc)'
  return html`<div style="display:grid;gap:6px">
    <span style="font-size:11px;letter-spacing:0.05em;text-transform:uppercase;color:var(--c2-theme--color-on-surface-variant, #71717a)">${step.kind}</span>
    <strong style="font-size:14px;font-weight:600">${node.label}</strong>
    <span style="height:4px;border-radius:2px;overflow:hidden;background:var(--c2-theme--color-surface-container, #f4f4f5)">
      <span style="display:block;height:100%;width:${step.progress}%;background:${fill}"></span>
    </span>
    <span style="display:flex;justify-content:space-between;font-size:12px;color:var(--c2-theme--color-on-surface-variant, #71717a)">
      <span>${step.metric}</span><span>${step.progress}%</span>
    </span>
  </div>`
}

function seedExamples(): void {
  document.querySelectorAll<Flow>('c2-flow[data-flow-demo]').forEach((flow) => {
    if (seeded.has(flow)) return
    seeded.add(flow)
    if (flow.dataset.flowDemo === 'custom') flow.renderNode = renderTrainingNode
    if (flow.dataset.flowDemo === 'schema') flow.nodes = withKeyIcons(flow.nodes, flow.edges)
  })
}

void customElements.whenDefined('c2-flow').then(() => {
  seedExamples()
  new MutationObserver(seedExamples).observe(document.documentElement, { childList: true, subtree: true })
  document.addEventListener('astro:page-load', seedExamples)
})
