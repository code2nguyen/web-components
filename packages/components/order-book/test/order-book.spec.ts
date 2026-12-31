import { test, expect, accessible, leavesAfterPress } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

type Book = HTMLElement & { applyDelta(delta: { bids?: [number, number][]; asks?: [number, number][] }): void; group: number; lastPrice?: number }

const BOOK = `bids='[[100.5, 1], [100, 2], [99.5, 0.5]]' asks='[["101", "1.5"], {"price": 101.5, "size": 1}, [102, 3]]'`

const book = (page: Page) => page.locator('c2-order-book')

/** Each drawn row's cells, top to bottom, with its side. */
const rows = (page: Page) =>
  book(page).evaluate((element) =>
    [...element.shadowRoot!.querySelectorAll<HTMLElement>('.row')].map((row) => [
      row.classList.contains('row--bid') ? 'bid' : 'ask',
      ...[...row.querySelectorAll('[role=rowheader], [role=cell]')].map((cell) => cell.textContent!.trim()),
    ]),
  )

test('stacks the asks over the bids, best prices at the spread, with cumulative totals and depth bars', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-order-book ${BOOK} base="BTC" quote="USD" size-precision="2"></c2-order-book>`)
  expect(await rows(page)).toEqual([
    ['ask', '102.0', '3.00', '5.50'],
    ['ask', '101.5', '1.00', '2.50'],
    ['ask', '101.0', '1.50', '1.50'],
    ['bid', '100.5', '1.00', '1.00'],
    ['bid', '100.0', '2.00', '3.00'],
    ['bid', '99.5', '0.50', '3.50'],
  ])
  await expect(book(page)).toHaveHostAria('role', 'region')
  await expect(book(page)).toHaveHostAria('aria-label', 'Order book')
  await expect(book(page).getByRole('table', { name: 'Asks' }).getByRole('columnheader')).toHaveText(['Price (USD)', 'Size (BTC)', 'Total'])
  await expect(book(page).getByRole('table', { name: 'Bids' })).toBeAttached()
  await expect(book(page).locator('.spread')).toHaveText(/Mid price\s*100\.75\s*Spread 0\.5 \(0\.496%\)/)
  // The deepest level drawn fills its row; the others are a share of it.
  const depth = await book(page).evaluate((element) =>
    [...element.shadowRoot!.querySelectorAll<HTMLElement>('.row')].map((row) => row.style.getPropertyValue('--_depth')),
  )
  expect(depth).toEqual(['1.0000', '0.4545', '0.2727', '0.1818', '0.5455', '0.6364'])
  await accessible(page)
})

test('applyDelta sets and removes levels, and flashes the ones that changed', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-order-book ${BOOK} size-precision="1"></c2-order-book>`)
  await book(page).evaluate(async (element: Book) => {
    element.applyDelta({ bids: [[100, 5]], asks: [[102, 0]] })
    element.applyDelta({ bids: [[99, 1]], asks: [[101, 0.5]] })
    await (element as unknown as { updateComplete: Promise<boolean> }).updateComplete
  })
  expect(await rows(page)).toEqual([
    ['ask', '101.5', '1.0', '1.5'],
    ['ask', '101.0', '0.5', '0.5'],
    ['bid', '100.5', '1.0', '1.0'],
    ['bid', '100.0', '5.0', '6.0'],
    ['bid', '99.5', '0.5', '6.5'],
    ['bid', '99.0', '1.0', '7.5'],
  ])
  await expect(book(page).locator('.row[data-key="bid:100"]')).toHaveClass(/flash-up-1/)
  await expect(book(page).locator('.row[data-key="ask:101"]')).toHaveClass(/flash-down-1/)
  await expect(book(page).locator('.row[data-key="bid:100.5"]')).not.toHaveClass(/flash/)
  // A second change to the same level switches the animation's name, so it plays again.
  await book(page).evaluate((element: Book) => element.applyDelta({ bids: [[100, 4]] }))
  await expect(book(page).locator('.row[data-key="bid:100"]')).toHaveClass(/flash-down-0/)
})

