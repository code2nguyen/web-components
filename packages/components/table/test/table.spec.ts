import { checkDataRequests } from '../../../../tests/data-requests'
import { checkDataState } from '../../../../tests/data-state'
import { checkSelectionControls } from '../../../../tests/selection-controls'
import type { Page } from '@playwright/test'
import { test, expect, props, watch, accessible, slotPresenceMatrix, leavesAfterPress } from '../../../../tests/component-fixture'

test('toolbar presence reconciles initially and after later mutations', async ({ page, renderScenario }) => {
  const toolbar = page.locator('c2-table').locator('[part="toolbar"]')
  await slotPresenceMatrix(page, renderScenario, {
    markup: '<c2-table rows="[]"><span slot="toolbar" data-slot-presence-probe>Tools</span></c2-table>',
    host: 'c2-table',
    slot: 'toolbar',
    assertPresent: async (present) => (present ? expect(toolbar).toBeVisible() : expect(toolbar).toBeHidden()),
  })
})

const PEOPLE = [
  { id: '1', name: 'Ada Lovelace', team: 'Analytics', score: 128000 },
  { id: '2', name: 'Grace Hopper', team: 'Compilers', score: 96500 },
  { id: '3', name: 'Alan Turing', team: 'Research', score: 87200 },
]

const rows = JSON.stringify(PEOPLE).replace(/'/g, '&#39;')

const table = (attributes = '', columns = '') => `<c2-table style="height:240px;width:520px" row-key="id" rows='${rows}' ${attributes}>
  ${
    columns ||
    `<c2-table-column field="name" header="Name" width="200px"></c2-table-column>
  <c2-table-column field="team" header="Team" width="200px"></c2-table-column>
  <c2-table-column field="score" header="Score" width="200px" align="end" format="number"></c2-table-column>`
  }
</c2-table>`

test('renders a grid of the rows and columns it is given', async ({ page, renderScenario }) => {
  await renderScenario(table())
  await expect(page.getByRole('grid')).toBeVisible()
  await expect(page.getByRole('columnheader')).toHaveCount(3)
  await expect(page.getByRole('row')).toHaveCount(4)
  await expect(page.getByRole('gridcell').filter({ hasText: '128,000' })).toBeVisible()
  await accessible(page)
})

test('animate-updates interpolates numeric row fields before settling on the new snapshot', async ({ page, renderScenario }) => {
  await renderScenario(table('animate-updates update-duration="240"'))
  const observedScores = await page.locator('c2-table').evaluate(
    (element, nextRows) =>
      new Promise<number[]>((resolve, reject) => {
        const subject = element as HTMLElement & { rows: typeof nextRows }
        const scores: number[] = []
        const scoreCell = [...subject.shadowRoot!.querySelectorAll<HTMLElement>('[role="row"]')]
          .find((row) => row.textContent?.includes('Ada Lovelace'))!
          .querySelector<HTMLElement>('[role="gridcell"]:last-child')!

        const readScore = () => {
          const score = Number(scoreCell.textContent?.trim().replaceAll(',', ''))
          if (Number.isFinite(score) && score !== scores.at(-1)) scores.push(score)
          if (score === 256000) {
            observer.disconnect()
            clearTimeout(timeout)
            resolve(scores)
          }
        }
        const observer = new MutationObserver(readScore)
        const timeout = window.setTimeout(() => {
          observer.disconnect()
          reject(new Error(`Animation did not settle; observed ${scores.join(', ')}`))
        }, 1000)

        observer.observe(scoreCell, { childList: true, characterData: true, subtree: true })
        readScore()
        subject.rows = nextRows
      }),
    PEOPLE.map((person) => (person.id === '1' ? { ...person, score: 256000 } : person)),
  )

  expect(observedScores[0]).toBe(128000)
  expect(observedScores.at(-1)).toBe(256000)
  expect(observedScores.some((score) => score > 128000 && score < 256000)).toBe(true)
})

test('animate-updates expands additions, collapses deletions and marks modified row direction', async ({ page, renderScenario }) => {
  await renderScenario(table('animate-updates update-duration="240" highlight-updates update-highlight-field="score"'))
  const nextRows = [{ ...PEOPLE[0], score: 256000 }, PEOPLE[2], { id: '4', name: 'Katherine Johnson', team: 'Flight', score: 143000 }]

  const transition = await page.locator('c2-table').evaluate(async (element, rows) => {
    const subject = element as HTMLElement & {
      rows: typeof rows
      rowStyle: (context: { row: (typeof rows)[number] }) => Record<string, string>
      updateComplete: Promise<unknown>
    }
    subject.rowStyle = ({ row }) => ({ background: row.score >= 200000 ? 'rgb(240, 253, 244)' : 'transparent' })
    subject.rows = rows
    await subject.updateComplete
    // The virtualizer observes the longer transition list after the first render and schedules its expanded range.
    await subject.updateComplete

    const root = subject.shadowRoot!
    const text = (state: string) => root.querySelector(`[data-update-state="${state}"]`)?.textContent ?? ''
    return {
      increased: text('increased'),
      removed: text('removed'),
      added: text('added'),
    }
  }, nextRows)

  expect(transition).toEqual({
    increased: expect.stringContaining('Ada Lovelace'),
    removed: expect.stringContaining('Grace Hopper'),
    added: expect.stringContaining('Katherine Johnson'),
  })
  await expect(page.getByRole('row', { name: /Grace Hopper/ })).toHaveCount(0, { timeout: 1000 })
  await expect(page.getByRole('row', { name: /Katherine Johnson/ })).toBeVisible()
  await expect(page.locator('c2-table').locator('[data-row-key="1"]')).toHaveCSS('background-color', 'rgb(240, 253, 244)')
})

test('a pinned column stays put, header and cells together, while the rest scrolls', async ({ page, renderScenario }) => {
  await renderScenario(
    table(
      '',
      `<c2-table-column field="name" header="Name" width="220px" pinned="start"></c2-table-column>
  <c2-table-column field="team" header="Team" width="320px"></c2-table-column>
  <c2-table-column field="score" header="Score" width="320px" align="end" format="number" pinned="end"></c2-table-column>`,
    ),
  )
  const offsets = () =>
    page.locator('c2-table').evaluate((element) => {
      const root = element.shadowRoot!
      const position = (selector: string) => getComputedStyle(root.querySelector(selector)!).position
      const left = (selector: string) => Math.round(root.querySelector(selector)!.getBoundingClientRect().left)
      return {
        headerPosition: position('.row--header .cell--pinned'),
        cellPosition: position('.row:not(.row--header) .cell--pinned'),
        headerLeft: left('.row--header .cell--pinned'),
        cellLeft: left('.row:not(.row--header) .cell--pinned'),
      }
    })

  const before = await offsets()
  expect(before.headerPosition).toBe('sticky')
  expect(before.cellPosition).toBe('sticky')

  await page.locator('c2-table').evaluate((element) => {
    const viewport = element.shadowRoot!.querySelector('[part="viewport"]')!
    viewport.scrollLeft = 200
  })

  const after = await offsets()
  // The pinned column does not move, and its header never parts company with its cells.
  expect(after.headerLeft).toBe(before.headerLeft)
  expect(after.cellLeft).toBe(before.cellLeft)
  expect(after.headerLeft).toBe(after.cellLeft)
})

test('chains vertical scrolling to the page at the top of the table viewport', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="height: 800px"></div>${table()}<div style="height: 800px"></div>`)
  const host = page.locator('c2-table')
  await props(host, {
    rows: Array.from({ length: 40 }, (_, index) => ({ id: String(index), name: `Person ${index}`, team: 'Platform', score: index })),
  })

  const viewport = host.locator('[part="viewport"]')
  await viewport.evaluate((element) => (element.scrollTop = 0))
  await page.evaluate(() => window.scrollTo(0, 600))
  const pageTop = await page.evaluate(() => window.scrollY)

  await viewport.hover()
  await page.mouse.wheel(0, -200)

  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(pageTop)
  expect(await viewport.evaluate((element) => element.scrollTop)).toBe(0)
})

test('sort="field:asc" orders the rows before any click', async ({ page, renderScenario }) => {
  await renderScenario(table('sortable sort="score:asc"'))
  await expect(page.getByRole('row').nth(1)).toContainText('Alan Turing')

  // asc, then desc, then back to the order the rows came in.
  await page.getByRole('columnheader', { name: 'Score' }).click()
  await expect(page.getByRole('row').nth(1)).toContainText('Ada Lovelace')
  await page.getByRole('columnheader', { name: 'Score' }).click()
  await expect(page.getByRole('row').nth(1)).toContainText('Ada Lovelace')
  await expect(page.locator('c2-table')).toHaveJSProperty('sortModel', [])
})

test('checkbox selection starts from value and adds to it', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="multiple" checkbox-selection value="2"'))
  const host = page.locator('c2-table')
  await watch(host, 'selection-change')
  await expect(page.locator('[role="row"][aria-selected="true"]')).toHaveCount(1)

  // The checkbox adds to the selection; a plain row click replaces it.
  await page.getByRole('checkbox').nth(3).click()
  await expect(host).toHaveJSProperty('value', ['2', '3'])
  await expect(page.locator('[role="row"][aria-selected="true"]')).toHaveCount(2)

  await page.getByRole('row').nth(1).click()
  await expect(host).toHaveJSProperty('value', ['1'])
})

test('a selected row keeps its background under the pointer, and a plain row shows a hover', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="single" stripe'))
  const background = (index: number) =>
    page
      .getByRole('row')
      .nth(index)
      .evaluate((row) => getComputedStyle(row).backgroundColor)

  // Hover wins over the stripe, on an odd row as much as an even one.
  await page.getByRole('row').nth(2).hover()
  expect(await background(2)).toBe('rgb(244, 244, 245)')

  // Clicking leaves the pointer on the row: it must read as selected, not as hovered.
  await page.getByRole('row').nth(1).click()
  expect(await background(1)).toBe('rgb(226, 233, 253)')
  await page.getByRole('row').nth(2).hover()
  expect(await background(1)).toBe('rgb(237, 241, 254)')
  expect(await background(2)).toBe('rgb(244, 244, 245)')
})

test('columns are resizable by default, and resizable="false" turns it off', async ({ page, renderScenario }) => {
  await renderScenario(table())
  const resizers = () => page.locator('c2-table').evaluate((element) => element.shadowRoot!.querySelectorAll('.resizer').length)
  expect(await resizers()).toBe(3)

  await page.locator('c2-table').evaluate((element) => element.setAttribute('resizable', 'false'))
  await expect.poll(resizers).toBe(0)
})

test('a table-level sortable makes every column sortable', async ({ page, renderScenario }) => {
  await renderScenario(table('sortable'))
  // Nothing is sorted until a header is clicked, and no column carries `sortable` of its own.
  await expect(page.getByRole('columnheader', { name: 'Score' })).toHaveAttribute('aria-sort', 'none')

  await page.getByRole('columnheader', { name: 'Score' }).click()
  await expect(page.getByRole('columnheader', { name: 'Score' })).toHaveAttribute('aria-sort', 'ascending')
  await expect(page.getByRole('row').nth(1)).toContainText('Alan Turing')

  await page.getByRole('columnheader', { name: 'Score' }).click()
  await expect(page.getByRole('columnheader', { name: 'Score' })).toHaveAttribute('aria-sort', 'descending')
  await expect(page.getByRole('row').nth(1)).toContainText('Ada Lovelace')
})

test('a single column can be sortable while the table is not', async ({ page, renderScenario }) => {
  await renderScenario(
    table(
      '',
      `<c2-table-column field="name" header="Name" width="200px"></c2-table-column>
  <c2-table-column field="score" header="Score" width="200px" align="end" format="number" sortable></c2-table-column>`,
    ),
  )
  // The attribute is presence-based: only the column that carries it sorts.
  await expect(page.getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute('aria-sort', /.*/)
  await expect(page.getByRole('columnheader', { name: 'Score' })).toHaveAttribute('aria-sort', 'none')

  await page.getByRole('columnheader', { name: 'Score' }).click()
  await expect(page.getByRole('row').nth(1)).toContainText('Alan Turing')
})

test('the toolbar and footer slots appear only once something is in them', async ({ page, renderScenario }) => {
  await renderScenario(table())
  await expect(page.locator('c2-table').locator('[slot="toolbar"]')).toHaveCount(0)

  await renderScenario(
    table().replace('>\n  <c2-table-column', '>\n  <div slot="toolbar">Team scorecard</div>\n  <div slot="footer">3 people</div>\n  <c2-table-column'),
  )
  await expect(page.getByText('Team scorecard')).toBeVisible()
  await expect(page.getByText('3 people')).toBeVisible()
})

test('loading, empty and error replace the body', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table style="height:240px;width:520px" loading rows='[]'>
    <c2-table-column field="name" header="Name"></c2-table-column>
  </c2-table>`)
  await expect(page.locator('c2-table').locator('[slot="loading"]')).toHaveCount(0)
  await expect(page.getByRole('grid')).toBeVisible()

  await renderScenario(`<c2-table style="height:240px;width:520px" rows='[]' empty-message="Nothing here yet">
    <c2-table-column field="name" header="Name"></c2-table-column>
  </c2-table>`)
  await expect(page.getByText('Nothing here yet')).toBeVisible()

  await renderScenario(`<c2-table style="height:240px;width:520px" rows='[]' error="The service did not answer">
    <c2-table-column field="name" header="Name"></c2-table-column>
  </c2-table>`)
  await expect(page.getByText('The service did not answer')).toBeVisible()
})

