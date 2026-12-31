import type { Page } from '@playwright/test'
import { test, expect, accessible, hostAria } from '../../../../tests/component-fixture'
import type { MindMap } from '../src/mind-map'
import type { MindMapNode } from '../src/mind-map-types'
import {
  box,
  childLabels,
  copy,
  dataOf,
  events,
  focusTopic,
  focusedId,
  host,
  mindMap,
  paste,
  plan,
  record,
  render,
  settle,
  small,
  status,
  topic,
} from './helpers'

// The scenario page sizes every map to 900 × 520 with no motion (see scenarios.html), so a layout lands at once.

test.describe('layout', () => {
  test('balances the branches on both sides and keeps their order top to bottom', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan))
    const root = await box(topic(page, 'Q3 launch'))
    const firsts = await Promise.all(['Marketing', 'Engineering', 'Product', 'Support'].map((name) => box(topic(page, name))))
    const right = firsts.filter((first) => first.cx > root.cx)
    const left = firsts.filter((first) => first.cx < root.cx)
    expect(right.length).toBeGreaterThan(0)
    expect(left.length).toBeGreaterThan(0)
    // Marketing, the heaviest branch, opens the right side; Engineering the left one.
    expect(firsts[0].cx).toBeGreaterThan(root.cx)
    expect(firsts[1].cx).toBeLessThan(root.cx)
    // Topics on one side keep their data order from top to bottom, and a parent is centred on its subtopics.
    for (const side of [right, left]) for (let i = 1; i < side.length; i++) expect(side[i].y).toBeGreaterThan(side[i - 1].y)
    const subtopics = await Promise.all(['Paid ads', 'SEO refresh', 'Launch event'].map((name) => box(topic(page, name))))
    expect(subtopics[0].y).toBeLessThan(subtopics[1].y)
    expect(subtopics[1].y).toBeLessThan(subtopics[2].y)
    const marketing = firsts[0]
    expect(subtopics[0].x).toBeGreaterThan(marketing.x + marketing.width)
    expect(Math.abs((subtopics[0].cy + subtopics[2].cy) / 2 - marketing.cy)).toBeLessThan(marketing.height)
    // Deeper levels keep going outwards.
    const search = await box(topic(page, 'Search'))
    expect(search.x).toBeGreaterThan(subtopics[0].x + subtopics[0].width)
    const rate = await box(topic(page, 'Rate limits'))
    const api = await box(topic(page, 'Public API'))
    expect(rate.x + rate.width).toBeLessThan(api.x)
  })

  test('an explicit side is honoured, and layout="right" puts every branch on the right', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    let root = await box(topic(page, 'Trip'))
    expect((await box(topic(page, 'Alpha'))).cx).toBeGreaterThan(root.cx)
    expect((await box(topic(page, 'Bravo'))).cx).toBeLessThan(root.cx)

    await host(page).evaluate(async (map: MindMap) => {
      map.layout = 'right'
      await map.updateComplete
    })
    await settle(page)
    root = await box(topic(page, 'Trip'))
    const alpha = await box(topic(page, 'Alpha'))
    const bravo = await box(topic(page, 'Bravo'))
    expect(alpha.x).toBeGreaterThan(root.x + root.width)
    expect(bravo.x).toBeGreaterThan(root.x + root.width)
    expect(bravo.y).toBeGreaterThan(alpha.y)

    await host(page).evaluate(async (map: MindMap) => {
      map.layout = 'left'
      await map.updateComplete
    })
    await settle(page)
    root = await box(topic(page, 'Trip'))
    expect((await box(topic(page, 'Alpha'))).x + (await box(topic(page, 'Alpha'))).width).toBeLessThan(root.x)
    expect((await box(topic(page, 'Four'))).x + (await box(topic(page, 'Four'))).width).toBeLessThan((await box(topic(page, 'Bravo'))).x)
  })

  test('draws the levels differently and colours each branch', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap({ ...small, children: [...small.children!, { id: 'c', label: 'Charlie', color: 'rgb(200, 0, 100)' }] }))
    const styleOf = (name: string) =>
      topic(page, name).evaluate((element) => {
        const style = getComputedStyle(element)
        return { background: style.backgroundColor, border: style.borderTopColor, borderWidth: style.borderTopWidth }
      })
    const root = await styleOf('Trip')
    expect(root.background).toBe('rgb(24, 24, 27)')
    const alpha = await styleOf('Alpha')
    // A first-level topic is a box with a border in its branch colour and a tint of it as background.
    expect(alpha.border).toBe('rgb(2, 101, 220)')
    expect(alpha.background).not.toBe('rgba(0, 0, 0, 0)')
    const bravo = await styleOf('Bravo')
    expect(bravo.border).toBe('rgb(234, 88, 12)')
    // A colour set on the branch wins over the palette.
    expect((await styleOf('Charlie')).border).toBe('rgb(200, 0, 100)')
    // Deeper topics are text on a line: no box, and the connector carries the branch colour, thinner at each level.
    const one = await styleOf('One')
    expect(one.background).toBe('rgba(0, 0, 0, 0)')
    expect(one.borderWidth).toBe('0px')
    const connectors = await host(page).evaluate((map) =>
      [...map.shadowRoot!.querySelectorAll<SVGPathElement>('path.connector')].map((path) => ({
        stroke: getComputedStyle(path).stroke,
        width: parseFloat(getComputedStyle(path).strokeWidth),
      })),
    )
    expect(connectors.length).toBe(7)
    expect(connectors.some((connector) => connector.stroke === 'rgb(2, 101, 220)')).toBe(true)
    expect(connectors.some((connector) => connector.stroke === 'rgb(200, 0, 100)')).toBe(true)
    const widths = connectors.map((connector) => connector.width)
    expect(Math.max(...widths)).toBe(2.5)
    expect(Math.min(...widths)).toBe(2)
  })

  test('long labels wrap at the maximum width and the layout follows', async ({ page, renderScenario }) => {
    const long = 'A very long topic label that has to wrap over several lines in the map'
    await render(
      page,
      renderScenario,
      mindMap({
        id: 'r',
        label: 'Root',
        children: [
          { id: 'a', label: long, side: 'right', children: [{ id: 'x', label: 'X' }] },
          { id: 'b', label: 'B', side: 'right' },
        ],
      }),
    )
    const wrapped = await box(topic(page, long))
    expect(wrapped.width).toBeLessThanOrEqual(220.5)
    expect(wrapped.height).toBeGreaterThan(40)
    // The sibling below starts below the tall topic, and the subtopic starts past its right edge.
    expect((await box(topic(page, 'B'))).y).toBeGreaterThan(wrapped.y + wrapped.height)
    expect((await box(topic(page, 'X'))).x).toBeGreaterThan(wrapped.x + wrapped.width)
  })
})