test('picking a price step merges levels: bids round down, asks round up', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-order-book ${BOOK} groups="0.5;1;5" group="0.5" size-precision="1"></c2-order-book>`)
  const changes = await page.evaluate(() => {
    const seen: number[] = []
    document.querySelector('c2-order-book')!.addEventListener('group-change', (event) => seen.push((event as CustomEvent<{ group: number }>).detail.group))
    ;(window as unknown as { seen: number[] }).seen = seen
    return seen.length
  })
  expect(changes).toBe(0)
  await book(page).getByRole('button', { name: 'Price grouping' }).click()
  await book(page).locator('c2-list-item', { hasText: '1' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: number[] }).seen)).toEqual([1])
  expect(await rows(page)).toEqual([
    ['ask', '102', '4.0', '5.5'],
    ['ask', '101', '1.5', '1.5'],
    ['bid', '100', '3.0', '3.0'],
    ['bid', '99', '0.5', '3.5'],
  ])
  // Regrouping is not trading: nothing flashes.
  await expect(book(page).locator('.row[class*=flash]')).toHaveCount(0)
})

test('one tab stop for the rows; arrows move, Enter and a click pick a price without bubbling', async ({ page, renderScenario }) => {
  // Text fields around the book: every engine tabs to them (WebKit skips buttons unless told to).
  await renderScenario(`<input aria-label="before" /><c2-order-book ${BOOK}></c2-order-book><input aria-label="after" />`)
  await page.evaluate(() => {
    const picks: unknown[] = []
    ;(window as unknown as { picks: unknown[] }).picks = picks
    document.querySelector('c2-order-book')!.addEventListener('price-select', (event) => picks.push((event as CustomEvent).detail))
    document.querySelector('main')!.addEventListener('price-select', () => picks.push('bubbled'))
  })
  await page.getByRole('textbox', { name: 'before' }).focus()
  await page.keyboard.press('Tab')
  await expect(book(page).locator('.row[data-key="ask:102"]')).toBeFocused()
  for (let step = 0; step < 3; step++) await page.keyboard.press('ArrowDown')
  await expect(book(page).locator('.row[data-key="bid:100.5"]')).toBeFocused()
  await page.keyboard.press('Enter')
  await book(page).locator('.row[data-key="ask:101.5"]').click()
  // A click moves the tab stop to the row it picked.
  await expect(book(page).locator('.row[data-key="ask:101.5"]')).toBeFocused()
  await expect(book(page).locator('.row[tabindex="0"]')).toHaveAttribute('data-key', 'ask:101.5')
  // The tab stop stays on the last row used: coming back from the field after the book lands on it.
  await page.getByRole('textbox', { name: 'after' }).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(book(page).locator('.row[data-key="ask:101.5"]')).toBeFocused()
  // One tab stop for the whole book, wherever focus went.
  await expect(book(page).locator('.row[tabindex="0"]')).toHaveCount(1)
  expect(await page.evaluate(() => (window as unknown as { picks: unknown[] }).picks)).toEqual([
    { side: 'bid', price: 100.5, size: 1, total: 1 },
    { side: 'ask', price: 101.5, size: 1, total: 2.5 },
  ])
})

test('side by side: bids end on their price; own orders are dotted; the last price points up or down', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-order-book ${BOOK} layout="split" base="BTC" own-prices="100;101.5" last-price="100.8" size-precision="1"></c2-order-book>`)
  await expect(book(page).getByRole('table', { name: 'Bids' }).getByRole('columnheader')).toHaveText(['Total', 'Size (BTC)', 'Bid'])
  await expect(book(page).getByRole('table', { name: 'Asks' }).getByRole('columnheader')).toHaveText(['Ask', 'Size (BTC)', 'Total'])
  // Cells in reading order: the bid's price is its last column.
  expect((await rows(page))[0]).toEqual(['bid', '1.0', '1.0', '100.5'])
  await expect(book(page).getByRole('rowheader', { name: /^100\.0\s*, your order$/ })).toBeVisible()
  await expect(book(page).getByRole('rowheader', { name: /^101\.5\s*, your order$/ })).toBeVisible()
  await expect(book(page).locator('.spread__price')).toHaveText(/Last price\s*100\.8$/)
  await book(page).evaluate((element: Book) => (element.lastPrice = 100.6))
  await expect(book(page).locator('.spread__price')).toHaveText(/100\.6\s*↓/)
  await expect(book(page).locator('.spread__price')).toHaveClass(/spread__price--down/)
  await book(page).evaluate((element: Book) => (element.lastPrice = 101))
  await expect(book(page).locator('.spread__price')).toHaveText(/101\.0\s*↑/)
  await accessible(page)
})

