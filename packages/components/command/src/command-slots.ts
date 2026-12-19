type Slottable = Element | Text

/** Internal coordination between the palette and its groups. */
export const commandGroupOrder = Symbol('command-group-order')

export function slotNodes(host: HTMLElement, name = ''): Slottable[] {
  return Array.from(host.childNodes).filter((node): node is Slottable =>
    node instanceof Element ? (node.getAttribute('slot') ?? '') === name : node.nodeType === Node.TEXT_NODE && name === '',
  )
}

/** Stable ranking of a container's elements; retain its text nodes and author-owned DOM. */
export function rankedChildren(host: HTMLElement, scores: ReadonlyMap<Element, number>): Slottable[] {
  const nodes = slotNodes(host)
  const elements = nodes.filter((node): node is Element => node instanceof Element).sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0))
  let index = 0
  return nodes.map((node) => (node instanceof Element ? elements[index++] : node))
}

/** Assign all slots, preserving named content and allowing an ordered default slot. */
export function assignCommandSlots(host: HTMLElement, order?: readonly Slottable[]): void {
  const root = host.shadowRoot
  if (root?.slotAssignment !== 'manual') return
  for (const slot of root.querySelectorAll('slot')) {
    const current = slotNodes(host, slot.name)
    let nodes = current
    if (!slot.name && order) {
      const currentSet = new Set(current)
      const orderSet = new Set(order)
      nodes = [...order.filter((node) => currentSet.has(node)), ...current.filter((node) => !orderSet.has(node))]
    }
    const assigned = slot.assignedNodes()
    if (nodes.length !== assigned.length || nodes.some((node, index) => node !== assigned[index])) slot.assign(...nodes)
  }
}
