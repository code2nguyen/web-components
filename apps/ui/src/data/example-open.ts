/**
 * Opens the list, the calendar or the panel of an example while its card is on the screen, so that a reader sees it
 * without a press: `data-example-open` on the control (a select, a cascader, a date input: what has an `open` property).
 *
 * One at a time, never while the reader works somewhere, and never again once the reader has closed it. What opens lies
 * over the page, so it closes when its card leaves the screen. The focus stays where it was.
 */

type Openable = HTMLElement & { open?: boolean; updateComplete?: Promise<unknown> }

/** Cards on the screen, in the order they came. */
const visible = new Set<Openable>()
/** Opened once and closed by the reader. */
const done = new WeakSet<Openable>()
let current: Openable | undefined

const isBusy = () => document.hidden || (!!document.activeElement && document.activeElement !== document.body)

async function open(element: Openable) {
  current = element
  await customElements.whenDefined(element.localName)
  await element.updateComplete
  // Gone in the meantime, or the reader started to work.
  if (!visible.has(element) || isBusy()) {
    current = undefined
    return
  }
  const { scrollX, scrollY } = window
  element.open = true
  await element.updateComplete
  // Some give the focus to what they open.
  await new Promise(requestAnimationFrame)
  if (document.activeElement instanceof HTMLElement && element.contains(document.activeElement)) document.activeElement.blur()
  if (window.scrollX !== scrollX || window.scrollY !== scrollY) window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' })
}

function next() {
  if (current) {
    if (visible.has(current)) {
      if (current.open !== false) return
      // It is closed and its card is still here: the reader did that.
      done.add(current)
    } else current.open = false
    current = undefined
  }
  const element = [...visible].find((candidate) => !done.has(candidate))
  if (element && !isBusy()) void open(element)
}

const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      for (const element of target.querySelectorAll<Openable>('[data-example-open]')) {
        if (isIntersecting && intersectionRatio >= 0.8) visible.add(element)
        else visible.delete(element)
      }
    }
    next()
  },
  // Under the header of the site and its line of links.
  { threshold: [0, 0.8], rootMargin: '-110px 0px 0px' },
)

function observeAll() {
  visible.clear()
  current = undefined
  observer.disconnect()
  for (const element of document.querySelectorAll('[data-example-open]')) {
    const card = element.closest('.example')
    if (card) observer.observe(card)
  }
}

observeAll()
document.addEventListener('astro:page-load', observeAll)