test.describe('accessibility', () => {
  test('is a tree with one tab stop; topics carry their level, position, state and name', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan))
    const map = host(page)
    await expect(map).toHaveHostAria('role', 'tree')
    await expect(map).toHaveHostAria('aria-label', 'Launch plan')
    await expect(map).toHaveHostAria('aria-roledescription', 'mind map')
    await expect(page.getByRole('treeitem')).toHaveCount(22)
    const root = topic(page, 'Q3 launch')
    await expect(root).toHaveAttribute('aria-level', '1')
    await expect(root).toHaveAttribute('aria-expanded', 'true')
    await expect(root).toHaveAttribute('aria-selected', 'true')
    await expect(root).toHaveAttribute('aria-roledescription', 'topic')
    const price = topic(page, 'Pricing page')
    await expect(price).toHaveAttribute('aria-level', '3')
    await expect(price).toHaveAttribute('aria-posinset', '2')
    await expect(price).toHaveAttribute('aria-setsize', '3')
    await expect(price).not.toHaveAttribute('aria-expanded')
    await expect(price).toHaveAttribute('aria-selected', 'false')
    // One tab stop: the selected topic.
    await expect(map.locator('[tabindex="0"]')).toHaveCount(1)
    await expect(root).toHaveAttribute('tabindex', '0')
    await accessible(page)
  })

  test('writes no attribute on the host', async ({ page, renderScenario }) => {
    await renderScenario('<c2-mind-map></c2-mind-map>')
    const attributes = await page.evaluate(async () => {
      const map = document.createElement('c2-mind-map') as MindMap
      map.data = { id: 'r', label: 'Root', children: [{ id: 'a', label: 'A', children: [{ id: 'b', label: 'B' }] }] }
      document.querySelector('main')!.append(map)
      await map.updateComplete
      await new Promise((resolve) => requestAnimationFrame(resolve))
      await map.updateComplete
      map.select('a')
      map.fold('a')
      await map.updateComplete
      return map.getAttributeNames()
    })
    expect(attributes).toEqual([])
  })

  test('the description names the keys', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    const description = await hostAria(host(page), 'aria-description')
    // ariaDescription on ElementInternals is not in every browser yet; where it is, it reads the keys.
    if (test.info().project.name === 'chromium') expect(description).not.toBeNull()
    if (description !== null) expect(description).toContain('Arrow keys follow the drawing')
  })

  test('an empty map is no tree', async ({ page, renderScenario }) => {
    await render(page, renderScenario, '<c2-mind-map></c2-mind-map>')
    await expect(host(page)).toHaveHostAria('role', null)
    await expect(page.getByRole('treeitem')).toHaveCount(0)
  })
})