// Three columns of 300px in a table of 360px: the messages belong in what is seen, not in the middle of the columns.
for (const [state, attributes, text] of [
  ['loading', 'loading', 'Loading the people, one moment please'],
  ['empty', '', 'No people match these filters, try another name'],
  ['error', 'error="Offline"', 'Could not load the people, check your connection'],
] as const)
  for (const direction of ['ltr', 'rtl'] as const)
    test(`the ${state} message stays in view when the columns are wider than the table (${direction})`, async ({ page, renderScenario }) => {
      await renderScenario(`<div dir="${direction}"><c2-table style="height:240px;width:360px" rows='[]' ${attributes}>
        <c2-table-column field="name" header="Name" width="300px"></c2-table-column>
        <c2-table-column field="team" header="Team" width="300px"></c2-table-column>
        <c2-table-column field="seen" header="Seen" width="300px"></c2-table-column>
        <span slot="${state}">${text}</span>
      </c2-table></div>`)
      const table = page.locator('c2-table')
      const message = page.getByText(text)
      /** How far the middle of the message is from the middle of the table, and how far it sticks out of it. */
      const place = async () => {
        const [box, frame] = [(await message.boundingBox())!, (await table.boundingBox())!]
        const outside = Math.max(0, frame.x - box.x, box.x + box.width - (frame.x + frame.width))
        return { off: Math.abs(Math.round(box.x + box.width / 2 - (frame.x + frame.width / 2))), outside }
      }
      await expect.poll(place).toEqual({ off: 0, outside: 0 })
      // It stays there while the headers are scrolled sideways, and follows the table when it gets narrower.
      await table.evaluate((element, sign) => element.shadowRoot!.querySelector('.viewport')!.scrollTo({ left: 400 * sign }), direction === 'rtl' ? -1 : 1)
      await expect.poll(place).toEqual({ off: 0, outside: 0 })
      await table.evaluate((element) => ((element as HTMLElement).style.width = '280px'))
      await expect.poll(place).toEqual({ off: 0, outside: 0 })
    })

const WIDE = `<c2-table-column field="name" header="Name" width="300px"></c2-table-column>
    <c2-table-column field="team" header="Team" width="300px"></c2-table-column>
    <c2-table-column field="seen" header="Seen" width="300px"></c2-table-column>`

test('placeholder rows in the loading slot keep to the columns, and scroll with them', async ({ page, renderScenario }) => {
  // As the docs describe them: full width, on the tracks of the columns.
  await renderScenario(`<c2-table style="width:360px;--c2-table__state--padding:0" rows='[]' loading>${WIDE}
    <div slot="loading" style="display:grid;grid-template-columns:repeat(3, 300px);width:100%"><i>a</i><i>b</i><i id="last">c</i></div>
  </c2-table>`)
  const table = page.locator('c2-table')
  const offset = () =>
    table.evaluate((element) => {
      const header = [...element.shadowRoot!.querySelectorAll('.cell--header')].at(-1)!
      return Math.abs(Math.round(element.querySelector('#last')!.getBoundingClientRect().left - header.getBoundingClientRect().left))
    })
  await expect.poll(offset).toBe(0)
  await table.evaluate((element) => element.shadowRoot!.querySelector('.viewport')!.scrollTo({ left: 500 }))
  await expect.poll(offset).toBe(0)
  // A message put in their place is centred in what is seen.
  await table.evaluate((element) => {
    element.shadowRoot!.querySelector('.viewport')!.scrollTo({ left: 0 })
    element.innerHTML = element.innerHTML.replace(/<div slot[\s\S]*<\/div>/, '<span slot="loading" id="text">Loading the people</span>')
  })
  const [frame, text] = [(await table.boundingBox())!, page.locator('#text')]
  await expect
    .poll(async () => {
      const box = (await text.boundingBox())!
      return Math.abs(Math.round(box.x + box.width / 2 - (frame.x + frame.width / 2)))
    })
    .toBe(0)
})

test('a loading message is measured again when columns arrive, and placeholders passed on by another element still count', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table style="width:360px" rows='[]' loading><span slot="loading">Loading the orders of the last twelve months, this can take a minute</span></c2-table><div id="app"></div>`,
  )
  const width = (selector: string) =>
    page.locator(selector).evaluate((element) => (element.shadowRoot ?? element).querySelector('.cell--state')!.getBoundingClientRect().width)
  // 360px less the borders of the table.
  await expect.poll(() => width('c2-table')).toBe(358)
  const columns = ['name', 'team', 'seen'].map((field) => ({ field, header: field, width: '200px' }))
  await page.locator('c2-table').evaluate((element, columns) => Object.assign(element, { columns }), columns)
  await expect.poll(() => width('c2-table')).toBe(358)
  // An app's own element that forwards its `loading` slot.
  const forwarded = await page.evaluate(async (columns) => {
    const app = document.querySelector('#app')!
    const root = app.attachShadow({ mode: 'open' })
    root.innerHTML = '<c2-table style="width:360px" loading><slot name="loading" slot="loading"></slot></c2-table>'
    app.innerHTML = '<div slot="loading" style="width:100%"><i>…</i></div>'
    const table = Object.assign(root.querySelector('c2-table')!, { rows: [], columns })
    for (let index = 0; index < 6; index++) await new Promise((resolve) => requestAnimationFrame(resolve))
    return table.shadowRoot!.querySelector('.cell--state')!.getBoundingClientRect().width
  }, columns)
  expect(forwarded).toBe(600)
})

test('a table inside the detail panel of another keeps its placeholder rows on its own columns', async ({ page, renderScenario }) => {
  const columns = ['name', 'team', 'seen'].map((field) => `<c2-table-column field="${field}" header="${field}" width="300px"></c2-table-column>`).join('')
  await renderScenario(`<c2-table id="outer" style="width:360px" row-key="id" detail-height="200" expanded-details='["1"]' loading rows='[]'>${columns}
    <div slot="detail:1"><c2-table id="inner" style="width:300px" loading rows='[]'>${columns}<div slot="loading" style="width:100%;height:20px"></div></c2-table></div>
  </c2-table>`)
  await page
    .locator('#outer')
    .evaluate((element) => Object.assign(element, { loading: false, rows: [{ id: '1', name: 'Mira', team: 'Design', seen: 'Today' }] }))
  const inner = page.locator('#inner')
  await expect(inner).toBeVisible()
  await expect.poll(() => inner.evaluate((element) => element.shadowRoot!.querySelector('.cell--state')!.getBoundingClientRect().width)).toBe(900)
})

test('placeholder rows keep to the columns however they are drawn', async ({ page, renderScenario }) => {
  const columns = ['name', 'team', 'seen'].map((field) => `<c2-table-column field="${field}" header="${field}" width="300px"></c2-table-column>`).join('')
  const contents = {
    scaled: '<div slot="loading" style="width:100%"></div>',
    spaced: '<div slot="loading" style="width:100%;margin:0 12px"></div>',
    capped: '<div slot="loading" style="width:100%;max-width:1200px"></div>',
    fixed: '<div slot="loading" style="flex:none;width:900px"></div>',
    boxless: '<span slot="loading" style="display:contents"></span>',
    late: '<late-rows slot="loading"></late-rows>',
  }
  await renderScenario(
    Object.entries(contents)
      .map(
        ([id, content]) =>
          `<div style="${id === 'scaled' ? 'transform:scale(0.2)' : ''}"><c2-table id="${id}" style="width:360px" loading rows='[]'>${columns}${content}</c2-table></div>`,
      )
      .join(''),
  )
  const widths = () =>
    page.evaluate(
      (ids) =>
        ids.map((id) => {
          const root = document.getElementById(id)!.shadowRoot!
          return [id, root.querySelector<HTMLElement>('.cell--state')!.offsetWidth, root.querySelector('.viewport')!.scrollWidth]
        }),
      Object.keys(contents),
    )
  const expected = Object.keys(contents).map((id) => [id, 900, 900])
  await expect.poll(widths).toEqual(expected)
  await page.evaluate(() => {
    customElements.define(
      'late-rows',
      class extends HTMLElement {
        constructor() {
          super()
          this.attachShadow({ mode: 'open' }).innerHTML = '<style>:host{display:block;width:100%;height:20px}</style>'
        }
      },
    )
    document.querySelector('#boxless span')!.innerHTML = '<div style="width:100%;height:20px"></div>'
  })
  for (let index = 0; index < 4; index++) await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
  expect(await widths()).toEqual(expected)
})

test('content that is wider than the table can be scrolled to, from its start to its end', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table style="width:360px" rows='[]'>${WIDE}<div slot="empty" id="art" style="flex:none;width:480px;height:40px">Nothing here yet</div></c2-table>`,
  )
  const place = () =>
    page.locator('c2-table').evaluate((element) => {
      const [art, viewport] = [element.querySelector('#art')!, element.shadowRoot!.querySelector('.viewport')!].map((entry) => entry.getBoundingClientRect())
      return { start: art.left >= viewport.left, end: art.right <= viewport.right }
    })
  await expect.poll(place).toEqual({ start: true, end: false })
  await page.locator('c2-table').evaluate((element) => element.shadowRoot!.querySelector('.viewport')!.scrollTo({ left: 9999 }))
  await expect.poll(place).toEqual({ start: false, end: true })
})

