// A module of its own, so that `c2-chart-tooltip` does not load the theme code of the charts with it.

/** The element a node inherits its variables from: the slot it is shown in, its parent, or the host of its shadow root. */
export const parentOf = (node: Element): Element | null => node.assignedSlot ?? node.parentElement ?? ((node.parentNode as ShadowRoot | null)?.host || null)