test.describe('server rendering', () => {
  test('the first render is the indented outline the server sends, and the map is laid out on the second', async ({ page, renderScenario }) => {
    await renderScenario('<div id="spot"></div>')
    const first = await page.evaluate(async (data) => {
      const map = document.createElement('c2-mind-map') as MindMap
      map.data = data
      // Registered before the first update runs, so it sees the DOM of the first render, as hydration does.
      const firstRender = map.updateComplete.then(() => {
        const board = map.shadowRoot!.querySelector('.board')!
        const topics = [...map.shadowRoot!.querySelectorAll<HTMLElement>('[role="treeitem"]')]
        return {
          outline: board.classList.contains('outline'),
          connectors: map.shadowRoot!.querySelectorAll('path.connector').length,
          topics: topics.map((element) => ({
            label: element.getAttribute('aria-label'),
            level: element.getAttribute('aria-level'),
            indent: element.getBoundingClientRect().left,
          })),
          attributes: map.getAttributeNames(),
        }
      })
      document.querySelector('#spot')!.append(map)
      return firstRender
    }, small)
    expect(first.outline).toBe(true)
    expect(first.connectors).toBe(0)
    expect(first.attributes).toEqual([])
    expect(first.topics.map((item) => item.label)).toEqual(['Trip', 'Alpha', 'One', 'Two', 'Three', 'Bravo', 'Four'])
    // Indented by level.
    expect(first.topics[1].indent).toBeGreaterThan(first.topics[0].indent)
    expect(first.topics[2].indent).toBeGreaterThan(first.topics[1].indent)
    expect(first.topics[2].level).toBe('3')
    await settle(page)
    await expect(host(page).locator('.board')).not.toHaveClass(/outline/)
    await expect(host(page).locator('path.connector')).toHaveCount(6)
  })
})

test.describe('navigation', () => {
  test('the arrows follow the drawing, and focus follows the selection', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await record(page)
    await focusTopic(page, 'Trip')
    await page.keyboard.press('ArrowRight')
    expect(await focusedId(page)).toBe('a')
    await expect(topic(page, 'Alpha')).toHaveAttribute('aria-selected', 'true')
    await expect(topic(page, 'Alpha')).toHaveAttribute('tabindex', '0')
    await expect(topic(page, 'Trip')).toHaveAttribute('tabindex', '-1')
    await page.keyboard.press('ArrowRight')
    expect(await focusedId(page)).toBe('a1')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    expect(await focusedId(page)).toBe('a3')
    // Past the last sibling there is nothing lower on that level.
    await page.keyboard.press('ArrowDown')
    expect(await focusedId(page)).toBe('a3')
    await page.keyboard.press('ArrowLeft')
    expect(await focusedId(page)).toBe('a')
    await page.keyboard.press('ArrowLeft')
    expect(await focusedId(page)).toBe('root')
    // The left side is mirrored: ← goes out, → comes back.
    await page.keyboard.press('ArrowLeft')
    expect(await focusedId(page)).toBe('b')
    await page.keyboard.press('ArrowLeft')
    expect(await focusedId(page)).toBe('b1')
    await page.keyboard.press('ArrowRight')
    expect(await focusedId(page)).toBe('b')
    await page.keyboard.press('Home')
    expect(await focusedId(page)).toBe('root')
    const selections = (await events(page)).filter((event) => event.type === 'selection-change')
    expect(selections.map((event) => event.detail.node!.id)).toEqual(['a', 'a1', 'a2', 'a3', 'a', 'root', 'b', 'b1', 'b', 'root'])
    expect(selections.every((event) => !event.bubbles)).toBe(true)
  })

  test('↑ and ↓ go on to the nearest topic on the same level past the last sibling', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan))
    await focusTopic(page, 'Social')
    await page.keyboard.press('ArrowDown')
    expect(await focusedId(page)).toBe('venue')
    await page.keyboard.press('ArrowUp')
    expect(await focusedId(page)).toBe('social')
  })

  test('→ unfolds a folded topic, then goes in', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap({ ...small, children: [{ ...small.children![0], collapsed: true }, small.children![1]] }))
    await expect(topic(page, 'One')).toHaveCount(0)
    await focusTopic(page, 'Alpha')
    await expect(topic(page, 'Alpha')).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('ArrowRight')
    await expect(topic(page, 'Alpha')).toHaveAttribute('aria-expanded', 'true')
    expect(await focusedId(page)).toBe('a')
    await page.keyboard.press('ArrowRight')
    expect(await focusedId(page)).toBe('a1')
  })

  test('the focused topic is brought into view', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan))
    await host(page).evaluate(async (map: MindMap) => {
      map.panZoom!.zoomTo(3, { animate: false })
      await map.panZoom!.updateComplete
    })
    await focusTopic(page, 'Q3 launch')
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key)
    expect(await focusedId(page)).toBe('social')
    await settle(page)
    const viewport = await box(host(page).locator('c2-pan-zoom'))
    const social = await box(topic(page, 'Social'))
    expect(social.x).toBeGreaterThanOrEqual(viewport.x)
    expect(social.y).toBeGreaterThanOrEqual(viewport.y)
    expect(social.x + social.width).toBeLessThanOrEqual(viewport.x + viewport.width)
    expect(social.y + social.height).toBeLessThanOrEqual(viewport.y + viewport.height)
  })

  test('Ctrl + plus, minus and 0 zoom and fit', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan))
    const zoom = () => host(page).evaluate((map: MindMap) => map.panZoom!.zoom)
    const start = await zoom()
    await focusTopic(page, 'Q3 launch')
    await page.keyboard.press('ControlOrMeta+=')
    await expect.poll(zoom).toBeGreaterThan(start)
    await page.keyboard.press('ControlOrMeta+0')
    await expect.poll(zoom).toBeCloseTo(start, 3)
    await page.keyboard.press('ControlOrMeta+-')
    await expect.poll(zoom).toBeLessThan(start)
  })
})