test('empty content that gets its size late can be scrolled to as well', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table style="width:360px;height:240px" rows='[]'>${WIDE}<div slot="empty" id="art" style="flex:none;width:80px;height:40px"></div></c2-table>`,
  )
  const cell = () => page.locator('c2-table').evaluate((element) => element.shadowRoot!.querySelector<HTMLElement>('.cell--state')!.offsetWidth)
  await expect.poll(cell).toBe(358)
  await page.locator('#art').evaluate((element) => (element.style.width = '480px'))
  await expect.poll(cell).toBe(900)
  await page.locator('#art').evaluate((element) => {
    element.insertAdjacentHTML('afterend', '<span slot="empty">Nothing here yet</span>')
    element.remove()
  })
  await expect.poll(cell).toBe(358)
})

test('a message that wraps in a table as high as its content causes no resize loop, and fits a table moved elsewhere', async ({ page, renderScenario }) => {
  await renderScenario('<div id="wide" style="width:900px"></div><div id="narrow" style="width:300px"></div>')
  const width = await page.evaluate(async () => {
    const errors: string[] = []
    window.addEventListener('error', (event) => errors.push(event.message))
    const frames = async (count: number) => {
      for (let index = 0; index < count; index++) await new Promise((resolve) => requestAnimationFrame(resolve))
    }
    const table = Object.assign(document.createElement('c2-table'), {
      rows: [],
      columns: ['name', 'team', 'seen'].map((field) => ({ field, header: field, width: '320px' })),
      error: 'Could not load the people, check your connection and try again in a moment',
    })
    document.querySelector('#narrow')!.append(table)
    await frames(6)
    document.querySelector<HTMLElement>('#narrow')!.style.width = '200px'
    await frames(6)
    document.querySelector('#wide')!.append(table)
    await frames(6)
    document.querySelector('#narrow')!.append(table)
    await frames(6)
    const state = table.shadowRoot!.querySelector('.cell--state')!.getBoundingClientRect().width
    return { errors, state, seen: table.shadowRoot!.querySelector('.viewport')!.clientWidth }
  })
  expect(width).toEqual({ errors: [], state: width.seen, seen: width.seen })
})

test('a message is still centred on columns that leave room in the table', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table style="height:240px;width:600px" rows='[]' empty-message="Nothing here yet">
    <c2-table-column field="name" header="Name" width="200px"></c2-table-column>
  </c2-table>`)
  const [text, cell] = await page.locator('c2-table').evaluate((element) => {
    const state = element.shadowRoot!.querySelector('.cell--state')!.getBoundingClientRect()
    const header = element.shadowRoot!.querySelector('.cell--header')!.getBoundingClientRect()
    return [state.width, header.width]
  })
  expect(text).toBe(cell)
})

// --- Paging with a slotted c2-table-pagination ------------------------------------------------------------------------
// The pager is never imported by the table: it announces itself when it connects and the table feeds it through the
// `@c2n/core` pager context. These assert the composition end to end, from the request contract to the rendered rows.

type PagedOptions = { total: number; pageSize: number; failAt?: number; manual?: boolean; pager?: boolean }

async function paged(page: Page, options: PagedOptions) {
  await page.evaluate((given) => window.tableScenario.usePagedSource(given), options)
}

const requests = (page: Page) => page.evaluate(() => window.tableScenario.requests())

test('a paged table asks its source for one page and renders it', async ({ page, renderScenario }) => {
  await renderScenario('')
  await paged(page, { total: 137, pageSize: 10 })
  expect(await requests(page)).toEqual([{ start: 0, count: 10, sort: [] }])
  await expect(page.locator('c2-table').locator('.row:not(.row--header):not(.row--state)')).toHaveCount(10)
  await accessible(page)
})

test('the slotted pager shows the table state without being configured', async ({ page, renderScenario }) => {
  await renderScenario('')
  await paged(page, { total: 137, pageSize: 10 })
  const pager = page.locator('c2-table-pagination')
  // Nothing in the markup sets these; they can only have come through the context.
  await expect(pager).toHaveJSProperty('totalItems', 137)
  await expect(pager).toHaveJSProperty('pageSize', 10)
  await expect(pager).toHaveJSProperty('page', 1)
  await expect(page.locator('c2-table')).toContainText('1–10 of 137')
})

test('moving the pager moves the table and asks for that page only', async ({ page, renderScenario }) => {
  await renderScenario('')
  await paged(page, { total: 137, pageSize: 10 })
  const table = page.locator('c2-table')
  await watch(table, 'page-change')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(table).toHaveJSProperty('page', 2)
  expect((await requests(page)).at(-1)).toEqual({ start: 10, count: 10, sort: [] })
  await expect(table).toContainText('11–20 of 137')
  // The table speaks for its pager: one event, from the table, not two.
  await expect(table).toHaveAttribute(
    'data-events',
    JSON.stringify([{ page: 2, previousPage: 1, pageSize: 10, pageCount: 14, start: 10, count: 10, totalRows: 137 }]),
  )
})

test('setting page from script drives the pager', async ({ page, renderScenario }) => {
  await renderScenario('')
  await paged(page, { total: 137, pageSize: 10 })
  await props(page.locator('c2-table'), { page: 5 })
  await expect(page.locator('c2-table-pagination')).toHaveJSProperty('page', 5)
  expect((await requests(page)).at(-1)).toEqual({ start: 40, count: 10, sort: [] })
})

test('sorting a paged table starts again at page one', async ({ page, renderScenario }) => {
  await renderScenario('')
  await paged(page, { total: 137, pageSize: 10 })
  await props(page.locator('c2-table'), { page: 6 })
  await page.getByRole('columnheader', { name: 'Score' }).click()
  await expect(page.locator('c2-table')).toHaveJSProperty('page', 1)
  const last = (await requests(page)).at(-1)!
  expect(last.start).toBe(0)
  expect(last.sort).toEqual([{ field: 'score', direction: 'asc' }])
})

test('a page that no longer exists settles on the last real one', async ({ page, renderScenario }) => {
  await renderScenario('')
  await paged(page, { total: 137, pageSize: 10 })
  await props(page.locator('c2-table'), { page: 14 })
  await page.evaluate(() => window.tableScenario.setTotal(35))
  await page.locator('c2-table').evaluate((table) => (table as HTMLElement & { refresh(): void }).refresh())
  await expect(page.locator('c2-table')).toHaveJSProperty('page', 4)
})

test('a page still loading shows skeletons, not the empty state', async ({ page, renderScenario }) => {
  await renderScenario('')
  await paged(page, { total: 137, pageSize: 10, manual: true })
  await page.evaluate(() => window.tableScenario.release())
  await props(page.locator('c2-table'), { page: 3 })
  const table = page.locator('c2-table')
  await expect(table.locator('.skeleton').first()).toBeVisible()
  await expect(table).not.toContainText('No rows')
  await page.evaluate(() => window.tableScenario.release())
  await expect(table.locator('.row:not(.row--header):not(.row--state)')).toHaveCount(10)
})

test('a failed page shows the error, and asking for another clears it', async ({ page, renderScenario }) => {
  await renderScenario('')
  await paged(page, { total: 137, pageSize: 10, failAt: 10 })
  const table = page.locator('c2-table')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(table).toContainText('The request failed')
  // `error` blocks every further fetch, so moving on has to clear it or the table is stuck for good.
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(table).toHaveJSProperty('error', '')
  await expect(table.locator('.row:not(.row--header):not(.row--state)')).toHaveCount(10)
})

const ROWS = '[{"id":"1","name":"Ada"},{"id":"2","name":"Grace"},{"id":"3","name":"Alan"},{"id":"4","name":"Radia"},{"id":"5","name":"Katherine"}]'

test('a table holding rows pages them in place, driven by the slotted pager', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-table row-key="id" rows='${ROWS}' style="height: 220px; width: 460px">
      <c2-table-column field="name" header="Name"></c2-table-column>
      <c2-table-pagination slot="footer" page-size="2" hide-page-size></c2-table-pagination>
    </c2-table>`)
  const table = page.locator('c2-table')
  const rows = table.locator('.row:not(.row--header):not(.row--state)')
  // The pager's own `page-size` is what turned paging on; nothing else is configured.
  await expect(table).toHaveJSProperty('paginated', true)
  await expect(table).toHaveJSProperty('pageSize', 2)
  await expect(page.locator('c2-table-pagination')).toHaveJSProperty('totalItems', 5)
  await expect(rows).toHaveCount(2)
  await expect(table).toContainText('Ada')

  await page.getByRole('button', { name: 'Next' }).click()
  await expect(table).toContainText('Alan')
  await expect(table).not.toContainText('Ada')

  // The last page is short, and the pager knows where it ends.
  await props(table, { page: 3 })
  await expect(rows).toHaveCount(1)
  await expect(table).toContainText('Katherine')
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
  await accessible(page)
})

test('sorting a client-paged table re-slices from the top', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-table row-key="id" sortable rows='${ROWS}' style="height: 220px; width: 460px">
      <c2-table-column field="name" header="Name" sortable></c2-table-column>
      <c2-table-pagination slot="footer" page-size="2" hide-page-size></c2-table-pagination>
    </c2-table>`)
  const table = page.locator('c2-table')
  await props(table, { page: 3 })
  await page.getByRole('columnheader', { name: 'Name' }).click()
  await expect(table).toHaveJSProperty('page', 1)
  await expect(table).toContainText('Ada')
})

