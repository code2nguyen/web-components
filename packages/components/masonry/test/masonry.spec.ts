import { test, expect } from './fixture'
import type { Masonry } from '../src/masonry'

test('packs twelve mixed tiles within the container without overlap', async ({ page, scenario }) => {
  await scenario()
  await expect(page.locator('c2-masonry-item')).toHaveCount(12)
  const geometry = await page.locator('c2-masonry').evaluate((container) => {
    const box = container.getBoundingClientRect()
    const tiles = [...container.querySelectorAll('c2-masonry-item')].map((item) => item.getBoundingClientRect())
    return { width: box.width, height: box.height, tiles: tiles.map((rect) => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom })) }
  })
  expect(geometry.height).toBeGreaterThan(0)
  for (const [index, rect] of geometry.tiles.entries()) {
    expect(rect.right).toBeGreaterThan(rect.left)
    for (const other of geometry.tiles.slice(index + 1)) {
      expect(rect.right <= other.left || other.right <= rect.left || rect.bottom <= other.top || other.bottom <= rect.top).toBe(true)
    }
  }
})

test('re-packs after add, removal and span edits', async ({ page, scenario }) => {
  await scenario('small')
  const before = await page.locator('c2-masonry').boundingBox()
  await page.locator('c2-masonry').evaluate((container) => {
    const item = document.createElement('c2-masonry-item')
    item.setAttribute('item-id', 'added')
    item.setAttribute('rows', '20')
    item.textContent = 'Added card'
    container.append(item)
  })
  await expect(page.locator('c2-masonry-item')).toHaveCount(4)
  await expect.poll(async () => (await page.locator('c2-masonry').boundingBox())?.height).toBeGreaterThan(before!.height)
  await page.locator('c2-masonry').evaluate((container) => {
    container.querySelector('[item-id="added"]')?.remove()
    container.querySelector('c2-masonry-item')?.setAttribute('rows', '12')
  })
  await expect(page.locator('c2-masonry-item')).toHaveCount(3)
})

test('empty layout has no occupied rows', async ({ page, scenario }) => {
  await scenario('empty')
  await expect(page.locator('c2-masonry-item')).toHaveCount(0)
  await expect.poll(async () => (await page.locator('c2-masonry').boundingBox())?.height).toBe(0)
})