test.describe('folding', () => {
  test('Space folds and unfolds, with the hidden count on the fold dot', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan))
    await record(page)
    await focusTopic(page, 'Engineering')
    await page.keyboard.press(' ')
    const engineering = topic(page, 'Engineering')
    await expect(engineering).toHaveAttribute('aria-expanded', 'false')
    await expect(topic(page, 'Public API')).toHaveCount(0)
    await expect(engineering.locator('.toggle')).toHaveText('5')
    await expect(engineering.locator('.toggle')).toBeVisible()
    await expect(status(page)).toHaveText('Folded, 5 topics hidden')
    expect(await host(page).evaluate((map: MindMap) => map.getNode('eng')?.collapsed)).toBe(true)
    await page.keyboard.press(' ')
    await expect(engineering).toHaveAttribute('aria-expanded', 'true')
    await expect(status(page)).toHaveText('Unfolded, 5 topics shown')
    // The fold dot folds too.
    await topic(page, 'Paid ads').hover()
    await topic(page, 'Paid ads').locator('.toggle').click()
    await expect(topic(page, 'Search')).toHaveCount(0)
    await expect(topic(page, 'Paid ads').locator('.toggle')).toHaveText('2')
    const types = (await events(page)).filter((event) => event.type === 'change').map((event) => event.detail.action!.type)
    expect(types).toEqual(['collapse', 'expand', 'collapse'])
    await accessible(page)
  })

  test('folding a topic above the selection selects the folded topic', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await focusTopic(page, 'Two')
    await host(page).evaluate((map: MindMap) => map.fold('a'))
    await expect(topic(page, 'Two')).toHaveCount(0)
    await expect(topic(page, 'Alpha')).toHaveAttribute('aria-selected', 'true')
    expect(await focusedId(page)).toBe('a')
  })
})

test.describe('events', () => {
  test('a fold is saved like an edit: before-change can veto it, and change carries the new map', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await record(page)
    await host(page).evaluate((map) =>
      map.addEventListener('before-change', (event) => {
        if ((event as CustomEvent<{ action: { node: { id: string } } }>).detail.action.node.id === 'b') event.preventDefault()
      }),
    )
    await focusTopic(page, 'Bravo')
    await page.keyboard.press(' ')
    await expect(topic(page, 'Four')).toBeVisible()
    await focusTopic(page, 'Alpha')
    await page.keyboard.press(' ')
    expect((await dataOf(page))!.children!.map((child) => child.collapsed)).toEqual([true, undefined])
    const logged = (await events(page)).filter((event) => event.type.endsWith('change') && event.detail.action)
    expect(logged.map((event) => [event.type, event.detail.action!.node.id])).toEqual([
      ['before-change', 'b'],
      ['before-change', 'a'],
      ['change', 'a'],
    ])
    expect(logged[2].detail.data!.children![0].collapsed).toBe(true)
  })

  test('select() under a folded topic unfolds it and selects the topic itself', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap({ ...small, children: [{ ...small.children![0], collapsed: true }, small.children![1]] }))
    await record(page)
    await host(page).evaluate((map: MindMap) => map.select('a2'))
    await expect(topic(page, 'Two')).toHaveAttribute('aria-selected', 'true')
    expect((await events(page)).map((event) => [event.type, event.detail.action?.type])).toEqual([
      ['before-change', 'expand'],
      ['change', 'expand'],
    ])
  })

  test('copy writes the topic and its subtopics as an indented list', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await focusTopic(page, 'Alpha')
    expect(await copy(page)).toBe('- Alpha\n  - One\n  - Two\n  - Three')
    await expect(status(page)).toHaveText('Copied 4 topics')
  })

  test('a map moved in the page still copies, once, and folds', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await host(page).evaluate((map) => {
      const parent = map.parentElement!
      map.remove()
      parent.append(map)
    })
    await settle(page)
    await focusTopic(page, 'Bravo')
    expect(await copy(page)).toBe('- Bravo\n  - Four')
    await page.keyboard.press(' ')
    await expect(topic(page, 'Four')).toHaveCount(0)
    // Out of the page, the map listens to nothing.
    const written = await host(page).evaluate((map) => {
      map.remove()
      const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true })
      document.dispatchEvent(event)
      return event.defaultPrevented
    })
    expect(written).toBe(false)
  })

  test('node-click fires on a click and on Enter', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await record(page)
    await topic(page, 'Three').click()
    expect(await focusedId(page)).toBe('a3')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Enter')
    const clicks = (await events(page)).filter((event) => event.type === 'node-click')
    expect(clicks.map((event) => event.detail.node!.id)).toEqual(['a3', 'a2'])
    expect(clicks[0].bubbles).toBe(true)
  })
})