test('a resizable column edge reads as a divider, and drags the column', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-table row-key="id" resizable rows='[{"id":"1","name":"Ada","team":"Analytics"}]' style="height: 160px; width: 420px">
      <c2-table-column field="name" header="Name" width="1fr"></c2-table-column>
      <c2-table-column field="team" header="Team" width="1fr"></c2-table-column>
    </c2-table>`)
  const table = page.locator('c2-table')
  const handle = () =>
    table.evaluate((element) => {
      const resizer = element.shadowRoot!.querySelector('.resizer')!
      const line = getComputedStyle(resizer, '::after')
      return { grab: Math.round(resizer.getBoundingClientRect().width), width: line.width, height: line.height, color: line.backgroundColor }
    })

  // At rest it is a hairline inset from the header's edges — the divider between two columns, not a slab of colour.
  // Widths are compared as numbers: a transition lands on sub-pixel values and the engines round differently.
  const rest = await handle()
  expect(rest.grab).toBe(9)
  expect(parseFloat(rest.width)).toBeLessThan(1.5)
  expect(parseFloat(rest.height)).toBeLessThan(30)
  expect(rest.color).toBe('rgb(228, 228, 231)')

  const box = await table.evaluate((element) => {
    const rect = element.shadowRoot!.querySelector('.resizer')!.getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  })
  await page.mouse.move(box.x, box.y)
  await expect.poll(async () => parseFloat((await handle()).height)).toBeGreaterThan(34)
  const hovered = await handle()
  expect(parseFloat(hovered.width)).toBeGreaterThan(1.5)
  // The accent, whichever way an engine rounds it mid-transition — WebKit lands a channel or two off.
  const [red, , blue] = hovered.color.match(/\d+/g)!.map(Number)
  expect(blue).toBeGreaterThan(red + 100)

  await watch(table, 'column-resize')
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y, { steps: 5 })
  await page.mouse.up()
  const events = JSON.parse((await table.getAttribute('data-events')) ?? '[]') as { field: string; width: number }[]
  expect(events).toHaveLength(1)
  expect(events[0].field).toBe('name')
  expect(events[0].width).toBeGreaterThan(60)
})

// The tree-table gallery's "Region / Stores / Revenue" card: resizing the one flexible column used to pin every track
// to pixels, so the grid shrank to the sum of its columns and left the rest of the table empty.
test('resizing the only flexible column keeps the grid filling the table', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-table row-key="id" rows='[{"id":"1","region":"North","stores":4,"revenue":120}]' style="height: 160px; width: 600px">
      <c2-table-column field="region" header="Region" width="minmax(200px, 2fr)"></c2-table-column>
      <c2-table-column field="stores" header="Stores" width="90px"></c2-table-column>
      <c2-table-column field="revenue" header="Revenue" width="140px"></c2-table-column>
    </c2-table>`)
  const table = page.locator('c2-table')
  const widths = () =>
    table.evaluate((element) => {
      const root = element.shadowRoot!
      const viewport = (root.querySelector('.grid')!.parentElement as HTMLElement).clientWidth
      const cells = [...root.querySelectorAll('.row--header [role="columnheader"]')].map((cell) => cell.getBoundingClientRect().width)
      return { columns: Math.round(cells.reduce((sum, width) => sum + width, 0)), viewport, cells: cells.map(Math.round) }
    })
  const before = await widths()
  expect(before.columns).toBe(before.viewport)

  const box = await table.evaluate((element) => {
    const rect = element.shadowRoot!.querySelector('.resizer')!.getBoundingClientRect()
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  })
  await page.mouse.move(box.x, box.y)
  await page.mouse.down()
  await page.mouse.move(box.x - 100, box.y, { steps: 5 })
  await page.mouse.up()

  // The region column took the dragged width, the last column took up the slack, and the columns still fill the table.
  await expect.poll(async () => (await widths()).cells[0]).toBeLessThan(before.cells[0] - 50)
  const after = await widths()
  expect(after.columns).toBe(after.viewport)
  expect(after.cells[1]).toBe(90)
  expect(after.cells[2]).toBeGreaterThan(140)
})

// A camelCase attribute in markup is lowercased by the parser, and by every framework that writes a *static*
// attribute — Angular's `rowKey="id"` and a server-rendered React `rowKey="id"` both reach the element as `rowkey`.
// The component does not observe it, so the value used to disappear without a trace; `@c2n/core/element-helper.js`
// forwards it to the real attribute and says so in one console line.
test('a lowercased camelCase attribute is forwarded to the real one, with a warning naming it', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text())
  })

  await renderScenario(
    `<c2-table style="height:240px;width:520px" rowkey="id" rows='${rows}'><c2-table-column field="name" header="Name"></c2-table-column></c2-table>`,
  )

  await expect(page.locator('c2-table')).toHaveJSProperty('rowKey', 'id')
  await expect(page.locator('c2-table')).toHaveAttribute('row-key', 'id')
  expect(warnings.some((warning) => warning.includes('<c2-table rowkey>') && warning.includes('row-key'))).toBe(true)
})

// Selection is announced on the table, not up the tree: five components fire `selection-change`, so a bubbling
// one would reach a listener meant for whatever the table is nested in.
test('selection-change does not reach an ancestor', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="wrapper">${table('selection="multiple" checkbox-selection')}</div>`)
  const wrapper = page.locator('#wrapper')
  await watch(wrapper, 'selection-change')
  const host = page.locator('c2-table')
  await watch(host, 'selection-change')

  await page
    .getByRole('row', { name: /Grace Hopper/ })
    .getByRole('checkbox')
    .click()

  await expect(host).not.toHaveAttribute('data-events', '[]')
  await expect(wrapper).toHaveAttribute('data-events', '[]')
})

// The framework-agnostic escape hatch for a cell body: `renderCell` is handed to Lit, so it cannot return JSX,
// an Angular template or a Vue node. A slot can hold whatever the consuming framework rendered.
test('a cell-slot column takes its body from a light-DOM child and falls back to the formatted value', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table style="height:240px;width:520px" row-key="id" rows='${rows}'>
    <c2-table-column field="name" header="Name" width="240px"></c2-table-column>
    <c2-table-column field="score" header="Score" width="240px" align="end" format="number" cell-slot></c2-table-column>
    <b slot="cell:1:score" data-testid="slotted">record</b>
  </c2-table>`)

  await expect(page.getByTestId('slotted')).toHaveText('record')
  // A slotted child is not in its row's text, so ask which row its slot sits in: line 1 is Grace Hopper.
  await expect.poll(() => page.getByTestId('slotted').evaluate((node) => node.assignedSlot?.closest<HTMLElement>('.row')?.dataset.rowKey)).toBe('2')
  // Line 0 has no child, so the column's own formatting still shows.
  await expect(page.getByRole('row', { name: /Ada Lovelace/ })).toContainText('128,000')
})

// Slots are named by display line, so a sort that keeps every key in the window still moves rows between lines:
// `range-change` fires with the new `rows` and the child named for line 0 lands in whatever row is now first.
test('sorting re-assigns cell slots by line and reports the new rows', async ({ page, renderScenario }) => {
  await renderScenario(
    table(
      '',
      `<c2-table-column field="name" header="Name" width="200px"></c2-table-column>
      <c2-table-column field="score" header="Score" width="200px" sortable cell-slot></c2-table-column>`,
    ),
  )
  const host = page.locator('c2-table')
  await host.evaluate((element) => {
    type Rendered = { line: number; key: string; row: { name: string } }
    const reports: Rendered[][] = []
    ;(window as unknown as { reports: Rendered[][] }).reports = reports
    const sync = (rendered: Rendered[]) => {
      for (const child of [...element.querySelectorAll('[slot^="cell:"]')]) child.remove()
      for (const { line, row } of rendered) {
        const child = document.createElement('i')
        child.slot = `cell:${line}:score`
        child.textContent = `line ${line}: ${row.name}`
        element.append(child)
      }
    }
    element.addEventListener('range-change', (event) => {
      const rendered = (event as CustomEvent<{ rows: Rendered[] }>).detail.rows
      reports.push(rendered)
      sync(rendered)
    })
    sync((element as HTMLElement & { renderedRange: { rows: Rendered[] } }).renderedRange.rows)
  })
  // The text the first displayed row shows through its slot: slotted children are not in the row's own text.
  const firstRowSlotted = () =>
    host.evaluate((element) => {
      const slot = element.shadowRoot!.querySelector('.row--body')!.querySelector('slot')!
      return slot
        .assignedNodes()
        .map((node) => node.textContent)
        .join('')
    })
  await expect.poll(firstRowSlotted).toBe('line 0: Ada Lovelace')

  await page.getByRole('columnheader', { name: 'Score' }).click()
  await expect(host.locator('.row--body').first()).toContainText('Alan Turing')
  await expect.poll(firstRowSlotted).toBe('line 0: Alan Turing')
  const last = await page.evaluate(() => {
    const reports = (window as unknown as { reports: { line: number; key: string }[][] }).reports
    return reports[reports.length - 1].map(({ line, key }) => `${line}:${key}`)
  })
  expect(last).toEqual(['0:3', '1:2', '2:1'])
})

test('redistributes an interactive cell slot after property-driven rows and columns update', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table style="height:240px;width:520px" row-key="id">
    <button slot="cell:1:action">Acknowledge</button>
  </c2-table>`)
  const host = page.locator('c2-table')
  await host.evaluate(async (element, nextRows) => {
    const table = element as HTMLElement & {
      rows: typeof nextRows
      columns: { field: string; header: string; cellSlot?: boolean }[]
      updateComplete: Promise<boolean>
    }
    table.columns = [
      { field: 'name', header: 'Name' },
      { field: 'action', header: 'Action', cellSlot: true },
    ]
    table.rows = nextRows
    await table.updateComplete
  }, PEOPLE)
  const action = page.getByRole('button', { name: 'Acknowledge' })
  await expect(action).toBeVisible()
  await action.click()
  await expect(action).toBeFocused()
})

test('retains a semantic static fallback in light DOM but hides it after upgrade', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table style="height:240px;width:520px" row-key="id" rows='${rows}'>
    <c2-table-column field="name" header="Name"></c2-table-column>
    <table slot="fallback" aria-label="Server fallback"><tbody><tr><td>Ada Lovelace</td></tr></tbody></table>
  </c2-table>`)
  const fallback = page.getByRole('table', { name: 'Server fallback' })
  await expect(fallback).toBeHidden()
  await expect(page.locator('c2-table > [slot="fallback"]')).toHaveCount(1)
  await expect(page.getByRole('grid')).toContainText('Ada Lovelace')
})

test('stable table parts style shared regions while dynamic cell slots stay consumer-owned', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table style="height:240px;width:520px" row-key="id" rows='${rows}'>
    <div slot="toolbar">Toolbar</div><div slot="footer">Footer</div>
    <c2-table-column field="score" header="Score" width="240px" cell-slot></c2-table-column>
    <b class="slot-probe" slot="cell:1:score">record</b>
  </c2-table>`)
  await page.addStyleTag({
    content: 'c2-table::part(toolbar){background:rgb(1,2,3)}c2-table::part(footer){background:rgb(4,5,6)}c2-table::part(state){background:rgb(7,8,9)}',
  })
  const host = page.locator('c2-table')
  await expect(host.locator('[part="toolbar"]')).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await expect(host.locator('[part="footer"]')).toHaveCSS('background-color', 'rgb(4, 5, 6)')
  await page.locator('.slot-probe').evaluate((node) => ((node as HTMLElement).style.color = 'rgb(10, 11, 12)'))
  await expect(page.locator('.slot-probe')).toHaveCSS('color', 'rgb(10, 11, 12)')
  await props(host, { rows: [] })
  await expect(host.locator('[part="state"]')).toHaveCSS('background-color', 'rgb(7, 8, 9)')
  await props(host, { loading: true })
  await expect(host.locator('[part="state"]')).toHaveCSS('background-color', 'rgb(7, 8, 9)')
  await props(host, { loading: false, error: 'Failed' })
  await expect(host.locator('[part="state"]')).toHaveCSS('background-color', 'rgb(7, 8, 9)')
})

test('a column opts out of the table sortable with sortable="false"', async ({ page, renderScenario }) => {
  await renderScenario(
    table(
      'sortable',
      `<c2-table-column field="name" header="Name" width="200px" sortable="false"></c2-table-column>
  <c2-table-column field="score" header="Score" width="200px" align="end" format="number"></c2-table-column>`,
    ),
  )
  // Absent inherits the table's `sortable`; the literal string "false" is the only way to express the third state.
  await expect(page.getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute('aria-sort', /.*/)
  await expect(page.getByRole('columnheader', { name: 'Score' })).toHaveAttribute('aria-sort', 'none')
})

test('rows assigned as a JSON string are parsed, so one binding works on the server and the client', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table style="height:240px;width:520px" row-key="id">
  <c2-table-column field="name" header="Name" width="260px"></c2-table-column>
  <c2-table-column field="team" header="Team" width="260px"></c2-table-column>
</c2-table>`)
  const host = page.locator('c2-table')
  await props(host, { rows: JSON.stringify(PEOPLE) })
  await expect(host).toHaveJSProperty('rows.0.name', 'Ada Lovelace')
  await expect(page.getByRole('row')).toHaveCount(4)
  await expect(page.getByRole('gridcell').filter({ hasText: 'Compilers' })).toBeVisible()
})