test('an empty book says it is waiting or empty; text follows the language', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-order-book loading></c2-order-book><div lang="fr"><c2-order-book id="fr" loading></c2-order-book></div>`)
  await expect(book(page).first().getByRole('status')).toHaveText('Waiting for the book…')
  await expect(page.locator('#fr').getByRole('status')).toHaveText('En attente du carnet…')
  await expect(page.locator('#fr')).toHaveHostAria('aria-label', 'Carnet d’ordres')
  await expect(book(page).first().locator('c2-spinner')).toBeVisible()
  await book(page)
    .first()
    .evaluate((element: HTMLElement & { loading: boolean }) => (element.loading = false))
  await expect(book(page).first().getByRole('status')).toHaveText('No orders')
  await expect(book(page).first().locator('c2-spinner')).toHaveCount(0)
  await accessible(page)
})

test('deltas sent in the same task as a snapshot land on it; a removed last price is the mid again', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-order-book last-price="100.8" size-precision="1"></c2-order-book>`)
  await book(page).evaluate(async (element: Book & { bids: unknown; asks: unknown; updateComplete: Promise<boolean> }) => {
    element.bids = [[100, 1]]
    element.asks = [[101, 1]]
    element.applyDelta({ bids: [[99, 2]], asks: [[101, 3]] })
    await element.updateComplete
  })
  expect(await rows(page)).toEqual([
    ['ask', '101', '3.0', '3.0'],
    ['bid', '100', '1.0', '1.0'],
    ['bid', '99', '2.0', '3.0'],
  ])
  await book(page).evaluate((element: HTMLElement) => element.removeAttribute('last-price'))
  await expect(book(page).locator('.spread__price')).toHaveText(/^Mid price\s*100\.5$/)
  await expect(book(page).locator('.spread__price')).not.toHaveClass(/spread__price--/)
})

test('Tab and Shift+Tab leave a price after a click on it', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-order-book ${BOOK}></c2-order-book>`)
  const row = book(page).locator('.row[data-key]').first()
  await leavesAfterPress(row, row.locator('> *').first(), tab)
})

test('side by side, the two sides stand one over the other where six columns have no room', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="room" style="width: 356px"><c2-order-book ${BOOK} own-prices="100" layout="split" size-precision="1"></c2-order-book></div>`)
  const sides = page.locator('c2-order-book .sides')
  // Short numbers fit, and longer ones that come later do not.
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await expect(sides).toHaveCount(1)
  await page.locator('c2-order-book').evaluate(
    (book) =>
      ((book as HTMLElement & { bids: number[][] }).bids = [
        [100.5, 1234567.8],
        [100, 2345678.9],
      ]),
  )
  await expect(page.locator('c2-order-book .book--stacked')).toBeVisible()
  await expect(sides).toHaveCount(0)
  const cut = await page.locator('c2-order-book .row > span').evaluateAll((cells) => cells.filter((cell) => cell.scrollWidth > cell.clientWidth).length)
  expect(cut).toBe(0)
  await page.locator('#room').evaluate((room) => (room.style.width = '640px'))
  await expect(sides).toHaveCount(1)
})

