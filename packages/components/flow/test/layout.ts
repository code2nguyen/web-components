import type { Page } from '@playwright/test'
import type { Flow } from '../src/flow'

/**
 * The flow's layout once the nodes are measured: they are measured again after the render and once the fonts have
 * loaded, so it reads until two reads a couple of frames apart agree, and fails if they never do.
 */
export const layout = (page: Page) =>
  page.locator(':is(c2-flow, c2-flow-editor)').evaluate(async (element: Flow) => {
    await document.fonts.ready
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    let last = ''
    for (let attempt = 0; attempt < 30; attempt++) {
      await element.updateComplete
      await frame()
      await frame()
      const next = JSON.stringify(element.getLayout())
      if (next === last) return JSON.parse(last) as ReturnType<Flow['getLayout']>
      last = next
    }
    throw new Error(`the layout did not settle: ${last}`)
  })
