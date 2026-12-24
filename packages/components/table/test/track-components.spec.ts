import type { Page } from '@playwright/test'
import type { Table } from '../src/table'
import { test, expect } from '../../../../tests/component-fixture'

// `trackComponents` of `@c2n/core`, with real components: which of their events an application hears.

type Tracking = typeof import('./track-components')

const call = <K extends 'start' | 'end' | 'appPanel'>(page: Page, name: K, ...args: Parameters<Tracking[K]>) =>
  page.evaluate(
    async ([key, values]) => {
      const module = (await import('/packages/components/table/test/track-components.ts' as string)) as Record<string, (...args: unknown[]) => void>
      module[key](...values)
    },
    [name, args] as [string, unknown[]],
  )

const usages = (page: Page) =>
  page.evaluate(async () =>
    ((await import('/packages/components/table/test/track-components.ts' as string)) as Tracking).usages.map(({ event, component, name }) => [
      component,
      event,
      name ?? '',
    ]),
  )

/** Opens the scenario with the other components loaded, then draws `html` in it. */
async function open(page: Page, renderScenario: (html: string) => Promise<void>, html: string) {
  await renderScenario('')
  await call(page, 'end')
  await page.locator('main').evaluate(async (main, markup) => {
    main.innerHTML = markup
    await Promise.all([...main.querySelectorAll('*')].map((element) => (element as Element & { updateComplete?: Promise<boolean> }).updateComplete))
  }, html)
}

async function table(page: Page, tag = 'c2-table') {
  await page.locator(tag).evaluate(async (element: Table) => {
    element.columns = [{ field: 'name', header: 'Name', sortable: true }]
    element.rows = [{ name: 'Ada' }, { name: 'Grace' }]
    await element.updateComplete
  })
}

test('reports what a table fires and nothing from its parts', async ({ page, renderScenario }) => {
  await open(
    page,
    renderScenario,
    '<section data-track="orders"><c2-table row-key="name" selection="multiple" checkbox-selection aria-label="Orders"></c2-table></section>',
  )
  await table(page)
  await call(page, 'start', ['change', 'input', 'click', 'sort-change', 'selection-change'])
  await page.getByRole('columnheader', { name: 'Name' }).click()
  await expect.poll(() => usages(page)).toEqual([['c2-table', 'sort-change', 'orders']])
  // The checkbox in the row fires `change` too. `selection-change` does not bubble, and is heard all the same.
  await page.getByRole('checkbox').last().click()
  await expect
    .poll(() => usages(page))
    .toEqual([
      ['c2-table', 'sort-change', 'orders'],
      ['c2-table', 'selection-change', 'orders'],
    ])
})

test('reports clicks on buttons that work, by mouse and keyboard, with the nearest name', async ({ page, renderScenario }) => {
  await open(
    page,
    renderScenario,
    `<div data-track="toolbar">
    <c2-button data-track="export"><svg slot="prefix-icon" width="16" height="16"><rect width="16" height="16"></rect></svg>Export</c2-button>
    <c2-button>Print</c2-button>
    <c2-button disabled>Off</c2-button>
    <c2-button running>Busy</c2-button>
    <button>Native</button>
    <p>Text</p>
  </div>`,
  )
  await call(page, 'start', ['click'])
  await page.locator('rect').click()
  await page.getByRole('button', { name: 'Print' }).press('Enter')
  await page.getByText('Off').click({ force: true })
  await page.getByText('Busy').click({ force: true })
  await page.getByRole('button', { name: 'Native' }).click()
  await page.getByText('Text').click()
  expect(await usages(page)).toEqual([
    ['c2-button', 'click', 'export'],
    ['c2-button', 'click', 'toolbar'],
  ])
})

test('holds no content, and stops', async ({ page, renderScenario }) => {
  await open(
    page,
    renderScenario,
    `<c2-form data-track="invite"><form>
    <c2-form-field label="Email"><c2-text-field name="email" value="ada@example.com"></c2-text-field></c2-form-field>
    <c2-button type="submit">Send</c2-button>
  </form></c2-form>`,
  )
  await call(page, 'start', ['valid-submit', 'change'])
  await page.getByRole('textbox').fill('grace@example.com')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect.poll(async () => (await usages(page)).map(([component, event]) => `${component} ${event}`)).toContain('c2-form valid-submit')
  const all = await usages(page)
  expect(all).toContainEqual(['c2-text-field', 'change', 'invite'])
  expect(JSON.stringify(all)).not.toContain('example.com')

  await call(page, 'end')
  await page.getByRole('button', { name: 'Send' }).click()
  expect(await usages(page)).toHaveLength(all.length)
})

