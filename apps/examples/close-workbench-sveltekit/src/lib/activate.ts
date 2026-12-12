/** A c2-button's inner button already turns Enter and Space into clicks. */
export function activate(node: HTMLElement, handler: (event: MouseEvent) => void) {
  const click = (event: MouseEvent) => {
    if (!node.matches(':disabled, [disabled], :state(disabled)')) handler(event)
  }
  node.addEventListener('click', click)
  return {
    update(next: typeof handler) {
      handler = next
    },
    destroy() {
      node.removeEventListener('click', click)
    },
  }
}
