import '@c2n/components/code-viewer'
import '@c2n/components/sticky'
import '@c2n/components/table-of-contents'
import type { CodeViewer } from '@c2n/components/code-viewer'
import {
  contents,
  defaultDisplay,
  defaults,
  excerpt,
  fileCode,
  headingId,
  reveal,
  stepAt,
  waitUntilShown,
  type WalkthroughOptions,
  type WalkthroughStep,
} from '../model'

let instances = 0

export function mountCodeWalkthrough(root: HTMLElement, { initial = defaults, display = defaultDisplay, offset = 24, onStepChange }: WalkthroughOptions = {}) {
  const prefix = `walkthrough-${++instances}`
  const list = root.querySelector('[data-steps]')!
  const template = root.querySelector<HTMLTemplateElement>('template[data-step]')!
  const toc = root.querySelector('c2-table-of-contents')!
  const viewer = root.querySelector<CodeViewer>('[data-code]')!
  const lifetime = new AbortController()
  let active: WalkthroughStep | undefined

  function showCode(element: CodeViewer, step: WalkthroughStep, code: string) {
    element.querySelector('[slot="title"]')!.textContent = step.file
    element.language = initial.files[step.file].language
    element.code = code
    element.lineNumbers = display.lineNumbers
    element.wrap = display.wrap
  }
  function show(step: WalkthroughStep | undefined) {
    if (!step || step === active) return
    active = step
    initial.steps.forEach((item, i) => list.children[i].toggleAttribute('data-active', item === step))
    showCode(viewer, step, fileCode(initial, step))
    viewer.highlightLines = step.lines.join('-')
    void reveal(viewer, step.id)
  }

  root.querySelector('[data-title]')!.textContent = initial.title
  root.querySelector('[data-intro]')!.textContent = initial.intro
  list.replaceChildren(
    ...initial.steps.map((step) => {
      const item = document.importNode(template.content, true).firstElementChild!
      const heading = item.querySelector('h3')!
      heading.id = headingId(prefix, step)
      heading.textContent = step.title
      item.querySelector('p')!.textContent = step.body
      const lines = item.querySelector('c2-code-viewer')!
      showCode(lines, step, excerpt(initial, step))
      lines.startLine = step.lines[0]
      return item
    }),
  )
  root.style.setProperty('--walkthrough-offset', `${offset}px`)
  // The step list follows this walkthrough only, also inside a scrolling container.
  root.id ||= prefix
  toc.for = root.id
  toc.offset = offset
  toc.items = contents(initial.steps, prefix)
  show(initial.steps[0])
  let reported = active
  function follow() {
    if (lifetime.signal.aborted) return
    show(stepAt(initial.steps, prefix, toc.activeId))
    if (!active || active === reported || waitUntilShown(toc, follow)) return
    reported = active
    onStepChange?.(active)
  }
  // This event does not bubble, so listen on the element itself.
  toc.addEventListener('active-change', follow, { signal: lifetime.signal })
  return () => {
    lifetime.abort()
    list.replaceChildren()
  }
}
