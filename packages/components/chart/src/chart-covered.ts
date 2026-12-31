/** Whether something that is no part of the chart is over a place of its plot, in pixels of the window. */
export function isCovered(plot: Element, x: number, y: number): boolean {
  // Nothing is found outside the window.
  if (x < 0 || y < 0 || x >= document.documentElement.clientWidth || y >= document.documentElement.clientHeight) return false
  const root = plot.getRootNode() as ShadowRoot
  const on = root.elementFromPoint(x, y)
  return !on || (on.getRootNode() !== root && !root.host?.contains(on))
}
