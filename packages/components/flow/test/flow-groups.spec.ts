import type { Page } from '@playwright/test'
import type { Flow, FlowEdge, FlowGroup, FlowNode } from '../src/flow'
import { test, expect, accessible } from '../../../../tests/component-fixture'

const GROUPS: FlowGroup[] = [
  { id: 'inner', label: 'Cluster', group: 'outer' },
  { id: 'outer', label: 'Cloud' },
  { id: 'empty', label: 'Nobody' },
]
const NODES: FlowNode[] = [
  { id: 'web', label: 'Web' },
  { id: 'api', label: 'API', group: 'inner' },
  { id: 'jobs', label: 'Jobs', group: 'inner' },
  { id: 'db', label: 'Database', shape: 'database', group: 'outer' },
  { id: 'mail', label: 'Email', shape: 'cloud' },
]
const EDGES: FlowEdge[] = [
  { source: 'web', target: 'api' },
  { source: 'web', target: 'mail' },
  { source: 'api', target: 'db' },
  { source: 'jobs', target: 'mail', line: 'dashed' },
]

const flow = (attributes = '', nodes = NODES, edges = EDGES, groups = GROUPS) =>
  `<c2-flow aria-label="Shop" groups='${JSON.stringify(groups)}' nodes='${JSON.stringify(nodes)}' edges='${JSON.stringify(edges)}' ${attributes}></c2-flow>`
const host = (page: Page) => page.locator(':is(c2-flow, c2-flow-editor)')
const node = (page: Page, id: string) => page.locator(`:is(c2-flow, c2-flow-editor) .node[data-node-id="${id}"]`)
const group = (page: Page, id: string) => page.locator(`:is(c2-flow, c2-flow-editor) .group[data-group-id="${id}"]`)

type Box = { x: number; y: number; width: number; height: number }
const contains = (outer: Box, inner: Box) =>
  inner.x > outer.x && inner.y > outer.y && inner.x + inner.width < outer.x + outer.width && inner.y + inner.height < outer.y + outer.height
const apart = (a: Box, b: Box) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y

/** The boxes on screen, once the layout has settled on the measured nodes. */
async function boxes(page: Page) {
  let last = ''
  await expect
    .poll(async () => {
      const next = await host(page).evaluate((element) => {
        const read = (selector: string, key: string) =>
          Object.fromEntries(
            [...element.shadowRoot!.querySelectorAll<HTMLElement>(selector)].map((el) => {
              const { x, y, width, height } = el.getBoundingClientRect()
              return [el.dataset[key]!, { x, y, width, height }]
            }),
          )
        return JSON.stringify({ nodes: read('.node', 'nodeId'), groups: read('.group', 'groupId') })
      })
      const same = next === last
      last = next
      return same
    })
    .toBe(true)
  return JSON.parse(last) as { nodes: Record<string, Box>; groups: Record<string, Box> }
}

for (const direction of ['LR', 'TB']) {
  test(`${direction}: a group frames its nodes and the groups in it, and nothing else`, async ({ page, renderScenario }) => {
    await renderScenario(flow(`direction="${direction}"`))
    const { nodes, groups } = await boxes(page)
    expect(Object.keys(groups)).toEqual(['outer', 'inner'])
    for (const id of ['api', 'jobs']) expect(contains(groups.inner, nodes[id]), id).toBe(true)
    expect(contains(groups.outer, groups.inner)).toBe(true)
    expect(contains(groups.outer, nodes.db)).toBe(true)
    expect(apart(groups.inner, nodes.db)).toBe(true)
    for (const id of ['web', 'mail']) expect(apart(groups.outer, nodes[id]), id).toBe(true)
    // The whole picture is in view, its frames too.
    const stage = (await page.locator('c2-flow .stage').boundingBox())!
    expect(contains(stage, groups.outer)).toBe(true)
  })
}

test('nodes that an edge joins across two groups keep the groups apart, whichever way the edges run', async ({ page, renderScenario }) => {
  await renderScenario(
    flow(
      '',
      ['a1', 'b1', 'b2', 'a2'].map((id) => ({ id, label: id, group: id[0] })),
      [
        { source: 'a1', target: 'b1' },
        { source: 'b2', target: 'a2' },
      ],
      [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
    ),
  )
  const { nodes, groups } = await boxes(page)
  expect(apart(groups.a, groups.b)).toBe(true)
  expect(groups.a.x).toBeLessThan(groups.b.x)
  // b2 → a2 runs back between the two groups: it loops round, drawn as a back edge.
  expect(nodes.a2.x).toBeLessThan(nodes.b2.x)
  await expect(page.locator('c2-flow .edge--back')).toHaveCount(1)
})

test('groups that name an unknown group, or each other in a circle, stand on their own', async ({ page, renderScenario }) => {
  await renderScenario(
    flow(
      '',
      [
        { id: 'a', label: 'A', group: 'one' },
        { id: 'b', label: 'B', group: 'two' },
        { id: 'c', label: 'C', group: 'lost' },
        { id: 'd', label: 'D', group: 'nowhere' },
      ],
      [],
      [
        { id: 'one', label: 'One', group: 'two' },
        { id: 'two', label: 'Two', group: 'one' },
        { id: 'lost', label: 'Lost', group: 'gone' },
      ],
    ),
  )
  const { nodes, groups } = await boxes(page)
  expect(Object.keys(groups).sort()).toEqual(['lost', 'one', 'two'])
  expect(contains(groups.one, nodes.a) && contains(groups.two, nodes.b) && contains(groups.lost, nodes.c)).toBe(true)
  for (const frame of Object.values(groups)) expect(apart(frame, nodes.d)).toBe(true)
})

test('a frame follows its nodes, and changes with the groups', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const before = await boxes(page)
  await node(page, 'db').focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('Alt+Shift+ArrowDown')
  const after = await boxes(page)
  expect(after.groups.outer.height).toBeGreaterThan(before.groups.outer.height + 20)
  expect(contains(after.groups.outer, after.nodes.db)).toBe(true)

  await host(page).evaluate((element: Flow) => (element.groups = [{ id: 'inner', label: 'Pods' }]))
  await expect(page.locator('c2-flow .group')).toHaveCount(1)
  await expect(group(page, 'inner')).toHaveText('Pods')
  await host(page).evaluate((element: Flow) => (element.groups = []))
  await expect(page.locator('c2-flow .group')).toHaveCount(0)
})

