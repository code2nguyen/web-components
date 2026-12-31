/** Whether something that is no part of the chart is over a place of its plot, in pixels of the window. */
export function isCovered(plot: Element, x: number, y: number): boolean {
  // Nothing is found outside the window.
  if (x < 0 || y < 0 || x >= document.documentElement.clientWidth || y >= document.documentElement.clientHeight) return false
  // From the chart outwards, each tree by itself: a shadow root in Firefox looks through what is outside of it.
  let host = (plot.getRootNode() as ShadowRoot).host
  while (host) {
    const root = host.getRootNode() as Document | ShadowRoot
    if (!host.contains(root.elementFromPoint(x, y))) return true
    if (!('host' in root)) return false
    host = root.host
  }
  return false
}