test('side by side, a book as wide as its numbers stays so, as it cuts none of them', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div style="display: flex; width: 1000px"><c2-order-book ${BOOK} own-prices="100.5" layout="split" size-precision="1"></c2-order-book></div>`,
  )
  await expect(page.locator('c2-order-book .sides')).toHaveCount(1)
  // The width is read in a frame of its own, twice to be sure that nothing moves any more.
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))))
  await expect(page.locator('c2-order-book .sides')).toHaveCount(1)
})

test('side by side, long prices with short sizes are not cut either', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div style="width: 356px"><c2-order-book layout="split" size-precision="1" price-precision="2" own-prices="104250.5" bids="[[104250.5,1.2],[104249.25,2.1]]" asks="[[104251.5,1.4],[104252.75,2.3]]"></c2-order-book></div>',
  )
  await expect(page.locator('c2-order-book .book--stacked')).toBeVisible()
})

test('side by side, a book that was too narrow for its numbers is side by side again once they fit', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div id="room" style="width: 420px"><c2-order-book layout="split" size-precision="4" bids="[[24.17,0.412],[24.16,1.18]]" asks="[[24.19,0.94],[24.2,1.66]]"></c2-order-book></div>',
  )
  const room = (width: number) => page.locator('#room').evaluate((element, width) => (element.style.width = `${width}px`), width)
  const [split, stacked] = [page.locator('c2-order-book .sides'), page.locator('c2-order-book .book--stacked')]
  await expect(split).toHaveCount(1)
  await room(280)
  await expect(stacked).toBeVisible()
  await room(420)
  await expect(split).toHaveCount(1)
  // One long size, which leaves the book again.
  const bids = (levels: number[][]) =>
    page.locator('c2-order-book').evaluate((book, levels) => ((book as HTMLElement & { bids: number[][] }).bids = levels), levels)
  await bids([[24.17, 12345678.9]])
  await expect(stacked).toBeVisible()
  await bids([[24.17, 0.4]])
  await expect(split).toHaveCount(1)
})

test('side by side, a live book does not turn over with each digit, and its row keeps the focus when it does', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div style="width: 400px"><c2-order-book layout="split" size-precision="4" bids="[[24.17,0.412],[24.16,1.18]]" asks="[[24.19,0.94],[24.2,1.66]]"></c2-order-book></div>',
  )
  const host = page.locator('c2-order-book')
  const [split, stacked] = [host.locator('.sides'), host.locator('.book--stacked')]
  const size = (value: number) =>
    host.evaluate(
      (book, value) =>
        ((book as HTMLElement & { bids: number[][] }).bids = [
          [24.17, value],
          [24.16, 0.1],
        ]),
      value,
    )
  await expect(split).toHaveCount(1)
  await host.locator('[data-key="ask:24.2"]').focus()
  // The first size, one digit longer each time, that has no room side by side.
  let digits = 1
  while (await split.count()) {
    await size(10 ** digits++)
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))))
  }
  await expect(stacked).toBeVisible()
  await expect(host.locator('[data-key="ask:24.2"]')).toBeFocused()
  // One digit less: it stays as it is.
  await size(10 ** (digits - 2))
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))))
  await expect(stacked).toBeVisible()
  await size(0.4)
  await expect(split).toHaveCount(1)
  await expect(host.locator('[data-key="ask:24.2"]')).toBeFocused()
})

test('side by side, a book as wide as its content is side by side again when its place grows back', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div id="room" style="display: flex; width: 1000px"><c2-order-book layout="split" size-precision="4" bids="[[24.17,0.412]]" asks="[[24.19,0.94]]"></c2-order-book></div>',
  )
  const room = (width: number) => page.locator('#room').evaluate((element, width) => (element.style.width = `${width}px`), width)
  const [split, stacked] = [page.locator('c2-order-book .sides'), page.locator('c2-order-book .book--stacked')]
  await expect(split).toHaveCount(1)
  await room(260)
  await expect(stacked).toBeVisible()
  expect((await page.locator('c2-order-book').boundingBox())!.width).toBeLessThanOrEqual(260)
  // Also with longer numbers than those it was stacked for.
  await page.locator('c2-order-book').evaluate((book) => ((book as HTMLElement & { bids: number[][] }).bids = [[24.17, 123456789.1234]]))
  await expect(page.locator('c2-order-book [data-key="bid:24.17"]')).toContainText('123')
  await room(1000)
  await expect(split).toHaveCount(1)
})

test('side by side, long numbers are not cut in a wider place either', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div style="width: 460px"><c2-order-book layout="split" size-precision="4" price-precision="2" own-prices="104250.5" bids="[[104250.5,12345.6789]]" asks="[[104251.5,23456.789]]"></c2-order-book></div>',
  )
  await expect(page.locator('c2-order-book .book--stacked')).toBeVisible()
})

test('side by side, larger digits are measured anew', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div style="width: 420px"><c2-order-book layout="split" size-precision="4" bids="[[24.17,0.412]]" asks="[[24.19,0.94]]"></c2-order-book></div>',
  )
  const host = page.locator('c2-order-book')
  await expect(host.locator('.sides')).toHaveCount(1)
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await host.evaluate((book: HTMLElement) => book.style.setProperty('--c2-order-book--font-size', '22px'))
  await expect(host.locator('.book--stacked')).toBeVisible()
})

test('side by side, the mark of an own price is counted with the price', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div id="room" style="width: 600px"><c2-order-book layout="split" size-precision="1" price-precision="2" bids="[[104250.5,1.2],[99.5,1.1]]" asks="[[104251.5,1.4]]"></c2-order-book></div>',
  )
  const host = page.locator('c2-order-book')
  const own = (price: string) => host.evaluate((book, price) => ((book as HTMLElement & { ownPrices: string[] }).ownPrices = [price]), price)
  const frames = () =>
    page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done())))))
  const room = async (width: number) => {
    await page.locator('#room').evaluate((element, width) => (element.style.width = `${width}px`), width)
    await frames()
  }
  const split = host.locator('.sides')
  await expect(split).toHaveCount(1)
  // The narrowest place that still holds the two sides.
  let width = 600
  while (width > 200 && (await split.count())) await room((width -= 4))
  await room(700)
  await expect(split).toHaveCount(1)
  await room(width + 4)
  await expect(split).toHaveCount(1)
  // On a short price the mark has room; on the longest it has not.
  await own('99.5')
  await frames()
  await expect(split).toHaveCount(1)
  await own('104250.5')
  await expect(host.locator('.book--stacked')).toBeVisible()
})

test('side by side, no number is cut at any width, down to where the sides stack', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div id="room"><c2-order-book layout="split" size-precision="4" bids="[[24.17,0.412],[24.16,18.193]]" asks="[[24.19,0.94],[24.2,18.173]]"></c2-order-book></div>',
  )
  const host = page.locator('c2-order-book')
  let cut = 0
  let width = 440
  for (; width > 240; width -= 1) {
    await page.locator('#room').evaluate(async (room, width) => {
      room.style.width = `${width}px`
      for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame)
    }, width)
    if (!(await host.locator('.sides').count())) break
    cut += await host.locator('.row > span').evaluateAll(
      (cells) =>
        cells.filter((cell) => {
          const range = document.createRange()
          range.selectNodeContents(cell)
          return range.getBoundingClientRect().width > cell.getBoundingClientRect().width + 0.1
        }).length,
    )
  }
  expect(cut).toBe(0)
  expect(width).toBeGreaterThan(240)
})

test('side by side, a book that turns over does not flash the levels that did not trade', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div id="room" style="width: 600px"><c2-order-book layout="split" size-precision="1" bids="[[24.17,1],[24.16,2]]" asks="[[24.19,1]]"></c2-order-book></div>',
  )
  const flashing = page.locator('c2-order-book [class*="flash-"]')
  await page.locator('c2-order-book').evaluate((book) => (book as HTMLElement & { applyDelta(delta: object): void }).applyDelta({ bids: [[24.17, 3]] }))
  await expect(flashing).toHaveCount(1)
  await page.locator('#room').evaluate((room) => (room.style.width = '220px'))
  await expect(page.locator('c2-order-book .book--stacked')).toBeVisible()
  await expect(flashing).toHaveCount(0)
})