const LEDGER = Array.from({ length: 40 }, (_, index) => ({ id: String(index + 1), name: `Item ${index + 1}`, qty: index + 1, amount: 10.5 }))
const ledgerRows = JSON.stringify(LEDGER)

const ledger = (attributes = '', columns = '') => `<c2-table style="height:240px;width:520px" row-key="id" rows='${ledgerRows}' ${attributes}>
  ${
    columns ||
    `<c2-table-column field="name" header="Name" width="200px" summary-label="Total"></c2-table-column>
  <c2-table-column field="qty" header="Qty" width="120px" align="end" format="number" summary="sum"></c2-table-column>
  <c2-table-column field="amount" header="Amount" width="200px" align="end" format="currency" summary="sum"></c2-table-column>`
  }
</c2-table>`

const summaryCells = (page: Page) =>
  page.locator('c2-table').evaluate((element) =>
    [...element.shadowRoot!.querySelectorAll<HTMLElement>('[part~="summary-cell"]')].map((cell) => {
      const rect = cell.getBoundingClientRect()
      return { text: cell.textContent!.trim(), left: Math.round(rect.left), right: Math.round(rect.right), justify: getComputedStyle(cell).justifyContent }
    }),
  )

const headerCells = (page: Page) =>
  page.locator('c2-table').evaluate((element) =>
    [...element.shadowRoot!.querySelectorAll<HTMLElement>('[role="columnheader"]')].map((cell) => {
      const rect = cell.getBoundingClientRect()
      return { left: Math.round(rect.left), right: Math.round(rect.right) }
    }),
  )

test('a summary row totals each column in its own track, formatted like the column', async ({ page, renderScenario }) => {
  await renderScenario(ledger())
  const cells = await summaryCells(page)
  expect(cells.map((cell) => cell.text)).toEqual(['Total', '820', '$420.00'])
  // Same tracks as the header, and the column's alignment.
  expect(cells.map(({ left, right }) => ({ left, right }))).toEqual(await headerCells(page))
  // The same alignment under two names: newer browsers compute `flex-end` to `flow-end`.
  expect(cells[2].justify).toMatch(/^fl(ex|ow)-end$/)
  await expect(page.locator('c2-table').locator('[role="grid"]')).toHaveAttribute('aria-rowcount', '42')
  await expect(page.locator('c2-table').locator('[part="summary-row"]')).toHaveAttribute('aria-rowindex', '42')
  await accessible(page)
})

test('the summary row stays at the bottom of the viewport while the body scrolls', async ({ page, renderScenario }) => {
  await renderScenario(ledger())
  const bottoms = () =>
    page.locator('c2-table').evaluate((element) => {
      const root = element.shadowRoot!
      return {
        viewport: Math.round(root.querySelector('[part="viewport"]')!.getBoundingClientRect().bottom),
        summary: Math.round(root.querySelector('[part="summary-row"]')!.getBoundingClientRect().bottom),
      }
    })
  const before = await bottoms()
  expect(before.summary).toBeLessThanOrEqual(before.viewport)
  expect(before.viewport - before.summary).toBeLessThan(20)
  await page.locator('c2-table').evaluate((element) => (element.shadowRoot!.querySelector('[part="viewport"]')!.scrollTop = 300))
  expect(await bottoms()).toEqual(before)
})

test('a pinned column keeps its summary cell when the rest scrolls sideways', async ({ page, renderScenario }) => {
  await renderScenario(
    ledger(
      '',
      `<c2-table-column field="name" header="Name" width="220px" pinned="start" summary-label="Total"></c2-table-column>
  <c2-table-column field="qty" header="Qty" width="320px" summary="sum"></c2-table-column>
  <c2-table-column field="amount" header="Amount" width="320px" summary="sum"></c2-table-column>`,
    ),
  )
  const before = await summaryCells(page)
  await page.locator('c2-table').evaluate((element) => (element.shadowRoot!.querySelector('[part="viewport"]')!.scrollLeft = 200))
  const after = await summaryCells(page)
  expect(after[0].left).toBe(before[0].left)
  expect(after[1].left).toBe(before[1].left - 200)
})

test('summary values are keyed by column id, so two columns of one field keep their own', async ({ page, renderScenario }) => {
  await renderScenario(
    ledger(
      `summary-values='{"name": "All items", "amount-share": 1}'`,
      `<c2-table-column field="name" header="Name" width="200px"></c2-table-column>
  <c2-table-column field="amount" header="Amount" width="160px" format="currency" summary="avg"></c2-table-column>
  <c2-table-column column-id="amount-share" field="amount" header="Share" width="160px" format="percent" summary="sum"></c2-table-column>`,
    ),
  )
  // `summaryValues` wins over the aggregate of the column it names, and only that one.
  expect((await summaryCells(page)).map((cell) => cell.text)).toEqual(['All items', '$10.50', '100%'])
  await expect(page.locator('c2-table').locator('[part~="cell-amount-share"]').first()).toBeVisible()
})

test('a count is formatted as a number, and a function summary is formatted by the column', async ({ page, renderScenario }) => {
  await renderScenario(
    ledger(
      '',
      `<c2-table-column field="name" header="Name" width="200px" summary="count"></c2-table-column>
  <c2-table-column field="amount" header="Amount" width="200px" format="currency" summary="count"></c2-table-column>
  <c2-table-column field="qty" header="Qty" width="120px" format="number"></c2-table-column>`,
    ),
  )
  await page
    .locator('c2-table-column[field="qty"]')
    .evaluate((column) => ((column as HTMLElement & { summary: unknown }).summary = ({ rows }: { rows: { qty: number }[] }) => rows.length * 1000))
  await expect.poll(async () => (await summaryCells(page)).map((cell) => cell.text)).toEqual(['40', '40', '40,000'])
})

test('summary-span stretches a label across columns, and the keyboard moves between summary cells', async ({ page, renderScenario }) => {
  await renderScenario(
    ledger(
      '',
      `<c2-table-column field="id" header="ID" width="80px" summary-label="Total" summary-span="2"></c2-table-column>
  <c2-table-column field="name" header="Name" width="200px" summary="count"></c2-table-column>
  <c2-table-column field="qty" header="Qty" width="120px" summary="sum"></c2-table-column>`,
    ),
  )
  const cells = await summaryCells(page)
  const headers = await headerCells(page)
  expect(cells.map((cell) => cell.text)).toEqual(['Total', '820'])
  expect(cells[0]).toMatchObject({ left: headers[0].left, right: headers[1].right })
  await expect(page.locator('c2-table').locator('[part~="summary-cell"]').first()).toHaveAttribute('aria-colspan', '2')

  const active = () => page.locator('c2-table').evaluate((element) => element.shadowRoot!.activeElement?.textContent?.trim())
  await page.locator('c2-table').locator('[role="columnheader"]').first().focus()
  await page.keyboard.press('Control+End')
  expect(await active()).toBe('820')
  await page.keyboard.press('ArrowLeft')
  expect(await active()).toBe('Total')
  await page.keyboard.press('ArrowRight')
  expect(await active()).toBe('820')
  await page.keyboard.press('ArrowUp')
  expect(await active()).toBe('40')
  await page.keyboard.press('ArrowDown')
  expect(await active()).toBe('820')
})

test('focus() moves focus to the roving cell, so an app can hand focus back to the table', async ({ page, renderScenario }) => {
  await renderScenario(table())
  const host = page.locator('c2-table')
  const active = () => host.evaluate((element) => element.shadowRoot!.activeElement?.textContent?.trim())
  await host.evaluate((element) => element.focus())
  expect(await active()).toBe('Name')

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  expect(await active()).toBe('Grace Hopper')
  // Blur the focused cell itself: Firefox does not blur a shadow root's focus through its host.
  await host.evaluate((element) => (element.shadowRoot!.activeElement as HTMLElement | null)?.blur())
  expect(await active()).toBeUndefined()
  await host.evaluate((element) => element.focus())
  expect(await active()).toBe('Grace Hopper')
})

test('focus() before the first render focuses the roving cell once it exists', async ({ page, renderScenario }) => {
  await renderScenario('<div id="mount"></div>')
  await page.evaluate((markup) => {
    const mount = document.getElementById('mount')!
    mount.innerHTML = markup
    mount.querySelector('c2-table')!.focus()
  }, table())
  await expect.poll(() => page.locator('c2-table').evaluate((element) => element.shadowRoot!.activeElement?.textContent?.trim())).toBe('Name')
})

test('summary-scope="page" totals the page on show, and an empty table has no summary row', async ({ page, renderScenario }) => {
  await renderScenario(ledger('page-size="10" summary-scope="page"'))
  expect((await summaryCells(page))[1].text).toBe('55')
  await props(page.locator('c2-table'), { page: 2 })
  await expect.poll(async () => (await summaryCells(page))[1].text).toBe('155')
  await props(page.locator('c2-table'), { summaryScope: 'all' })
  await expect.poll(async () => (await summaryCells(page))[1].text).toBe('820')
  await props(page.locator('c2-table'), { rows: [] })
  await expect(page.locator('c2-table').locator('[part="summary-row"]')).toHaveCount(0)
})

test('a data source is not totalled from the rows it happens to hold; summaryValues carries its totals', async ({ page, renderScenario }) => {
  await renderScenario(ledger('', ''))
  await page.locator('c2-table').evaluate((element, source) => {
    const table = element as HTMLElement & { rows: unknown[]; dataSource: unknown; summaryValues: unknown }
    table.rows = []
    table.dataSource = { getRows: async ({ start, count }: { start: number; count: number }) => ({ rows: source.slice(start, start + count), total: 1000 }) }
  }, LEDGER)
  await expect.poll(async () => (await summaryCells(page)).map((cell) => cell.text)).toEqual(['Total', '', ''])
  await props(page.locator('c2-table'), { summaryValues: { qty: 500500 } })
  await expect.poll(async () => (await summaryCells(page)).map((cell) => cell.text)).toEqual(['Total', '500,500', ''])
})