test('hears components in the shadow root of an application element, once', async ({ page, renderScenario }) => {
  await renderScenario('')
  await call(page, 'appPanel', '<c2-table row-key="name" selection="multiple" checkbox-selection aria-label="Orders"></c2-table><c2-button>Save</c2-button>')
  await table(page)
  await call(page, 'start', ['click', 'sort-change'], 'app-panel')
  await page.getByRole('columnheader', { name: 'Name' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect
    .poll(() => usages(page))
    .toEqual([
      ['c2-table', 'sort-change', 'panel'],
      ['c2-button', 'click', 'panel'],
    ])
})

test('counts one choice once in a group of radios and a table with a pager', async ({ page, renderScenario }) => {
  await open(
    page,
    renderScenario,
    `<c2-radio-group data-track="plan" aria-label="Plan"><c2-radio value="a">A</c2-radio><c2-radio value="b">B</c2-radio></c2-radio-group>
    <c2-table data-track="orders" row-key="name" paginated page-size="1" aria-label="Orders"><c2-pagination slot="footer" page-size="1"></c2-pagination></c2-table>`,
  )
  await table(page)
  await call(page, 'start', ['change', 'input', 'page-change'])
  await page.getByRole('radio', { name: 'B' }).click()
  await page.getByRole('button', { name: /next/i }).click()
  await expect
    .poll(() => usages(page))
    .toEqual([
      ['c2-radio-group', 'input', 'plan'],
      ['c2-radio-group', 'change', 'plan'],
      ['c2-table', 'page-change', 'orders'],
    ])
})

test('reports a split button by its action, and no click', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<c2-split-button data-track="save">Save<c2-menu-item slot="menu">Save as draft</c2-menu-item></c2-split-button>')
  await call(page, 'start', ['click', 'action'])
  await page.locator('c2-split-button').locator('[part="caret"]').click()
  await page.getByText('Save as draft').click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => usages(page)).toEqual([['c2-split-button', 'action', 'save']])
})

test('reports a button under an icon, and none in a disabled fieldset', async ({ page, renderScenario }) => {
  await open(
    page,
    renderScenario,
    `<c2-button data-track="add"><c2-phosphor-radio-button slot="prefix-icon"><svg width="16" height="16"><rect width="16" height="16"></rect></svg></c2-phosphor-radio-button>Add</c2-button>
    <fieldset disabled><c2-button data-track="off"><b>Off</b></c2-button></fieldset>`,
  )
  await call(page, 'start', ['click'])
  await page.locator('rect').click()
  await page.locator('b').dispatchEvent('click')
  expect(await usages(page)).toEqual([['c2-button', 'click', 'add']])
})

test('reports a button in a table cell that has its own name', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<c2-table data-track="orders" row-key="name" aria-label="Orders"></c2-table>')
  await page.locator('c2-table').evaluate(async (element: Table) => {
    element.columns = [
      {
        field: 'name',
        header: 'Name',
        renderCell: () => Object.assign(document.createElement('c2-button'), { textContent: 'Open' }),
      },
      {
        field: 'more',
        header: 'More',
        renderCell: () => {
          const button = Object.assign(document.createElement('c2-button'), { textContent: 'More' })
          button.dataset.track = 'more'
          return button
        },
      },
    ]
    element.rows = [{ name: 'Ada' }]
    await element.updateComplete
  })
  await call(page, 'start', ['click'])
  await page.getByRole('button', { name: 'Open' }).click()
  await page.getByRole('button', { name: 'More' }).click()
  expect(await usages(page)).toEqual([['c2-button', 'click', 'more']])
})

test('knows the tags that extend a component', async ({ page, renderScenario }) => {
  await open(
    page,
    renderScenario,
    '<app-table row-key="name" selection="multiple" checkbox-selection aria-label="Orders"></app-table><app-button>Go</app-button>',
  )
  await table(page, 'app-table')
  await call(page, 'start', ['click', 'change', 'sort-change'])
  await page.getByRole('checkbox').last().click()
  await page.getByRole('columnheader', { name: 'Name' }).click()
  await page.getByRole('button', { name: 'Go' }).click()
  await expect
    .poll(() => usages(page))
    .toEqual([
      ['app-table', 'sort-change', ''],
      ['app-button', 'click', ''],
    ])
})

test('names a component by the application element around its shadow root', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '')
  await call(page, 'appPanel', '<c2-table row-key="name" aria-label="Orders"></c2-table>')
  await table(page)
  // It neither bubbles nor leaves the shadow root.
  await call(page, 'start', ['row-activate'], 'app-panel')
  await page.getByRole('gridcell', { name: 'Ada' }).click()
  await expect.poll(() => usages(page)).toEqual([['c2-table', 'row-activate', 'panel']])
})

test('leaves out the bubbling events of parts, and keeps those of a native control in a component', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<c2-table data-track="orders" aria-label="Orders"></c2-table><c2-switch data-track="alerts">Alerts</c2-switch>')
  await call(page, 'start', ['menu-select', 'input'])
  await page.locator('c2-table').evaluate((element) => {
    const item = document.createElement('c2-menu-item')
    element.shadowRoot!.append(item)
    item.dispatchEvent(new CustomEvent('menu-select', { bubbles: true, composed: true }))
  })
  await page.getByRole('switch').click()
  await expect.poll(() => usages(page)).toEqual([['c2-switch', 'input', 'alerts']])
})