test.describe('tab and focus', () => {
  test('Tab leaves, and the keys that edit a c2-mind-map-editor do nothing', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await focusTopic(page, 'Alpha')
    for (const key of ['Delete', 'F2', 'x', 'Insert', 'Alt+ArrowDown', 'ControlOrMeta+z']) await page.keyboard.press(key)
    await expect(host(page).getByRole('textbox')).toHaveCount(0)
    expect(await childLabels(page, 'root')).toEqual(['Alpha', 'Bravo'])
    expect(await childLabels(page, 'a')).toEqual(['One', 'Two', 'Three'])
    await page.keyboard.press('Tab')
    await expect(page.locator('#after')).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    expect(await focusedId(page)).toBe('a')
  })

  test('Tab and Shift+Tab leave after a click, a double click and a fold, and the app hears of no other focus', async ({ page, renderScenario, tab }) => {
    await render(page, renderScenario, mindMap(small))
    await page.locator('main').evaluate((main) => main.insertAdjacentHTML('afterbegin', '<button id="before">Before</button>'))
    await host(page).evaluate((map) => {
      const heard: string[] = []
      Object.assign(window, { heard })
      for (const type of ['focusin', 'focusout', 'focus', 'blur']) map.addEventListener(type, () => heard.push(type))
    })
    const presses = {
      click: () => topic(page, 'Alpha').click(),
      'double click': () => topic(page, 'Alpha').dblclick(),
      fold: () => topic(page, 'Alpha').locator('.toggle').click(),
    }
    for (const [name, press] of Object.entries(presses))
      for (const [backward, next] of [
        [false, '#after'],
        [true, '#before'],
      ] as const) {
        await press()
        expect(await focusedId(page), name).toBe('a')
        await page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0))
        await tab(backward)
        await expect(page.locator(next), `after a ${name}`).toBeFocused()
        expect((await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).sort()).toEqual(['blur', 'focusout'])
      }
  })

  test('Tab leaves after a click when the app stops the key, and after a first Tab the app used', async ({ page, renderScenario, tab }) => {
    await render(page, renderScenario, mindMap(small))
    await page.locator('main').evaluate((main: HTMLElement) => {
      let used = false
      main.addEventListener('keydown', (event) => {
        event.stopPropagation()
        if (event.code !== 'Tab' || used) return
        used = true
        event.preventDefault()
      })
    })
    await topic(page, 'Alpha').click()
    await tab()
    expect(await focusedId(page)).toBe('a')
    await tab()
    await expect(page.locator('#after')).toBeFocused()
  })

  test('a map shown only while it has the focus says so when Tab takes it away after a click', async ({ page, renderScenario, tab }) => {
    await render(page, renderScenario, mindMap(small))
    await topic(page, 'Alpha').click()
    expect(await focusedId(page)).toBe('a')
    await page.addStyleTag({ content: 'c2-mind-map:not(:focus-within) { visibility: hidden }' })
    await host(page).evaluate((map) => {
      map.addEventListener('focusout', () => (map.dataset.left = String(Number(map.dataset.left ?? 0) + 1)))
    })
    await tab()
    await expect(host(page)).toHaveAttribute('data-left', '1')
    await expect(host(page)).toBeHidden()
  })

  test('after a click, Tab starts from where a handler of the key moved the focus', async ({ page, renderScenario, tab }) => {
    await render(page, renderScenario, mindMap(small))
    await page.locator('main').evaluate((main: HTMLElement) => {
      main.insertAdjacentHTML('beforeend', '<button id="moved">Moved</button><button id="last">Last</button>')
      main.addEventListener('keydown', (event) => event.code === 'Tab' && main.querySelector<HTMLElement>('#moved')!.focus())
    })
    await topic(page, 'Alpha').click()
    await tab()
    await expect(page.locator('#last')).toBeFocused()
  })

  test('a double click and a pasted outline change nothing', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await topic(page, 'Alpha').dblclick()
    expect(await focusedId(page)).toBe('a')
    await paste(page, '- Ideas')
    await expect(host(page).getByRole('textbox')).toHaveCount(0)
    expect(await childLabels(page, 'a')).toEqual(['One', 'Two', 'Three'])
  })
})

test.describe('motion and extras', () => {
  test('an icon is drawn before the label and left out of the name; select() works from code', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap({ ...small, children: [{ ...small.children![0], icon: '🚀' }, small.children![1]] }, 'minimap controls'))
    await record(page)
    const alpha = topic(page, 'Alpha')
    await expect(alpha.locator('.icon')).toHaveText('🚀')
    await expect(alpha.locator('.icon')).toHaveAttribute('aria-hidden', 'true')
    await host(page).evaluate((map: MindMap) => map.select('b1'))
    await expect(topic(page, 'Four')).toHaveAttribute('aria-selected', 'true')
    // Selecting from code does not steal focus, and fires no selection-change.
    expect(await focusedId(page)).toBe(null)
    expect((await events(page)).some((event) => event.type === 'selection-change')).toBe(false)
    // The canvas passes `controls` and `minimap` on, and the minimap draws one box per topic.
    await expect(host(page).locator('c2-pan-zoom')).toHaveAttribute('controls', '')
    await expect(host(page).locator('svg.minimap rect.mini')).toHaveCount(7)
    await expect(host(page).getByRole('toolbar')).toBeVisible()
  })
})