const NUMERIC = [
  { id: 1, region: 'eu', sku: 'A', name: 'Anvil' },
  { id: 2, region: 'eu', sku: 'B', name: 'Bolt' },
  { id: 3, region: 'us', sku: 'A', name: 'Anvil US' },
]

const selectable = (attributes = '') => `<c2-table style="height:240px;width:520px" selection="multiple" rows='${JSON.stringify(NUMERIC)}' ${attributes}>
  <c2-table-column field="name" header="Name" width="200px" sortable></c2-table-column>
  <c2-table-column field="sku" header="SKU" width="200px"></c2-table-column>
</c2-table>`

const selectedNames = (page: Page) =>
  page
    .locator('c2-table')
    .evaluate((element) =>
      [...element.shadowRoot!.querySelectorAll('[role="row"][aria-selected="true"]')].map((row) => row.querySelector('[role="gridcell"]')!.textContent!.trim()),
    )

test('numeric keys assigned from script select their rows, stored as strings', async ({ page, renderScenario }) => {
  await renderScenario(selectable('row-key="id"'))
  const host = page.locator('c2-table')
  await props(host, { value: [1, 3] })
  await expect(host).toHaveJSProperty('value', ['1', '3'])
  await expect(host).toHaveAttribute('value', '1;3')
  expect(await selectedNames(page)).toEqual(['Anvil', 'Anvil US'])
})

test('row helpers select by row, and getRowKey builds a composite key', async ({ page, renderScenario }) => {
  await renderScenario(selectable())
  const host = page.locator('c2-table')
  await watch(host, 'selection-change')
  const result = await host.evaluate((element) => {
    type Row = { region: string; sku: string }
    const table = element as HTMLElement & {
      rows: Row[]
      getRowKey: (row: Row) => string
      keyOf: (row: Row) => string | undefined
      isSelected: (row: Row) => boolean
      selectRows: (rows: Row[], options?: { add?: boolean }) => void
      deselectRows: (rows: Row[]) => void
      value: string[]
    }
    table.getRowKey = (row) => `${row.region}:${row.sku}`
    const [first, second, third] = table.rows
    table.selectRows([first])
    table.selectRows([third], { add: true })
    const afterSelect = [...table.value]
    const selected = [table.isSelected(first), table.isSelected(second), table.isSelected(third)]
    table.deselectRows([first])
    return { key: table.keyOf(third), afterSelect, selected, afterDeselect: [...table.value], foreign: table.keyOf({ region: '', sku: '' }) }
  })
  expect(result).toEqual({ key: 'us:A', afterSelect: ['eu:A', 'us:A'], selected: [true, false, true], afterDeselect: ['us:A'], foreign: ':' })
  const events = JSON.parse((await host.getAttribute('data-events')) ?? '[]') as { value: string[] }[]
  expect(events.map((event) => event.value)).toEqual([['eu:A'], ['eu:A', 'us:A'], ['us:A']])
  expect(await selectedNames(page)).toEqual(['Anvil US'])
})

test('without a key, keyOf is the row position, and a selectable table warns once', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('[c2-table]')) warnings.push(message.text())
  })
  await renderScenario(selectable())
  const host = page.locator('c2-table')
  expect(
    await host.evaluate((element) =>
      (element as HTMLElement & { keyOf: (row: unknown) => string | undefined; rows: unknown[] }).keyOf((element as HTMLElement & { rows: unknown[] }).rows[2]),
    ),
  ).toBe('2')
  await props(host, { value: ['0'] })
  await props(host, { value: ['1'] })
  await expect.poll(() => warnings.length).toBe(1)
  expect(warnings[0]).toContain('row-key')

  warnings.length = 0
  await renderScenario(selectable('row-key="id"'))
  await props(page.locator('c2-table'), { value: ['1'] })
  expect(warnings).toEqual([])
})

test('clicking the selected row again clears it, in single and multiple selection', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="single"'))
  const host = page.locator('c2-table')
  await watch(host, 'selection-change')
  await page.getByRole('row').nth(1).click()
  await expect(host).toHaveJSProperty('value', ['1'])
  await page.getByRole('row').nth(1).click()
  await expect(host).toHaveJSProperty('value', [])
  const events = JSON.parse((await host.getAttribute('data-events')) ?? '[]') as { value: string[] }[]
  expect(events.map((event) => event.value)).toEqual([['1'], []])

  await renderScenario(table('selection="multiple" value="1;2"'))
  const multiple = page.locator('c2-table')
  // Several selected: a plain click narrows to that row, and a second click on it clears it.
  await page.getByRole('row').nth(1).click()
  await expect(multiple).toHaveJSProperty('value', ['1'])
  await page.getByRole('row').nth(1).click()
  await expect(multiple).toHaveJSProperty('value', [])
  // Enter follows the click, Space toggles.
  await page.getByRole('row').nth(2).getByRole('gridcell').first().click()
  await expect(multiple).toHaveJSProperty('value', ['2'])
  await page.keyboard.press('Enter')
  await expect(multiple).toHaveJSProperty('value', [])
  await page.keyboard.press(' ')
  await expect(multiple).toHaveJSProperty('value', ['2'])
})

test('a selected row paints its text with the selected colour, over a custom cell colour', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="single" value="2"'))
  await page.locator('c2-table').evaluate((element) => {
    const style = (element as HTMLElement).style
    style.setProperty('--c2-table__cell--color', 'rgb(200, 200, 200)')
    style.setProperty('--c2-table__row__selected--background', 'rgb(24, 24, 27)')
    style.setProperty('--c2-table__row__selected--color', 'rgb(255, 255, 255)')
  })
  const colors = () =>
    page
      .locator('c2-table')
      .evaluate((element) => [...element.shadowRoot!.querySelectorAll('.row--body')].map((row) => getComputedStyle(row.querySelector('.cell-content')!).color))
  expect(await colors()).toEqual(['rgb(200, 200, 200)', 'rgb(255, 255, 255)', 'rgb(200, 200, 200)'])
})

test('the grid takes its accessible name from the host aria-label and aria-labelledby, and follows changes', async ({ page, renderScenario }) => {
  await renderScenario(`<h2 id="people-heading">Team members</h2>${table('aria-label="People"')}`)
  const host = page.locator('c2-table')
  await expect(page.getByRole('grid', { name: 'People' })).toBeVisible()

  await host.evaluate((element) => element.setAttribute('aria-label', 'Staff'))
  await expect(page.getByRole('grid', { name: 'Staff' })).toBeVisible()

  // A light-DOM id cannot be resolved from the shadow root: the referenced text names the grid, and wins over aria-label.
  await host.evaluate((element) => element.setAttribute('aria-labelledby', 'people-heading'))
  await expect(page.getByRole('grid', { name: 'Team members' })).toBeVisible()

  await host.evaluate((element) => {
    element.removeAttribute('aria-labelledby')
    element.removeAttribute('aria-label')
  })
  await expect(page.getByRole('grid')).toHaveAccessibleName('')
  await accessible(page)
})

test('row-activate fires for a click and for Enter on a focused cell, not for controls inside a cell', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="none"'))
  const host = page.locator('c2-table')
  await host.evaluate((element) => {
    const events: unknown[] = []
    element.setAttribute('data-events', '[]')
    element.addEventListener('row-activate', (event) => {
      events.push({ ...(event as CustomEvent).detail, bubbles: event.bubbles })
      element.setAttribute('data-events', JSON.stringify(events))
    })
    // A button rendered in a cell keeps its click and its Enter.
    const column = element.querySelector('c2-table-column[field="team"]') as HTMLElement & { renderCell?: unknown }
    column.renderCell = ({ value }: { value: unknown }) => {
      const button = document.createElement('button')
      button.textContent = String(value)
      return button
    }
  })
  const events = async () => JSON.parse((await host.getAttribute('data-events')) ?? '[]') as Array<{ key: string; rowIndex: number; bubbles: boolean }>

  await page.getByRole('gridcell', { name: 'Grace Hopper' }).click()
  await expect.poll(async () => (await events()).map((event) => event.key)).toEqual(['2'])
  expect((await events())[0]).toMatchObject({ rowIndex: 1, bubbles: false })

  // The click focused that cell: arrow down to the next row and open it with Enter.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await events()).map((event) => event.key)).toEqual(['2', '3'])

  // Space does not activate; a control inside a cell keeps its click and Enter.
  await page.keyboard.press(' ')
  const button = page.getByRole('button', { name: 'Compilers' })
  await button.click()
  await button.press('Enter')
  expect((await events()).map((event) => event.key)).toEqual(['2', '3'])
})

test('a click on a DOM node that renderCell made fires row-activate', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="none"'))
  const host = page.locator('c2-table')
  await watch(host, 'row-activate')
  await host.evaluate((element) => {
    const column = element.querySelector('c2-table-column[field="name"]') as HTMLElement & { renderCell?: unknown }
    column.renderCell = ({ value }: { value: unknown }) => {
      const name = document.createElement('strong')
      name.textContent = String(value)
      return name
    }
  })
  const opened = async () => JSON.parse((await host.getAttribute('data-events')) ?? '[]').length
  // Pressing the node focuses its cell: the node must still be there when the button is released.
  await page.locator('strong', { hasText: 'Grace Hopper' }).click()
  await expect.poll(opened).toBe(1)
  await page.locator('strong', { hasText: 'Ada Lovelace' }).click()
  await expect.poll(opened).toBe(2)
  // A redraw the application asks for still calls the renderer, also in the same update as a focus that moved.
  await host.evaluate(async (element: HTMLElement & { rows: { name: string }[]; requestUpdate(): void }) => {
    const cells = [...element.shadowRoot!.querySelectorAll<HTMLElement>('[role="gridcell"][aria-colindex="1"]')]
    cells[2].focus()
    element.rows[0].name = 'Changed in place'
    element.requestUpdate()
  })
  await expect(page.locator('strong', { hasText: 'Changed in place' })).toBeVisible()
})

test('a click on a DOM node that renderHeader made sorts the column', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="none"'))
  const host = page.locator('c2-table')
  await host.evaluate((element) => {
    const column = element.querySelector('c2-table-column[field="name"]') as HTMLElement & { renderHeader?: unknown; sortable: boolean }
    column.sortable = true
    column.renderHeader = () => {
      const title = document.createElement('em')
      title.textContent = 'Full name'
      return title
    }
  })
  // Another cell first, so that the press on the header moves the focus.
  await page.getByRole('gridcell', { name: 'Grace Hopper' }).click()
  await page.locator('em', { hasText: 'Full name' }).click()
  await expect(page.getByRole('columnheader', { name: 'Full name' })).toHaveAttribute('aria-sort', 'ascending')
})