test('a node says which groups it is in, and a press on a frame reaches the canvas', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await expect(node(page, 'api')).toHaveAccessibleDescription(/^In Cluster, in Cloud\. After Web\./)
  await expect(node(page, 'web')).toHaveAccessibleDescription(/^Before /)
  const { groups } = await boxes(page)
  await page.mouse.move(groups.outer.x + 6, groups.outer.y + 6)
  await page.mouse.down()
  await page.mouse.move(groups.outer.x + 46, groups.outer.y + 6, { steps: 4 })
  await page.mouse.up()
  expect((await group(page, 'outer').boundingBox())!.x).toBeCloseTo(groups.outer.x + 40, 0)
  await accessible(page)
})

test('a group takes its own colour, and an edge its own line', async ({ page, renderScenario }) => {
  await renderScenario(
    flow(
      '',
      [
        { id: 'a', label: 'A', group: 'g', status: 'skipped' },
        { id: 'b', label: 'B', shape: 'queue' },
        { id: 'c', label: 'C' },
      ],
      [
        { source: 'a', target: 'b', line: 'solid' },
        { source: 'b', target: 'c', line: 'dashed' },
        { source: 'a', target: 'c', line: 'wavy' as never },
      ],
      [{ id: 'g', label: 'G', color: 'rgb(13, 148, 136)' }],
    ),
  )
  await expect(group(page, 'g')).toHaveCSS('border-top-color', 'rgb(13, 148, 136)')
  await expect(group(page, 'g').locator('.group-label')).toHaveCSS('color', 'rgb(13, 148, 136)')
  const edges = page.locator('c2-flow .edge')
  await expect(edges.nth(0)).toHaveCSS('stroke-dasharray', 'none')
  await expect(edges.nth(1)).toHaveCSS('stroke-dasharray', '6px, 5px')
  await expect(edges.nth(2)).toHaveClass(/^(?!.*line--)/)
  await expect(node(page, 'b')).toHaveClass(/shape--queue/)
})

test('the arrow keys go to the node that is drawn beside, not to one of another group', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const { nodes } = await boxes(page)
  const [upper, lower] = ['api', 'jobs'].sort((a, b) => nodes[a].y - nodes[b].y)
  await node(page, upper).focus()
  await page.keyboard.press('ArrowDown')
  await expect(node(page, lower)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(node(page, upper)).toBeFocused()
})

test('groups that arrive later in the editor are laid out, and are not an edit', async ({ page, renderScenario }) => {
  await renderScenario(flow('', NODES, EDGES, []).replaceAll('c2-flow', 'c2-flow-editor'))
  await boxes(page)
  const edits = await host(page).evaluate(async (element: Flow, groups) => {
    const seen: string[] = []
    element.addEventListener('layout-change', (event) => seen.push(event.detail.reason))
    element.groups = groups
    await element.updateComplete
    return seen
  }, GROUPS)
  const { nodes, groups } = await boxes(page)
  for (const id of ['web', 'mail']) expect(apart(groups.outer, nodes[id]), id).toBe(true)
  expect(apart(groups.inner, nodes.db)).toBe(true)
  expect(edits).toEqual([])
})

test('numeric ids, empty entries and a colour that is not one do no harm', async ({ page, renderScenario }) => {
  const odd = [
    { id: 1, label: 'One', group: 9 },
    { id: 2, label: 'Two' },
  ] as unknown as FlowNode[]
  const groups = [null, { id: 9, label: 'Nine', color: 'red; position: fixed' }] as unknown as FlowGroup[]
  await renderScenario(flow('', odd, [{ source: 1, target: 2 }] as unknown as FlowEdge[], groups))
  const drawn = await boxes(page)
  expect(contains(drawn.groups[9], drawn.nodes[1])).toBe(true)
  expect(apart(drawn.groups[9], drawn.nodes[2])).toBe(true)
  await expect(page.locator('c2-flow .edge')).toHaveCount(1)
  await expect(group(page, '9')).toHaveCSS('position', 'absolute')
})