test.describe('review fixes', () => {
  test('a branch colour from data must be colour syntax: url() and other values are ignored', async ({ page, renderScenario }) => {
    const evil = 'url(https://evil.example/x.svg#p)'
    await render(
      page,
      renderScenario,
      mindMap(
        {
          id: 'r',
          label: 'R',
          children: [
            { id: 'a', label: 'Evil', color: evil, children: [{ id: 'a1', label: 'Child' }] },
            { id: 'b', label: 'Var', color: 'var(--nope, #7c3aed)' },
          ],
        },
        'minimap',
      ),
    )
    const styles = await host(page).evaluate((map) =>
      [...map.shadowRoot!.querySelectorAll('[style]')].map((element) => element.getAttribute('style')).join(' '),
    )
    expect(styles).not.toContain('url(')
    // The palette colour stands in for the refused one; a valid colour expression is kept.
    await expect.poll(() => topic(page, 'Evil').evaluate((element) => getComputedStyle(element).borderTopColor)).toBe('rgb(2, 101, 220)')
    await expect.poll(() => topic(page, 'Var').evaluate((element) => getComputedStyle(element).borderTopColor)).toBe('rgb(124, 58, 237)')
  })

  test('first-level topics number their position in drawing order', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan))
    const positions = await host(page).evaluate((map) =>
      [...map.shadowRoot!.querySelectorAll('[role="treeitem"][aria-level="2"]')].map((item) => [
        item.getAttribute('aria-posinset'),
        item.getAttribute('aria-setsize'),
      ]),
    )
    expect(positions).toEqual([
      ['1', '4'],
      ['2', '4'],
      ['3', '4'],
      ['4', '4'],
    ])
  })
})

test.describe('second review fixes', () => {
  test('new data that folds the selected topic away selects its nearest drawn ancestor', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await focusTopic(page, 'Two')
    await host(page).evaluate(
      async (map: MindMap, data) => {
        map.data = data
        await map.updateComplete
      },
      { ...small, children: [{ ...small.children![0], collapsed: true }, small.children![1]] },
    )
    await settle(page)
    await expect(topic(page, 'Two')).toHaveCount(0)
    await expect(topic(page, 'Alpha')).toHaveAttribute('aria-selected', 'true')
    await expect(topic(page, 'Alpha')).toHaveAttribute('tabindex', '0')
  })

  test('counts take the singular in French', async ({ page, renderScenario }) => {
    await render(page, renderScenario, `<div lang="fr">${mindMap(small)}</div>`)
    await focusTopic(page, 'Bravo')
    await page.keyboard.press(' ')
    await expect(status(page)).toHaveText('Replié, 1 sujet masqué')
    await page.keyboard.press(' ')
    await focusTopic(page, 'Alpha')
    await page.keyboard.press(' ')
    await expect(status(page)).toHaveText('Replié, 3 sujets masqués')
  })
})

test('speaks the language of the page', async ({ page, renderScenario }) => {
  await render(page, renderScenario, `<div lang="fr">${mindMap(small).replace('label="Launch plan" ', '')}</div>`)
  await expect(host(page)).toHaveHostAria('aria-label', 'Carte mentale')
  await expect(host(page)).toHaveHostAria('aria-roledescription', 'carte mentale')
  await expect(topic(page, 'Alpha')).toHaveAttribute('aria-roledescription', 'sujet')
})