test('reports a float button by its click, or by its actions when it has some', async ({ page, renderScenario }) => {
  await open(
    page,
    renderScenario,
    `<c2-float-button data-track="new" label="New" style="--c2-float-button--position: static"></c2-float-button>
    <c2-float-button data-track="create" label="Create" style="--c2-float-button--position: static; margin-block-start: 200px; display: block">
      <span style="display: contents"><c2-float-button-action value="doc" label="Document">D</c2-float-button-action></span>
    </c2-float-button>`,
  )
  await call(page, 'start', ['click', 'action-select'])
  await page.getByRole('button', { name: 'New' }).click()
  await page.getByRole('button', { name: 'Create' }).click()
  await page.locator('c2-float-button-action').locator('.label').click()
  await expect
    .poll(() => usages(page))
    .toEqual([
      ['c2-float-button', 'click', 'new'],
      ['c2-float-button', 'action-select', 'create'],
    ])
})

test('reports a component in an application element in a table cell', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<c2-table data-track="orders" aria-label="Orders"></c2-table>')
  await page.locator('c2-table').evaluate((element) => {
    const actions = document.createElement('order-actions')
    actions.dataset.track = 'row-actions'
    actions.attachShadow({ mode: 'open' }).innerHTML = '<c2-button>Refund</c2-button>'
    element.shadowRoot!.append(actions)
  })
  await call(page, 'start', ['click'])
  await page.locator('order-actions').getByText('Refund').dispatchEvent('click')
  expect(await usages(page)).toEqual([['c2-button', 'click', 'row-actions']])
})

test('listens to nothing when a root is missing', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<c2-button>Go</c2-button><div id="plain"></div>')
  await expect(call(page, 'start', ['click'], '#plain')).rejects.toThrow('a root is missing')
  await page.getByRole('button', { name: 'Go' }).click()
  expect(await usages(page)).toEqual([])
})

test('takes a named wrapper in a table cell for the application, and a native field there for a part', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<c2-table data-track="orders" aria-label="Orders"></c2-table>')
  await page.locator('c2-table').evaluate(async (element: Table) => {
    element.columns = [
      {
        field: 'name',
        header: 'Name',
        renderCell: () => {
          const wrapper = document.createElement('div')
          wrapper.dataset.track = 'row'
          wrapper.innerHTML = '<c2-button>Edit</c2-button>'
          return wrapper
        },
      },
      { field: 'done', header: 'Done', renderCell: () => Object.assign(document.createElement('input'), { type: 'checkbox' }) },
    ]
    element.rows = [{ name: 'Ada' }]
    await element.updateComplete
  })
  await call(page, 'start', ['click', 'input'])
  await page.getByRole('checkbox').click()
  await page.getByRole('button', { name: 'Edit' }).click()
  expect(await usages(page)).toEqual([['c2-button', 'click', 'row']])
})

test('hears a closed shadow root next to the document', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '')
  await call(page, 'appPanel', '<c2-button autofocus>Save</c2-button>', 'closed')
  await call(page, 'start', ['click'])
  await page.locator('app-panel').click({ position: { x: 20, y: 10 } })
  expect(await usages(page)).toEqual([['c2-button', 'click', 'panel']])
})

test('hears the change of a named field in a table cell from the shadow root of the table', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<c2-table data-track="orders" aria-label="Orders"></c2-table>')
  await page.locator('c2-table').evaluate((element) => {
    const field = document.createElement('c2-switch')
    field.dataset.track = 'active'
    element.shadowRoot!.append(field)
  })
  await call(page, 'start', ['change'], 'c2-table')
  await page.getByRole('switch').click()
  await expect.poll(() => usages(page)).toEqual([['c2-switch', 'change', 'active']])
})

test('leaves out the search box of a tree select', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<c2-tree-select data-track="team"></c2-tree-select>')
  await call(page, 'start', ['input'])
  await page.locator('c2-tree-select').evaluate((element) => {
    const search = document.createElement('input')
    element.shadowRoot!.append(search)
    search.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }))
    element.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  })
  expect(await usages(page)).toEqual([['c2-tree-select', 'input', 'team']])
})

test('hears the document of a frame', async ({ page, renderScenario }) => {
  await open(page, renderScenario, '<iframe></iframe>')
  await page.locator('iframe').evaluate((element: HTMLIFrameElement) => {
    const frame = element.contentDocument!
    frame.body.innerHTML = '<c2-button data-track="save">Save</c2-button>'
  })
  await call(page, 'start', ['click'], 'iframe')
  await page.frameLocator('iframe').getByText('Save').dispatchEvent('click')
  expect(await usages(page)).toEqual([['c2-button', 'click', 'save']])
})