test('moving the focus leaves what renderCell drew: a list read once, and two columns of one field', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="none"'))
  await page.locator('c2-table').evaluate((element: HTMLElement & { columns?: unknown }) => {
    // What Lit's `map()` returns can be read once only.
    function* letters(value: unknown) {
      yield* String(value).split(' ')
    }
    const node = (text: string) => Object.assign(document.createElement('b'), { textContent: text })
    element.replaceChildren()
    element.columns = [
      { field: 'name', renderCell: ({ value }: { value: unknown }) => letters(value) },
      { field: 'team', renderCell: ({ value }: { value: unknown }) => node(`first ${value}`) },
      { field: 'team', renderCell: ({ value }: { value: unknown }) => node(`second ${value}`) },
    ]
  })
  const row = page.getByRole('row').filter({ hasText: 'second Compilers' })
  await expect(row.getByRole('gridcell')).toHaveText(['GraceHopper', 'first Compilers', 'second Compilers'])
  await page.getByText('first Research').click()
  await expect(page.getByRole('gridcell', { name: 'first Research' })).toHaveAttribute('tabindex', '0')
  await expect(row.getByRole('gridcell')).toHaveText(['GraceHopper', 'first Compilers', 'second Compilers'])
})

test('a renderCell that throws on one set of rows leaves the table able to show the next', async ({ page, renderScenario, expectedErrors }) => {
  expectedErrors.push('no owner')
  await renderScenario(table('selection="none"'))
  const host = page.locator('c2-table')
  const show = (rows: unknown[]) =>
    host.evaluate(async (element: HTMLElement & { rows: unknown[]; updateComplete: Promise<unknown> }, next) => {
      element.rows = next
      await element.updateComplete.catch(() => undefined)
    }, rows)
  await host.evaluate((element) => {
    const column = element.querySelector('c2-table-column[field="name"]') as HTMLElement & { renderCell?: unknown }
    column.renderCell = ({ row }: { row: { owner?: { name: string } | null } }) => {
      if (row.owner === null) throw new Error('no owner')
      return row.owner?.name
    }
  })
  await show([{ id: 1, owner: { name: 'One' } }])
  await expect(page.getByRole('gridcell', { name: 'One' })).toBeVisible()
  await show([
    { id: 2, owner: { name: 'Two' } },
    { id: 3, owner: null },
  ])
  // The old rows are still there, and pressing one is an update that only moves the focus.
  const kept = page.getByRole('gridcell', { name: 'One' })
  await kept.click()
  await host.evaluate((element: HTMLElement & { updateComplete: Promise<unknown> }) => element.updateComplete.catch(() => undefined))
  await expect(kept).toBeVisible()
  await show([{ id: 4, owner: { name: 'Four' } }])
  await expect(page.getByRole('gridcell', { name: 'Four' })).toBeVisible()
  await expect(page.getByRole('row')).toHaveCount(2)
})

test('in a selectable table, a click and Enter still fire row-activate as well as selecting', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="single"'))
  const host = page.locator('c2-table')
  await watch(host, 'row-activate')
  await page.getByRole('gridcell', { name: 'Ada Lovelace' }).click()
  await expect(host).toHaveJSProperty('value', ['1'])
  await page.keyboard.press('Enter')
  await expect.poll(async () => JSON.parse((await host.getAttribute('data-events')) ?? '[]').length).toBe(2)
  await expect(host).toHaveJSProperty('value', [])
})

test('a flexible column keeps its min-width when fixed columns fill a narrow table, which scrolls instead', async ({ page, renderScenario }) => {
  await renderScenario(
    table(
      '',
      `<c2-table-column field="name" header="Name" width="2fr" min-width="140"></c2-table-column>
  <c2-table-column field="team" header="Team" width="1fr"></c2-table-column>
  <c2-table-column field="score" header="Score" width="120px" align="end" format="number"></c2-table-column>`,
    ).replace('width:520px', 'width:240px'),
  )
  const layout = await page.locator('c2-table').evaluate((element) => {
    const headers = [...element.shadowRoot!.querySelectorAll<HTMLElement>('.row--header > *')]
    const viewport = element.shadowRoot!.querySelector<HTMLElement>('.viewport')!
    return {
      widths: headers.map((header) => Math.round(header.getBoundingClientRect().width)),
      scrolls: viewport.scrollWidth > viewport.clientWidth,
    }
  })
  expect(layout.widths[0]).toBeGreaterThanOrEqual(140)
  expect(layout.widths[1]).toBeGreaterThanOrEqual(64)
  expect(layout.scrolls).toBe(true)
})

test('its sticky header and pinned cells stay under a positioned element the page puts after the table', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="position:relative">
  ${table('selection="multiple" checkbox-selection')}
  <div id="overlay" style="position:absolute;inset:0;background:#fff">Totals</div>
</div>`)
  await expect(page.getByRole('row')).toHaveCount(4)
  const hits = await page.evaluate(() => {
    const grid = document.querySelector('c2-table')!.shadowRoot!
    // The selection column's header cell (sticky row and pinned column at once) and a pinned body cell.
    const cells = [grid.querySelector('.row--header .cell--pinned')!, grid.querySelector('.row--body .cell--pinned')!]
    return cells.map((cell) => {
      const box = cell.getBoundingClientRect()
      return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.id
    })
  })
  expect(hits).toEqual(['overlay', 'overlay'])
})

test('the empty message follows the page language, and an empty empty-message shows none', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr"><c2-table style="height:240px;width:520px" rows='[]'>
    <c2-table-column field="name" header="Nom"></c2-table-column>
  </c2-table></div>`)
  await expect(page.locator('c2-table').locator('slot[name="empty"]')).toHaveText('Aucune ligne')

  await renderScenario(`<c2-table style="height:240px;width:520px" rows='[]' empty-message="">
    <c2-table-column field="name" header="Name"></c2-table-column>
  </c2-table>`)
  await expect(page.locator('c2-table').locator('slot[name="empty"]')).toHaveText('')
})

test('a footer pager with its own total pages rows the app loads itself: the table leaves it alone', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table aria-label="Bookings"><c2-table-column field="n" header="N"></c2-table-column>
    <c2-pagination slot="footer" page-size="25" total-items="1500"></c2-pagination></c2-table>`)
  await page.locator('c2-table').evaluate((table: HTMLElement & { rows: unknown[] }) => (table.rows = Array.from({ length: 25 }, (_, n) => ({ n }))))
  const pager = page.locator('c2-pagination')
  await expect(page.locator('c2-table')).toHaveJSProperty('pageSize', 0)
  await expect(pager).toHaveJSProperty('totalItems', 1500)
  await expect(pager).toHaveJSProperty('pageCount', 60)
  await watch(pager, 'page-change')
  await page.getByRole('button', { name: 'Next' }).click()
  // The app hears the pager's own event and loads the next page itself.
  await expect(pager).toHaveJSProperty('page', 2)
  await expect(pager).toHaveAttribute('data-events', /"page":2/)
})

test('a footer pager given its total after it connected takes paging back from the table', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table aria-label="Bookings"><c2-table-column field="n" header="N"></c2-table-column>
    <c2-pagination slot="footer" page-size="25"></c2-pagination></c2-table>`)
  const table = page.locator('c2-table')
  const pager = page.locator('c2-pagination')
  // The table took the pager's size while the app's first fetch was out.
  await expect(table).toHaveJSProperty('pageSize', 25)
  await table.evaluate((element: HTMLElement & { rows: unknown[] }) => (element.rows = Array.from({ length: 25 }, (_, n) => ({ n }))))
  await pager.evaluate((element: HTMLElement & { totalItems: number }) => (element.totalItems = 1500))
  await expect(table).toHaveJSProperty('pageSize', 0)
  await expect(pager).toHaveJSProperty('totalItems', 1500)
  await expect(pager).toHaveJSProperty('pageCount', 60)
  await expect(page.getByRole('row')).toHaveCount(26)
})

test('a footer pager whose total-items the rows cover is still paged by the table', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table aria-label="Bookings"><c2-table-column field="n" header="N"></c2-table-column>
    <c2-pagination slot="footer" page-size="10" total-items="100"></c2-pagination></c2-table>`)
  const table = page.locator('c2-table')
  // The rows arrive after the pager connected, as from a script: the table pages them once they cover the total.
  await table.evaluate((element: HTMLElement & { rows: unknown[] }) => (element.rows = Array.from({ length: 100 }, (_, n) => ({ n }))))
  await expect(table).toHaveJSProperty('pageSize', 10)
  await expect(page.getByRole('row')).toHaveCount(11)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(table).toHaveJSProperty('page', 2)
  await expect(page.getByRole('row').nth(1)).toContainText('10')
})

test('a table with its own page-size keeps driving a footer pager given a total, across page changes', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table aria-label="Bookings" page-size="25"><c2-table-column field="n" header="N"></c2-table-column>
    <c2-pagination slot="footer" total-items="1500"></c2-pagination></c2-table>`)
  const table = page.locator('c2-table')
  const pager = page.locator('c2-pagination')
  await table.evaluate((element: HTMLElement & { rows: unknown[] }) => (element.rows = Array.from({ length: 100 }, (_, n) => ({ n }))))
  await expect(pager).toHaveJSProperty('pageCount', 4)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(table).toHaveJSProperty('page', 2)
  await expect(pager).toHaveJSProperty('totalItems', 100)
  await expect(pager).toHaveJSProperty('pageCount', 4)
})

test('direct focus in a virtual checkbox grid activates the focused row on Enter', async ({ page, renderScenario }) => {
  await renderScenario(table('selection="multiple" checkbox-selection virtual="always"'))
  const host = page.locator('c2-table')
  await watch(host, 'row-activate')
  const cell = page.getByRole('gridcell', { name: 'Grace Hopper' })
  await cell.focus()
  await expect(cell).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(host).toHaveJSProperty('value', ['2'])
  expect(JSON.parse((await host.getAttribute('data-events')) ?? '[]')).toMatchObject([{ key: '2' }])
})

test('shared selection controls commit once and value assignments stay silent', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table row-key="id" selection="multiple" rows='[{"id":"a"},{"id":"c"}]'><c2-table-column field="id"></c2-table-column></c2-table>`)
  await checkSelectionControls(page.locator('c2-table'))
})

test('data state reports committed changes and retries a failed first request', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table style="height:240px"></c2-table>')
  const host = page.locator('c2-table')
  await checkDataState(host)
  await host.evaluate((node) => {
    let calls = 0
    Object.assign(node, {
      dataSource: {
        getRows() {
          if (++calls === 1) throw new Error('')
          return Promise.resolve({ rows: [{ id: 'one' }], total: 1 })
        },
      },
    })
  })
  await expect(host).toHaveJSProperty('dataState', 'error')
  await host.evaluate((node) => (node as HTMLElement & { refresh(): void }).refresh())
  await expect(host).toHaveJSProperty('dataState', 'ready')
})

test('data request controls abort, refresh, retry and ignore stale replies', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table><c2-table-column field="name"></c2-table-column></c2-table>`)
  await checkDataRequests(page.locator('c2-table'))
})