test.describe('on a page', () => {
  test('the wheel scrolls the page, Ctrl + wheel zooms, and gestures="pan" gives the wheel to the map', async ({ page, renderScenario }) => {
    await render(page, renderScenario, `${mindMap(plan)}<div style="height: 3000px"></div>`)
    const view = () => host(page).evaluate((map: MindMap) => map.panZoom!.view)
    const canvas = await box(host(page).locator('c2-pan-zoom'))
    await page.mouse.move(canvas.x + 60, canvas.y + 60)
    const before = await view()
    await page.mouse.wheel(0, 200)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
    expect(await view()).toEqual(before)
    await page.evaluate(() => scrollTo(0, 0))
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -100)
    await page.keyboard.up('Control')
    await expect.poll(async () => (await view()).zoom).toBeGreaterThan(before.zoom)
    await host(page).evaluate((map) => map.setAttribute('gestures', 'pan'))
    await settle(page)
    const { y } = await view()
    await page.mouse.wheel(0, 100)
    await expect.poll(async () => (await view()).y).toBeGreaterThan(y)
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })

  test('a map too large for a narrow box opens readable on its central topic', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan, 'style="width: 340px"'))
    const zoom = () => host(page).evaluate((map: MindMap) => map.panZoom!.zoom)
    await expect.poll(zoom).toBe(0.75)
    const canvas = await box(host(page).locator('c2-pan-zoom'))
    const root = await box(topic(page, 'Q3 launch'))
    expect(Math.abs(root.x + root.width / 2 - (canvas.x + canvas.width / 2))).toBeLessThan(2)
    // All of it when the app asks for that.
    await host(page).evaluate((map) => map.setAttribute('fit-min-zoom', '0'))
    await settle(page)
    await expect.poll(zoom).toBeLessThan(0.5)
  })

  test('the same map sent back by the app keeps the place, and another map opens on its central topic', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan, 'style="width: 340px"'))
    await host(page).evaluate((map: MindMap) => (map.panZoom!.view = { x: 0, y: 40, zoom: 1 }))
    const view = () => host(page).evaluate((map: MindMap) => map.panZoom!.view)
    const before = await view()
    await host(page).evaluate((map: MindMap) => (map.data = structuredClone(map.data)))
    await settle(page)
    expect(await view()).toEqual(before)
    // Another map with the same name in the middle, and nothing where this one was being read.
    await host(page).evaluate((map: MindMap) => {
      map.panZoom!.view = { x: 3000, y: 0, zoom: 1 }
      map.data = { id: 'root', label: 'Q3 launch', children: [{ id: 'only', label: 'Only' }] }
    })
    await settle(page)
    expect((await view()).x).toBeLessThan(500)
    await host(page).evaluate((map: MindMap) => (map.panZoom!.view = { x: 0, y: 40, zoom: 1 }))
    await host(page).evaluate((map: MindMap) => (map.data = { ...structuredClone(map.data)!, id: 'other', label: 'Q4 launch' }))
    await settle(page)
    expect(await view()).not.toEqual(before)
    expect(await host(page).evaluate((map: MindMap) => map.panZoom!.moved)).toBe(false)
  })

  test('another map with the same title and no ids opens on its central topic', async ({ page, renderScenario }) => {
    const untitled = (names: string[]) => ({ label: 'Untitled', children: names.map((label) => ({ label })) }) as unknown as MindMapNode
    await render(page, renderScenario, mindMap(untitled(['Red', 'Green', 'Blue']), 'style="width: 340px"'))
    await host(page).evaluate(
      (map: MindMap, data) => {
        map.panZoom!.zoomTo(3, { animate: false })
        map.data = data
      },
      untitled(['North', 'East', 'South']),
    )
    await settle(page)
    expect(await host(page).evaluate((map: MindMap) => map.panZoom!.moved)).toBe(false)
    expect(await host(page).evaluate((map: MindMap) => map.panZoom!.zoom)).toBeLessThanOrEqual(1)
  })

  test('a layout the app changes does not count as a move: the map is fitted again', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await host(page).evaluate((map: MindMap) => ((map.layout = 'left'), map.updateComplete))
    await settle(page)
    expect(await host(page).evaluate((map: MindMap) => map.panZoom!.moved)).toBe(false)
  })

  test('select() brings a topic into view, also when nothing else changes', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan, 'style="width: 340px"'))
    const inView = async () => {
      const [canvas, item] = [await box(host(page).locator('c2-pan-zoom')), await box(topic(page, 'Speakers'))]
      return item.x >= canvas.x && item.x + item.width <= canvas.x + canvas.width
    }
    expect(await inView()).toBe(false)
    await host(page).evaluate((map: MindMap) => map.select('speakers'))
    await expect.poll(inView).toBe(true)
  })

  // Everything on the right, so that folding the long branch narrows the board and moves nothing else.
  const right: MindMapNode = {
    id: 'root',
    label: 'Q3 launch',
    children: [
      { id: 'first', label: 'First', children: [{ id: 'deep', label: 'A long name', children: [{ id: 'end', label: 'The far end of it' }] }] },
      { id: 'second', label: 'Second' },
    ],
  }

  test("an edit from the app's own button keeps the place and the zoom", async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(right, 'layout="right" fit-min-zoom="0" style="width: 340px"'))
    const before = await box(topic(page, 'Q3 launch'))
    const zoom = () => host(page).evaluate((map: MindMap) => map.panZoom!.zoom)
    const zoomed = await zoom()
    await host(page).evaluate((map: MindMap) => map.fold('first'))
    await settle(page)
    await expect(topic(page, 'The far end of it')).toHaveCount(0)
    expect(await zoom()).toBe(zoomed)
    expect((await box(topic(page, 'Q3 launch'))).x).toBeCloseTo(before.x, 0)
  })

  test('a topic selected as the data arrives is in view once the map is drawn', async ({ page, renderScenario }) => {
    await render(page, renderScenario, '<c2-mind-map></c2-mind-map>')
    await host(page).evaluate((map: MindMap, data) => {
      const other = document.createElement('c2-mind-map') as MindMap
      other.style.width = '340px'
      other.setAttribute('layout', 'left')
      map.replaceWith(other)
      other.data = data
      // At the start of the board, where a view that is not measured yet seems to be.
      other.select('end')
    }, right)
    const inView = async () => {
      const [canvas, item] = [await box(host(page).locator('c2-pan-zoom')), await box(topic(page, 'The far end of it'))]
      return item.x >= canvas.x && item.x + item.width <= canvas.x + canvas.width
    }
    await expect.poll(inView).toBe(true)
  })

  const endInView = async (page: Page) => {
    const [canvas, item] = [await box(host(page).locator('c2-pan-zoom')), await box(topic(page, 'The far end of it'))]
    return item.x >= canvas.x && item.x + item.width <= canvas.x + canvas.width
  }

  test('a topic selected right after another map was set is in view', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(plan, 'layout="left" style="width: 340px"'))
    await host(page).evaluate((map: MindMap, data) => {
      map.data = { ...data, id: 'other' }
      map.select('end')
    }, right)
    await expect.poll(() => endInView(page)).toBe(true)
  })

  test('a topic selected just before the map moves in the page is in view', async ({ page, renderScenario }) => {
    await render(page, renderScenario, `<div>${mindMap(right, 'layout="left" style="width: 340px"')}</div>`)
    await host(page).evaluate(async (map: MindMap) => {
      map.select('end')
      await map.updateComplete
      const place = map.parentElement!
      map.remove()
      place.append(map)
    })
    await settle(page)
    await expect.poll(() => endInView(page)).toBe(true)
  })

  test('fit() called for a map that is still to be drawn shows all of it', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(right, 'style="width: 340px"'))
    const zoom = () => host(page).evaluate((map: MindMap) => map.panZoom!.zoom)
    await host(page).evaluate((map: MindMap, data) => {
      map.data = { ...data, id: 'other', label: 'Q4 launch' }
      map.fit()
    }, plan)
    await settle(page)
    await expect.poll(zoom).toBeLessThan(0.5)
    await host(page).evaluate((map: MindMap, data) => {
      const other = document.createElement('c2-mind-map') as MindMap
      other.style.width = '340px'
      map.replaceWith(other)
      other.data = data
      other.fit()
    }, plan)
    await settle(page)
    await expect.poll(zoom).toBeLessThan(0.5)
  })

  test('a topic selected while the view glides back to the first one is in view', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(right, 'layout="left" style="width: 340px"'))
    await host(page).evaluate(async (map: MindMap) => {
      map.fit()
      await new Promise((resolve) => setTimeout(resolve, 50))
      map.panZoom!.style.setProperty('--c2-pan-zoom--transition-duration', '200ms')
      map.panZoom!.reset({ animate: true })
      map.select('end')
      await new Promise((resolve) => setTimeout(resolve, 600))
    })
    await expect.poll(() => endInView(page)).toBe(true)
  })

  test('a topic selected in a hidden map is in view when the map shows', async ({ page, renderScenario }) => {
    await render(page, renderScenario, `<div hidden>${mindMap(right, 'layout="left" style="width: 340px"')}</div>`)
    await host(page).evaluate(async (map: MindMap) => {
      map.select('end')
      await map.updateComplete
      map.parentElement!.hidden = false
    })
    await settle(page)
    await expect.poll(() => endInView(page)).toBe(true)
  })

  test('a hidden map keeps its place when the same map comes back', async ({ page, renderScenario }) => {
    await render(page, renderScenario, `<div>${mindMap(right, 'style="width: 340px"')}</div>`)
    const view = () => host(page).evaluate((map: MindMap) => map.panZoom!.view)
    await host(page).evaluate((map: MindMap) => (map.panZoom!.view = { x: 30, y: 10, zoom: 1.5 }))
    const before = await view()
    await host(page).evaluate(async (map: MindMap) => {
      map.parentElement!.hidden = true
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      map.data = structuredClone(map.data)
      await map.updateComplete
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      map.parentElement!.hidden = false
    })
    await settle(page)
    const after = await view()
    expect(after.zoom).toBe(1.5)
    expect(after.x).toBeCloseTo(before.x, 0)
    expect(after.y).toBeCloseTo(before.y, 0)
  })

  test('selecting a topic in view does not count as a move', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMap(small))
    await host(page).evaluate((map: MindMap) => map.select('a'))
    await settle(page)
    expect(await host(page).evaluate((map: MindMap) => map.panZoom!.moved)).toBe(false)
  })

  test('a map folded before it was ever shown opens like any other', async ({ page, renderScenario }) => {
    await render(page, renderScenario, `<div hidden>${mindMap(plan, 'style="width: 340px"')}</div>`)
    await host(page).evaluate(async (map: MindMap) => {
      map.fold('sup')
      await map.updateComplete
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      map.parentElement!.hidden = false
    })
    await settle(page)
    await expect.poll(() => host(page).evaluate((map: MindMap) => map.panZoom!.zoom)).toBe(0.75)
    const [canvas, root] = [await box(host(page).locator('c2-pan-zoom')), await box(topic(page, 'Q3 launch'))]
    expect(Math.abs(root.x + root.width / 2 - (canvas.x + canvas.width / 2))).toBeLessThan(2)
  })
})