test('re-packs by container width without changing one shared order', async ({ page, scenario }) => {
  await scenario('small')
  const control = page.locator('.width-control')
  const item = page.locator('c2-masonry-item').first()
  await control.evaluate((element) => ((element as HTMLElement).style.width = '500px'))
  await expect.poll(() => item.evaluate((element) => element.getBoundingClientRect().width)).toBeGreaterThan(450)
  const narrowTop = await page.locator('c2-masonry-item').evaluateAll((items) => items.map((element) => element.getBoundingClientRect().top))
  expect(narrowTop).toEqual([...narrowTop].sort((a, b) => a - b))
  await control.evaluate((element) => ((element as HTMLElement).style.width = '800px'))
  await expect.poll(() => item.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThan(500)
  await control.evaluate((element) => ((element as HTMLElement).style.width = '1100px'))
  await expect.poll(() => item.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThan(500)
  await control.evaluate((element) => ((element as HTMLElement).style.width = '1400px'))
  await expect.poll(() => item.evaluate((element) => element.getBoundingClientRect().width)).toBeLessThan(500)
})

test('rejects an invalid application snapshot and reports it', async ({ page, scenario }) => {
  await scenario('small')
  const host = page.locator('c2-masonry')
  const reasons = await host.evaluate(async (host) => {
    const element = host as Masonry
    const seen: string[] = []
    element.addEventListener('layout-error', (event) => seen.push(event.detail.reason))
    element.layout = { version: 1, items: [{ id: 'tile-1', rows: -1, columns: { xs: 1, sm: 2, md: 2, lg: 2 } }] }
    await element.updateComplete
    await new Promise((resolve) => requestAnimationFrame(resolve))
    return seen
  })
  expect(reasons).toEqual(['invalid-layout'])
  await expect(host.locator('.tile')).toHaveCount(3)
})

test('a tile prepended to the DOM is placed first, not appended', async ({ page, scenario }) => {
  await scenario('small')
  await page.locator('.width-control').evaluate((element) => ((element as HTMLElement).style.width = '500px'))
  const order = () =>
    page.locator('c2-masonry-item').evaluateAll((items) =>
      items
        .map((item) => ({ id: item.getAttribute('item-id'), top: item.getBoundingClientRect().top }))
        .sort((a, b) => a.top - b.top)
        .map((item) => item.id),
    )
  await expect.poll(order).toEqual(['tile-1', 'tile-2', 'tile-3'])
  await page.locator('c2-masonry').evaluate((host) => {
    const item = document.createElement('c2-masonry-item')
    item.setAttribute('item-id', 'newest')
    item.textContent = 'Newest'
    host.prepend(item)
  })
  await expect.poll(order).toEqual(['newest', 'tile-1', 'tile-2', 'tile-3'])
})

test('authored child reordering repacks unless an application layout owns order', async ({ page, scenario }) => {
  await scenario('small')
  const control = page.locator('.width-control')
  await control.evaluate((element) => ((element as HTMLElement).style.width = '500px'))
  const order = () =>
    page.locator('c2-masonry-item').evaluateAll((items) =>
      items
        .map((item) => ({ id: item.getAttribute('item-id'), top: item.getBoundingClientRect().top }))
        .sort((a, b) => a.top - b.top)
        .map((item) => item.id),
    )
  await expect.poll(order).toEqual(['tile-1', 'tile-2', 'tile-3'])
  await page.locator('c2-masonry').evaluate((host) => host.append(host.firstElementChild!))
  await expect.poll(order).toEqual(['tile-2', 'tile-3', 'tile-1'])
  await page.locator('c2-masonry').evaluate((host) => {
    ;(host as HTMLElement & { layout: unknown }).layout = {
      version: 1,
      items: [
        { id: 'tile-3', rows: 11, columns: { xs: 1, sm: 3, md: 4, lg: 5 } },
        { id: 'tile-1', rows: 5, columns: { xs: 1, sm: 1, md: 2, lg: 3 } },
        { id: 'tile-2', rows: 8, columns: { xs: 1, sm: 2, md: 3, lg: 4 } },
      ],
    }
  })
  await expect.poll(order).toEqual(['tile-3', 'tile-1', 'tile-2'])
  await page.locator('c2-masonry').evaluate((host) => host.prepend(host.lastElementChild!))
  await expect.poll(order).toEqual(['tile-3', 'tile-1', 'tile-2'])
})

test('a bordered container selects breakpoints from content width', async ({ page, scenario }) => {
  await scenario('small')
  const control = page.locator('.width-control')
  await page.locator('c2-masonry').evaluate((host) => ((host as HTMLElement).style.border = '10px solid black'))
  const columns = () =>
    page
      .locator('c2-masonry')
      .evaluate((host) => getComputedStyle(host.shadowRoot!.querySelector<HTMLElement>('[part="grid"]')!).gridTemplateColumns.split(' ').length)
  await control.evaluate((element) => ((element as HTMLElement).style.width = '600px'))
  await expect.poll(columns).toBe(1)
  await control.evaluate((element) => ((element as HTMLElement).style.width = '620px'))
  await expect.poll(columns).toBe(6)
})

test('re-packs a 100-tile dashboard within one second after a span edit', async ({ page, scenario }) => {
  await scenario('small')
  await page.locator('c2-masonry').evaluate((host) => {
    for (let index = 4; index <= 100; index++) {
      const item = document.createElement('c2-masonry-item')
      item.setAttribute('item-id', `tile-${index}`)
      item.setAttribute('rows', String(3 + (index % 4)))
      item.setAttribute('cols', String(1 + (index % 3)))
      item.textContent = `Tile ${index}`
      host.append(item)
    }
  })
  await expect(page.locator('c2-masonry-item')).toHaveCount(100)
  await expect.poll(() => page.locator('c2-masonry').evaluate((host) => host.shadowRoot!.querySelectorAll('.tile').length)).toBe(100)
  const elapsed = await page.locator('c2-masonry').evaluate(async (host) => {
    const item = host.querySelector('c2-masonry-item')!
    const before = item.getBoundingClientRect().height
    const started = performance.now()
    item.setAttribute('rows', '15')
    await new Promise<void>((resolve, reject) => {
      const check = () => {
        if (item.getBoundingClientRect().height > before) resolve()
        else if (performance.now() - started > 1000) reject(new Error('100-tile repack took more than one second'))
        else requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    })
    return performance.now() - started
  })
  expect(elapsed).toBeLessThan(1000)
})

test('pinned tiles come first, in their own order, whatever order they are authored in', async ({ page, scenario }) => {
  await scenario('pinned')
  const order = () =>
    page
      .locator('c2-masonry')
      .evaluate((element) =>
        [...element.shadowRoot!.querySelectorAll<HTMLElement>('.tile[data-item-id]')]
          .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left)
          .map((tile) => tile.dataset.itemId),
      )
  await expect.poll(order).toEqual(['tile-2', 'tile-4', 'tile-1', 'tile-3'])
})

test('slotted actions show on hover and work', async ({ page, scenario }) => {
  await scenario('actions')
  const item = page.locator('c2-masonry-item').first()
  await expect(item.locator('[part="move-handle"]')).toHaveCount(0)
  await item.hover()
  await page.locator('#menu-1').click()
  await expect(page.locator('#menu-clicks')).toHaveText('1')
})

test('--c2-masonry-item__actions--opacity keeps the actions visible', async ({ page, scenario }) => {
  await scenario('actions')
  const item = page.locator('c2-masonry-item').first()
  await item.evaluate((element) => (element as HTMLElement).style.setProperty('--c2-masonry-item__actions--opacity', '1'))
  await expect(item.locator('[part="actions"]')).toHaveCSS('opacity', '1')
  await expect(page.locator('#menu-1')).toBeVisible()
})

test('adds no host attribute on connect, so server-rendered markup hydrates unchanged', async ({ page, scenario }) => {
  await scenario('small')
  await expect(page.locator('c2-masonry-item')).not.toHaveCount(0)
  await expect(page.locator('c2-masonry')).not.toHaveAttribute('tabindex')
})

// React reported the `slot` the container used to write on each item as a hydration mismatch.
test('places tiles without writing slot on its items, also after items change', async ({ page, scenario }) => {
  await scenario('small')
  const placed = () =>
    page
      .locator('c2-masonry')
      .evaluate((host) =>
        [...host.shadowRoot!.querySelectorAll('.tile')].map((tile) => tile.querySelector('slot')!.assignedElements()[0]?.getAttribute('item-id') ?? null),
      )
  await expect.poll(placed).toEqual(['tile-1', 'tile-2', 'tile-3'])
  await page.locator('c2-masonry').evaluate((host) => {
    const item = document.createElement('c2-masonry-item')
    item.setAttribute('item-id', 'newest')
    host.prepend(item)
    host.querySelector('[item-id="tile-2"]')!.remove()
  })
  await expect.poll(placed).toEqual(['newest', 'tile-1', 'tile-3'])
  await expect(page.locator('c2-masonry-item[slot]')).toHaveCount(0)
})

// Declarative shadow DOM (server rendering) always yields a named-mode shadow root, where `assign()` does nothing:
// the container then falls back to writing `slot`.
test('a server-rendered shadow root falls back to slot attributes', async ({ page, scenario }) => {
  await scenario('empty')
  await page
    .locator('main')
    .evaluate((main) =>
      main.setHTMLUnsafe(
        '<div style="width:800px"><c2-masonry id="ssr"><template shadowrootmode="open"></template><c2-masonry-item item-id="a">A</c2-masonry-item><c2-masonry-item item-id="b">B</c2-masonry-item></c2-masonry></div>',
      ),
    )
  await expect(page.locator('#ssr c2-masonry-item[item-id="a"]')).toHaveAttribute('slot', 'masonry-tile-0')
  await expect(page.locator('#ssr c2-masonry-item[item-id="b"]')).toBeVisible()
})

test('pinning a tile after it was placed moves it into the pinned group', async ({ page, scenario }) => {
  await scenario('pinned')
  const order = () =>
    page
      .locator('c2-masonry-item')
      .evaluateAll((items: Element[]) =>
        [...items]
          .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left)
          .map((item) => item.getAttribute('item-id')),
      )
  const before = await order()
  expect(before.slice(0, 2).sort()).toEqual(['tile-2', 'tile-4'])
  await page.locator('c2-masonry-item[item-id="tile-3"]').evaluate((item) => ((item as HTMLElement & { pinned: boolean }).pinned = true))
  await expect.poll(async () => (await order()).slice(0, 3).sort()).toEqual(['tile-2', 'tile-3', 'tile-4'])
})

test('lays its tiles out again after it is removed and added back', async ({ page, scenario }) => {
  await scenario('small')
  const placed = () =>
    page.locator('c2-masonry').evaluate((host) => [...host.shadowRoot!.querySelectorAll<HTMLElement>('.tile')].map((tile) => tile.dataset.itemId))
  await page.locator('c2-masonry').evaluate((host) => {
    const parent = host.parentElement!
    host.remove()
    host.firstElementChild!.remove()
    parent.append(host)
  })
  await expect.poll(placed).toEqual(['tile-2', 'tile-3'])
})

test('draws no edit control, and a press or a key on a tile moves nothing', async ({ page, scenario }) => {
  await scenario('small')
  const tile = page.locator('c2-masonry-item').first()
  await expect(tile.locator('[part="move-handle"], [part="controls"], button')).toHaveCount(0)
  await expect(page.locator('c2-masonry').getByRole('status')).toHaveCount(0)
  await expect(tile.getByRole('region', { name: 'Tile 1 content' })).toBeVisible()
  await tile.locator('[part="content"]').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  expect(await page.locator('c2-masonry .tile').evaluateAll((tiles) => tiles.map((entry) => entry.getAttribute('data-item-id')))).toEqual([
    'tile-1',
    'tile-2',
    'tile-3',
  ])
})