test('moving pages aborts pending requests and preserves cached rows', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table page-size="2" row-key="id"><c2-table-column field="name"></c2-table-column></c2-table>')
  const host = page.locator('c2-table')
  await host.evaluate((node) => {
    let calls = 0
    Object.assign(node, {
      dataSource: {
        async getRows({ start, signal }: { start: number; signal: AbortSignal }) {
          node.setAttribute('data-calls', String(++calls))
          if (start === 2)
            await new Promise<void>((resolve) =>
              signal.addEventListener('abort', () => {
                node.setAttribute('data-aborted', 'yes')
                resolve()
              }),
            )
          return {
            total: 4,
            rows: [
              { id: start, name: 'Row ' + start },
              { id: start + 1, name: 'Row ' + (start + 1) },
            ],
          }
        },
      },
    })
  })
  await expect(host).toContainText('Row 0')
  await props(host, { page: 2 })
  await expect(host).toHaveAttribute('data-calls', '2')
  await props(host, { page: 1 })
  await expect(host).toHaveAttribute('data-aborted', 'yes')
  await expect(host).toContainText('Row 0')
  await expect(host).toHaveAttribute('data-calls', '2')
})

test('a remote page is loading until its rows arrive, and retry keeps the pages already loaded', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table page-size="5" aria-label="Orders"><c2-table-column field="id"></c2-table-column></c2-table>')
  const table = page.locator('c2-table')
  await table.evaluate((node) => {
    let failed = false
    const getRows = async ({ start }: { start: number }) => {
      node.dataset.asked = `${node.dataset.asked ?? ''} ${start}`
      if (start === 15 && !failed) {
        await new Promise((resolve) => node.addEventListener('fail', resolve, { once: true }))
        failed = true
        throw new Error('offline')
      }
      return { rows: Array.from({ length: 5 }, (_, index) => ({ id: start + index })), total: 100 }
    }
    Object.assign(node, { dataSource: { getRows } })
  })
  await expect(table).toHaveJSProperty('dataState', 'ready')
  await table.evaluate((node) => (node as HTMLElement & { goToPage(page: number): void }).goToPage(4))
  await expect(table).toHaveAttribute('data-asked', ' 0 15')
  await expect(table).toHaveJSProperty('dataState', 'loading')
  await table.evaluate((node) => node.dispatchEvent(new Event('fail')))
  await expect(table).toHaveJSProperty('dataState', 'error')
  await table.evaluate((node) => (node as HTMLElement & { retry(): void }).retry())
  await expect(table).toHaveJSProperty('dataState', 'ready')
  await table.evaluate((node) => (node as HTMLElement & { goToPage(page: number): void }).goToPage(1))
  await expect(table).toHaveJSProperty('dataState', 'ready')
  await expect(table).toHaveAttribute('data-asked', ' 0 15 15')
})

test('the pager keeps the focus and stays usable while a remote page loads', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table page-size="5" aria-label="Orders"><c2-table-column field="id"></c2-table-column></c2-table>')
  const table = page.locator('c2-table')
  await table.evaluate((node) => {
    const getRows = ({ start }: { start: number }) =>
      start ? new Promise(() => {}) : Promise.resolve({ rows: Array.from({ length: 5 }, (_, index) => ({ id: index })), total: 100 })
    Object.assign(node, { dataSource: { getRows } })
  })
  await expect(table).toHaveJSProperty('dataState', 'ready')
  const busy = await table.evaluate(async (node) => {
    const element = node as HTMLElement & { goToPage(page: number): void; updateComplete: Promise<unknown>; pager: { busy: boolean; page: number } }
    element.goToPage(2)
    await element.updateComplete
    return [element.pager.page, element.pager.busy]
  })
  expect(busy).toEqual([2, false])
  await expect(table).toHaveJSProperty('dataState', 'loading')
  // An error leaves the way to another page open, even when the application still has `loading` set.
  const failed = await table.evaluate(async (node) => {
    const element = node as HTMLElement & { updateComplete: Promise<unknown>; pager: { busy: boolean } }
    Object.assign(element, { loading: true, error: 'Offline' })
    await element.updateComplete
    return element.pager.busy
  })
  expect(failed).toBe(false)
})

test('retry in a scrolled remote table loads the failed rows in place', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table style="height:300px" virtual="true" aria-label="Orders"><c2-table-column field="id"></c2-table-column></c2-table>')
  const table = page.locator('c2-table')
  await table.evaluate((node) => {
    const states: string[] = []
    let failures = 0
    node.addEventListener('data-state-change', (event) => {
      states.push((event as CustomEvent<{ state: string }>).detail.state)
      node.dataset.states = states.join(' ')
    })
    const getRows = async ({ start, count }: { start: number; count: number }) => {
      node.dataset.asked = `${node.dataset.asked ?? ''} ${start}`
      if (start && !failures++) throw new Error('offline')
      return { rows: Array.from({ length: count }, (_, index) => ({ id: start + index })), total: 5000 }
    }
    Object.assign(node, { dataSource: { getRows } })
  })
  await expect(table).toHaveJSProperty('dataState', 'ready')
  const viewport = table.locator('.viewport')
  await viewport.evaluate((node) => (node.scrollTop = 60_000))
  await expect(table).toHaveJSProperty('dataState', 'error')
  await table.evaluate((node) => (node as HTMLElement & { retry(): void }).retry())
  await expect(table).toHaveJSProperty('dataState', 'ready')
  await expect(viewport).toHaveJSProperty('scrollTop', 60_000)
  await expect(table).toHaveAttribute('data-states', /ready error loading ready$/)
  expect((await table.getAttribute('data-asked'))!.match(/\b0\b/g)).toHaveLength(1)
})

test('retry reloads when the source reported its own error and answered with no rows', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table aria-label="Orders"><c2-table-column field="id"></c2-table-column></c2-table>')
  const host = page.locator('c2-table')
  await host.evaluate((node) => {
    let asked = 0
    const load = async () => {
      if (++asked > 1) return { rows: [{ id: 1, label: 'Row' }], total: 1 }
      Object.assign(node, { error: 'Offline' })
      return { rows: [], total: 0 }
    }
    Object.assign(node, { dataSource: { getRows: load } })
  })
  await expect(host).toHaveJSProperty('dataState', 'error')
  await host.evaluate((node) => (node as HTMLElement & { retry(): void }).retry())
  await expect(host).toHaveJSProperty('dataState', 'ready')
})

test('retry keeps the loaded pages when the source throws at once again', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table page-size="5" aria-label="Orders"><c2-table-column field="id"></c2-table-column></c2-table>')
  const table = page.locator('c2-table')
  await table.evaluate((node) => {
    const getRows = ({ start }: { start: number }) => {
      node.dataset.asked = `${node.dataset.asked ?? ''} ${start}`
      if (start) throw new Error('offline')
      return Promise.resolve({ rows: Array.from({ length: 5 }, (_, index) => ({ id: index })), total: 100 })
    }
    Object.assign(node, { dataSource: { getRows } })
  })
  await expect(table).toHaveJSProperty('dataState', 'ready')
  await table.evaluate((node) => (node as HTMLElement & { goToPage(page: number): void }).goToPage(2))
  await expect(table).toHaveJSProperty('dataState', 'error')
  await table.evaluate((node) => (node as HTMLElement & { retry(): void }).retry())
  await expect(table).toHaveJSProperty('dataState', 'error')
  await expect(table).toHaveAttribute('data-asked', ' 0 5 5')
  await expect(table).toHaveJSProperty('page', 2)
})

test('retry reloads for an error of the application with the text of an earlier request error', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table aria-label="Orders"><c2-table-column field="id"></c2-table-column></c2-table>')
  const host = page.locator('c2-table')
  await host.evaluate((node) => {
    let asked = 0
    const load = async () => {
      node.dataset.asked = String(++asked)
      if (asked === 1) return { rows: Array.from({ length: 100 }, (_, id) => ({ id, label: String(id) })), total: 200 }
      if (asked === 2) throw new Error('Failed to fetch')
      return { rows: Array.from({ length: 100 }, (_, id) => ({ id, label: String(id) })), total: 200 }
    }
    Object.assign(node, { blockSize: 100, dataSource: { getRows: load } })
  })
  await expect(host).toHaveJSProperty('dataState', 'ready')
  const retry = () => host.evaluate((node) => (node as HTMLElement & { retry(): void }).retry())
  await host.evaluate((node) => (node as HTMLElement & { refresh(): void }).refresh())
  await expect(host).toHaveJSProperty('dataState', 'error')
  await retry()
  await expect(host).toHaveJSProperty('dataState', 'ready')
  const asked = Number(await host.getAttribute('data-asked'))
  await host.evaluate((node) => Object.assign(node, { error: 'Failed to fetch' }))
  await expect(host).toHaveJSProperty('dataState', 'error')
  await retry()
  await expect(host).toHaveJSProperty('dataState', 'ready')
  expect(Number(await host.getAttribute('data-asked'))).toBeGreaterThan(asked)
})

test('retry reloads for an error of the application after paging away from a failed page', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table page-size="5" aria-label="Orders"><c2-table-column field="id"></c2-table-column></c2-table>')
  const table = page.locator('c2-table')
  await table.evaluate((node) => {
    const getRows = async ({ start }: { start: number }) => {
      node.dataset.asked = `${node.dataset.asked ?? ''} ${start}`
      if (start) throw new Error('offline')
      return { rows: Array.from({ length: 5 }, (_, index) => ({ id: index })), total: 100 }
    }
    Object.assign(node, { dataSource: { getRows } })
  })
  await expect(table).toHaveJSProperty('dataState', 'ready')
  const goTo = (target: number) => table.evaluate((node, target) => (node as HTMLElement & { goToPage(page: number): void }).goToPage(target), target)
  await goTo(3)
  await expect(table).toHaveJSProperty('dataState', 'error')
  await goTo(1)
  await expect(table).toHaveJSProperty('dataState', 'ready')
  await table.evaluate(async (node) => {
    const element = node as HTMLElement & { error: string; updateComplete: Promise<unknown>; retry(): void }
    element.error = 'offline'
    await element.updateComplete
    element.retry()
  })
  await expect(table).toHaveAttribute('data-asked', ' 0 10 0')
  await expect(table).toHaveJSProperty('dataState', 'ready')
})

test('sortModel reads a string assigned to the property, as JSON or field:direction', async ({ page, renderScenario }) => {
  await renderScenario(table('sortable'))
  const host = page.locator('c2-table')
  await props(host, { sortModel: '[{"field":"score","direction":"asc"}]' })
  await expect(page.getByRole('row').nth(1)).toContainText('Alan Turing')
  await props(host, { sortModel: 'name:desc' })
  await expect(page.getByRole('row').nth(1)).toContainText('Grace Hopper')
})

test('Tab and Shift+Tab leave a cell after a click on what a renderer drew in it', async ({ page, renderScenario, tab }) => {
  await renderScenario(table())
  await page.locator('c2-table-column[field="team"]').evaluate((column) => {
    const cell = ({ value }: { value: unknown }) => Object.assign(document.createElement('strong'), { textContent: String(value) })
    Object.assign(column, { renderCell: cell })
  })
  const cell = page.getByRole('gridcell').filter({ hasText: 'Compilers' })
  await leavesAfterPress(cell, cell.locator('strong'), tab)
})
