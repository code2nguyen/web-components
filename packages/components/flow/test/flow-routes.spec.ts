import type { Page } from '@playwright/test'
import { test, expect } from '../../../../tests/component-fixture'

const flow = (nodes: object[], edges: object[], attributes = '') =>
  `<c2-flow aria-label="Steps" nodes='${JSON.stringify(nodes)}' edges='${JSON.stringify(edges)}' ${attributes}></c2-flow>`
const named = (...ids: string[]) => ids.map((id) => ({ id, label: id }))

/** The nodes that edge number `index` runs behind, and whether all of it is in view. */
const route = (page: Page, index: number) =>
  page.locator('c2-flow').evaluate((element, at) => {
    const root = element.shadowRoot!
    const path = root.querySelectorAll<SVGPathElement>('.edge')[at]
    const stage = root.querySelector('.stage')!.getBoundingClientRect()
    const nodes = [...root.querySelectorAll<HTMLElement>('.node')].map((node) => ({ id: node.dataset.nodeId!, box: node.getBoundingClientRect() }))
    const behind = new Set<string>()
    let inView = true
    const matrix = path.getScreenCTM()!
    const length = path.getTotalLength()
    for (let i = 0; i <= 200; i++) {
      const { x, y } = path.getPointAtLength((length * i) / 200).matrixTransform(matrix)
      if (x < stage.left || x > stage.right || y < stage.top || y > stage.bottom) inView = false
      for (const { id, box } of nodes) if (x > box.left + 2 && x < box.right - 2 && y > box.top + 2 && y < box.bottom - 2) behind.add(id)
    }
    return { behind: [...behind], inView }
  }, index)

for (const direction of ['LR', 'TB']) {
  for (const type of ['bezier', 'step']) {
    test(`${direction}, ${type}: an edge that skips a step goes round the node in between, in view`, async ({ page, renderScenario }) => {
      await renderScenario(
        flow(
          named('a', 'b', 'c'),
          [
            { source: 'a', target: 'b' },
            { source: 'b', target: 'c' },
            { source: 'a', target: 'c', label: 'approved by finance' },
          ],
          `direction="${direction}" edge-type="${type}"`,
        ),
      )
      await expect.poll(() => route(page, 2)).toEqual({ behind: [], inView: true })
      // The edges between neighbours stay as they were: straight.
      await expect.poll(() => route(page, 0)).toEqual({ behind: [], inView: true })
      // Its label moved with it, clear of the node.
      const [label, between] = await Promise.all([
        page.locator('c2-flow .edge-label').boundingBox(),
        page.locator('c2-flow .node[data-node-id="b"]').boundingBox(),
      ])
      const apart =
        label!.x >= between!.x + between!.width ||
        label!.x + label!.width <= between!.x ||
        label!.y >= between!.y + between!.height ||
        label!.y + label!.height <= between!.y
      expect(apart).toBe(true)
    })
  }
}

test('an edge out of a group goes round the nodes of the group', async ({ page, renderScenario }) => {
  const nodes = [...named('a', 'b', 'c').map((node) => ({ ...node, group: 'g' })), ...named('d')]
  const edges = [
    { source: 'a', target: 'b' },
    { source: 'b', target: 'c' },
    { source: 'a', target: 'd' },
  ]
  await renderScenario(flow(nodes, edges, `groups='${JSON.stringify([{ id: 'g', label: 'G' }])}'`))
  await expect.poll(() => route(page, 2)).toEqual({ behind: [], inView: true })
})

test('an edge to the next rank ends at its target when the node beside it is deeper', async ({ page, renderScenario }) => {
  const columns = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, label: `column ${i}` }))
  const nodes = [...named('a', 'x', 'b'), { id: 'table', label: 'table', rows: columns }, ...named('y')]
  const edges = ['b', 'table', 'y'].map((target) => ({ source: 'a', target }))
  await renderScenario(flow(nodes, [...edges, { source: 'x', target: 'table' }], 'direction="TB"'))
  for (const [index, target] of ['b', 'table', 'y'].entries()) {
    // The edge stays above the top of its target, where its arrow is.
    await expect
      .poll(() =>
        page.locator('c2-flow').evaluate(
          (element, { index, target }) => {
            const root = element.shadowRoot!
            const line = root.querySelectorAll<SVGPathElement>('.edge')[index].getBoundingClientRect()
            return line.bottom - root.querySelector(`.node[data-node-id="${target}"]`)!.getBoundingClientRect().top
          },
          { index, target },
        ),
      )
      .toBeLessThan(2)
  }
})

test('two labelled edges out of one node that go round others keep their labels apart', async ({ page, renderScenario }) => {
  const edges = [
    { source: 'a', target: 'b' },
    { source: 'a', target: 'c' },
    { source: 'a', target: 'd', label: 'yes' },
    { source: 'c', target: 'd' },
    { source: 'c', target: 'e' },
    { source: 'a', target: 'e', label: 'no' },
  ]
  await renderScenario(flow(named('a', 'b', 'c', 'd', 'e'), edges, 'direction="TB"'))
  const labels = page.locator('c2-flow .edge-label')
  await expect(labels).toHaveCount(2)
  const [one, other] = await Promise.all([labels.nth(0).boundingBox(), labels.nth(1).boundingBox()])
  const apart = Math.abs(one!.x - other!.x) >= Math.min(one!.width, other!.width) || Math.abs(one!.y - other!.y) >= one!.height
  expect(apart).toBe(true)
})

test('the label of an edge that goes round a node is in view on a narrow screen', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 360, height: 700 })
  const edges = [
    { source: 'a', target: 'b' },
    { source: 'b', target: 'c' },
    { source: 'a', target: 'c', label: 'approved by finance' },
  ]
  await renderScenario(flow(named('a', 'b', 'c'), edges, 'direction="TB"'))
  await expect
    .poll(() =>
      page.locator('c2-flow').evaluate((element) => {
        const stage = element.shadowRoot!.querySelector('.stage')!.getBoundingClientRect()
        const label = element.shadowRoot!.querySelector('.edge-label')!.getBoundingClientRect()
        return label.left >= stage.left && label.right <= stage.right
      }),
    )
    .toBe(true)
})
