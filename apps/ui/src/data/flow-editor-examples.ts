import type { FlowEdge, FlowNode } from '@c2n/components/flow'
import type { FlowEditor } from '@c2n/components/flow/flow-editor'
import { withKeyIcons } from './flow-schema-icons'

/**
 * Plays the application of the flow editor examples. `[data-flow-demo="notes"]` applies every edit to `nodes` and
 * `edges`; `[data-flow-demo="schema"]` is a database schema: key and link icons on the columns, and the edits applied
 * to tables and foreign keys. The `output` next to an editor names the last event.
 */

const seeded = new WeakSet<Element>()

/** The edge an event names: its nodes, and its rows, since two nodes can be joined between several pairs of rows. */
const same = (edge: FlowEdge, detail: Pick<FlowEdge, 'source' | 'target' | 'sourcePort' | 'targetPort'>) =>
  edge.source === detail.source && edge.target === detail.target && edge.sourcePort === detail.sourcePort && edge.targetPort === detail.targetPort

/** What an application does with an editor: apply each edit, then let the user name a new node. */
function wireNotes(flow: FlowEditor, say: (text: string) => void) {
  let next = 1
  // The toolbar slotted into `actions`: each button names the flow method it runs.
  const actions: Record<string, () => void> = { add: () => flow.addNode(), layout: () => flow.resetLayout(), fit: () => flow.fitView() }
  flow.addEventListener('click', (event) => {
    const action = (event.target as Element).closest<HTMLElement>('[data-flow-action]')?.dataset.flowAction
    if (action) actions[action]?.()
  })
  flow.addEventListener('node-add', async ({ detail }) => {
    const id = `note-${next++}`
    flow.nodes = [...flow.nodes, { id, label: 'New note', position: detail.position }]
    if (detail.source) flow.edges = [...flow.edges, { source: detail.source, target: id, sourceSide: detail.sourceSide, targetSide: detail.targetSide }]
    say(`node-add${detail.source ? ` after ${detail.source}` : ''} at ${detail.position.x}, ${detail.position.y}`)
    await flow.updateComplete
    void flow.editLabel(id)
  })
  flow.addEventListener('node-edit', ({ detail }) => {
    flow.nodes = flow.nodes.map((node) => (node.id === detail.id ? { ...node, label: detail.label } : node))
    say(`node-edit: ${detail.label}`)
  })
  flow.addEventListener('node-delete', ({ detail }) => {
    flow.nodes = flow.nodes.filter((node) => node.id !== detail.id)
    flow.edges = flow.edges.filter((edge) => edge.source !== detail.id && edge.target !== detail.id)
    say(`node-delete: ${detail.id}`)
  })
  flow.addEventListener('edge-add', ({ detail }) => {
    flow.edges = [...flow.edges, { source: detail.source, target: detail.target, sourceSide: detail.sourceSide, targetSide: detail.targetSide }]
    say(`edge-add: ${detail.source} (${detail.sourceSide}) → ${detail.target} (${detail.targetSide})`)
  })
  flow.addEventListener('edge-delete', ({ detail }) => {
    flow.edges = flow.edges.filter((edge) => !same(edge, detail))
    say(`edge-delete: ${detail.source} → ${detail.target}`)
  })
  flow.addEventListener('edge-edit', ({ detail }) => {
    flow.edges = flow.edges.map((edge) => {
      if (!same(edge, detail)) return edge
      const next: FlowEdge = { ...edge, label: detail.label }
      if (!detail.label) delete next.label
      return next
    })
    say(`edge-edit: ${detail.source} → ${detail.target}${detail.label ? `, "${detail.label}"` : ', label removed'}`)
  })
}

/** What an application does with an editable schema: tables are nodes, foreign keys are edges between two columns. */
function wireSchema(flow: FlowEditor, say: (text: string) => void) {
  let next = 1
  const update = (nodes: FlowNode[], edges: FlowEdge[]) => {
    flow.edges = edges
    flow.nodes = withKeyIcons(nodes, edges)
  }
  update(flow.nodes, flow.edges)
  flow.addEventListener('edge-add', ({ detail }) => {
    // The application picks the cardinality: one row of the source to many rows of the target.
    update(flow.nodes, [...flow.edges, { ...detail, sourceMarker: 'one', targetMarker: 'many' }])
    say(`edge-add: ${detail.source}.${detail.sourcePort ?? ''} → ${detail.target}.${detail.targetPort ?? ''}`)
  })
  flow.addEventListener('edge-delete', ({ detail }) => {
    update(
      flow.nodes,
      flow.edges.filter((edge) => !same(edge, detail)),
    )
    say(`edge-delete: ${detail.source}.${detail.sourcePort ?? ''} → ${detail.target}.${detail.targetPort ?? ''}`)
  })
  flow.addEventListener('node-add', ({ detail }) => {
    const id = `table_${next++}`
    const nodes = [...flow.nodes, { id, label: id, meta: 'public', position: detail.position, rows: [{ id: 'id', label: 'id', meta: 'uuid' }] }]
    update(nodes, flow.edges)
    say(`node-add: ${id}`)
  })
  flow.addEventListener('node-edit', ({ detail }) => {
    update(
      flow.nodes.map((node) => (node.id === detail.id ? { ...node, label: detail.label } : node)),
      flow.edges,
    )
  })
  flow.addEventListener('row-move', ({ detail }) => {
    const nodes = flow.nodes.map((node) => {
      if (node.id !== detail.id || !node.rows) return node
      const rows = [...node.rows]
      const [moved] = rows.splice(detail.from, 1)
      rows.splice(detail.to, 0, moved)
      return { ...node, rows }
    })
    update(nodes, flow.edges)
    say(`row-move: ${detail.id}.${detail.row} from ${detail.from} to ${detail.to}`)
  })
  flow.addEventListener('node-delete', ({ detail }) => {
    update(
      flow.nodes.filter((node) => node.id !== detail.id),
      flow.edges.filter((edge) => edge.source !== detail.id && edge.target !== detail.id),
    )
    say(`node-delete: ${detail.id}`)
  })
}

function seedExamples(): void {
  document.querySelectorAll<FlowEditor>('c2-flow-editor[data-flow-demo]').forEach((flow) => {
    if (seeded.has(flow)) return
    seeded.add(flow)
    const output = (flow.closest('astro-island') ?? flow).parentElement?.querySelector('output')
    const say = (text: string) => {
      if (output) output.textContent = text
    }
    if (flow.dataset.flowDemo === 'schema') wireSchema(flow, say)
    else wireNotes(flow, say)
  })
}

void customElements.whenDefined('c2-flow-editor').then(() => {
  seedExamples()
  new MutationObserver(seedExamples).observe(document.documentElement, { childList: true, subtree: true })
  document.addEventListener('astro:page-load', seedExamples)
})
