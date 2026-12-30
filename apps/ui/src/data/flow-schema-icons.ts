import { html } from 'lit'
import type { FlowEdge, FlowNode } from '@c2n/components/flow'
import '@c2n/feather-icons/icons/key.js'
import '@c2n/feather-icons/icons/link.js'

/** A table's primary key gets a key icon and every column a foreign key arrives at a link icon. */
export function withKeyIcons(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  const foreign = new Set(edges.map((edge) => `${edge.target}\u0000${edge.targetPort ?? ''}`))
  return nodes.map((node) => ({
    ...node,
    rows: node.rows?.map((row) => ({
      ...row,
      icon:
        row.id === 'id'
          ? html`<c2-feather-key class="schema-key"></c2-feather-key>`
          : foreign.has(`${node.id}\u0000${row.id}`)
            ? html`<c2-feather-link></c2-feather-link>`
            : undefined,
    })),
  }))
}
