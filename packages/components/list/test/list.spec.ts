import { checkSelectionControls } from '../../../../tests/selection-controls'
import type { Page } from '@playwright/test'
import { test, expect, props, watch, accessible, wheelOver } from '../../../../tests/component-fixture'

// Hosts state their role through ElementInternals, which getByRole cannot see: rows are found by tag and text.
const option = (page: Page, name: string) => page.locator('c2-list-item', { hasText: name })
const rows = '<c2-list-item value="a">Apple</c2-list-item><c2-list-item value="b" disabled>Banana</c2-list-item><c2-list-item value="c">Cherry</c2-list-item>'

test('consumer-owned list rows remain directly styleable', async ({ page, renderScenario }) => {
  await renderScenario('<c2-list><c2-list-item class="slot-probe">Row</c2-list-item></c2-list>')
  await page.locator('.slot-probe').evaluate((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)'))
  await expect(page.locator('.slot-probe')).toHaveCSS('color', 'rgb(1, 2, 3)')
})
// c2-list has no renderer: its rows are the author's own light DOM, so a page stylesheet reaches their content as is.
test('a page stylesheet reaches the content of a row', async ({ page, renderScenario }) => {
  await renderScenario('<c2-list><c2-list-item value="a"><span class="status status-failed">Failed</span></c2-list-item></c2-list>')
  await page.addStyleTag({ content: '.status-failed{color:rgb(200, 0, 0)}' })
  await expect(page.locator('.status')).toHaveCSS('color', 'rgb(200, 0, 0)')
})
test('selection updates options and emits consumer data', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-list aria-label="Fruit">${rows}</c2-list>`)
  const host = page.locator('c2-list')
  await watch(host, 'selection-change')
  await option(page, 'Apple').click()
  await expect(host).toHaveJSProperty('value', ['a'])
  await expect(option(page, 'Apple')).toHaveHostAria('aria-selected', 'true')
  await expect(host).toHaveAttribute('data-events', '[{"value":["a"],"data":[null]}]')
  await accessible(page)
})
test('keyboard skips disabled rows and typeahead finds matching options', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-list aria-label="Fruit">${rows}</c2-list>`)
  // Playwright's focus() bypasses the row's own, which is what makes a row of an unused list focusable.
  await option(page, 'Apple').evaluate((row) => (row as HTMLElement).focus())
  await page.keyboard.press('ArrowDown')
  await expect(option(page, 'Cherry')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('c2-list')).toHaveJSProperty('value', ['c'])
  await page.keyboard.press('Home')
  await expect(option(page, 'Apple')).toBeFocused()
  await page.keyboard.press('c')
  await expect(option(page, 'Cherry')).toBeFocused()
})
test('multiple required selection cannot remove the last value', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-list aria-label="Fruit" multiple required value="a">${rows}</c2-list>`)
  await option(page, 'Cherry').click()
  await expect(page.locator('c2-list')).toHaveJSProperty('value', ['a', 'c'])
  await option(page, 'Apple').click()
  await option(page, 'Cherry').click()
  await expect(page.locator('c2-list')).toHaveJSProperty('value', ['c'])
})
test('disabling an existing list removes its keyboard tab stop', async ({ page, renderScenario }) => {
  await renderScenario(`<button>Before</button><c2-list aria-label="Fruit">${rows}</c2-list><button>After</button>`)
  await props(page.locator('c2-list'), { disabled: true })
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'After' })).toBeFocused()
  await props(page.locator('c2-list'), { disabled: false })
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(option(page, 'Apple')).toBeFocused()
  await expect(option(page, 'Apple')).toHaveAttribute('tabindex', '0')
  await props(page.locator('c2-list'), { disabled: true })
  await expect(option(page, 'Apple')).toHaveAttribute('tabindex', '-1')
})
// #289: a tabindex written while the page upgrades is an attribute the server never rendered (a React hydration mismatch).
test('writes no tabindex on its rows until the list is first used', async ({ page, renderScenario }) => {
  await renderScenario(`<button>Before</button><c2-list aria-label="Fruit" value="c">${rows}</c2-list><button>After</button>`)
  const tabindexes = () => page.locator('c2-list-item').evaluateAll((items) => items.map((item) => item.getAttribute('tabindex')))
  await expect(option(page, 'Cherry')).toHaveHostAria('aria-selected', 'true')
  expect(await tabindexes()).toEqual([null, null, null])
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(option(page, 'Cherry')).toBeFocused()
  expect(await tabindexes()).toEqual(['-1', '-1', '0'])
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'After' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(option(page, 'Cherry')).toBeFocused()
})
test('a press focuses the row on first use, and focus() reaches a row before it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-list aria-label="Fruit">${rows}</c2-list>`)
  await option(page, 'Cherry').click()
  await expect(option(page, 'Cherry')).toBeFocused()
  await renderScenario(`<c2-list aria-label="Fruit">${rows}</c2-list>`)
  await option(page, 'Cherry').evaluate((row) => (row as HTMLElement).focus())
  await expect(option(page, 'Cherry')).toBeFocused()
})
test('a row focused by script becomes the current row: the tab stop and the arrow keys continue from it', async ({ page, renderScenario }) => {
  const fruit = ['Apple', 'Banana', 'Cherry'].map((name) => `<c2-list-item value="${name[0].toLowerCase()}">${name}</c2-list-item>`).join('')
  await renderScenario(`<button>Before</button><c2-list aria-label="Fruit" value="a">${fruit}</c2-list><button>After</button>`)
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(option(page, 'Apple')).toBeFocused()
  await option(page, 'Banana').evaluate((row) => (row as HTMLElement).focus())
  await expect(option(page, 'Banana')).toHaveJSProperty('tabIndex', 0)
  await expect(option(page, 'Apple')).toHaveJSProperty('tabIndex', -1)
  await page.keyboard.press('ArrowDown')
  await expect(option(page, 'Cherry')).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(option(page, 'Cherry')).toBeFocused()
})
test('a list whose focus a combobox manages has no tab stop, even when it takes that over after the list was used', async ({ page, renderScenario }) => {
  await renderScenario(`<button>Before</button><c2-list aria-label="Fruit" value="a">${rows}</c2-list><button>After</button>`)
  const tabindexes = () => page.locator('c2-list-item').evaluateAll((items) => items.map((item) => item.getAttribute('tabindex')))
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(option(page, 'Apple')).toBeFocused()
  expect(await tabindexes()).toEqual(['0', '-1', '-1'])
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.locator('c2-list').evaluate(async (list) => {
    const element = list as HTMLElement & { externalFocus: boolean; updateComplete: Promise<unknown> }
    element.externalFocus = true
    await element.updateComplete
  })
  await expect.poll(tabindexes).toEqual([null, null, null])
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'After' })).toBeFocused()
})
test('states its semantics without writing host attributes, so server-rendered markup hydrates unchanged', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-list aria-label="Fruit">${rows}</c2-list>`)
  const host = page.locator('c2-list')
  const hostAttributes = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('c2-list, c2-list-item')].flatMap((element) =>
        element
          .getAttributeNames()
          .filter((name) => name === 'role' || name.startsWith('aria-'))
          .filter((name) => !(element.localName === 'c2-list' && name === 'aria-label'))
          .map((name) => `${element.localName}[${name}]`),
      ),
    )
  await expect(host).toHaveHostAria('role', 'listbox')
  await expect(host).toHaveHostAria('aria-multiselectable', 'false')
  await expect(option(page, 'Apple')).toHaveHostAria('role', 'option')
  await expect(option(page, 'Apple')).toHaveHostAria('aria-selected', 'false')
  await expect(option(page, 'Banana')).toHaveHostAria('aria-disabled', 'true')
  expect(await hostAttributes()).toEqual([])
  await option(page, 'Apple').click()
  await expect(host).toHaveJSProperty('value', ['a'])
  await expect(option(page, 'Apple')).toHaveHostAria('aria-selected', 'true')
  await expect(option(page, 'Cherry')).toHaveHostAria('aria-selected', 'false')
  expect(await hostAttributes()).toEqual([])
})

// The list measures its padding and joins adjacent selected rows on the first render, which is before React (or any
// framework) hydrates: a class or attribute written then differs from the server markup, and a framework that owns
// `class` wipes it on its next render. Both are custom states instead.
test('flush padding and joined rows are custom states, never classes or attributes', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-list aria-label="Fruit" multiple value="a;b" style="--c2-list--padding-top: 0; --c2-list--padding-bottom: 0; --c2-list--border-top-left-radius: 12px; --c2-list--border-bottom-left-radius: 12px">${rows.replace(' disabled', '')}</c2-list>`,
  )
  const host = page.locator('c2-list')
  const box = (name: string) => option(page, name).locator('.c2-list-item')
  const states = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('c2-list, c2-list-item')].flatMap((element) =>
        ['padding-top-0', 'padding-bottom-0', 'joined-before', 'joined-after']
          .filter((name) => element.matches(`:state(${name})`))
          .map((name) => `${element.localName}:${name}`),
      ),
    )
  const unauthored = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('c2-list, c2-list-item')].flatMap((element) =>
        element
          .getAttributeNames()
          .filter((name) => !['aria-label', 'multiple', 'value', 'style', 'tabindex', 'selected'].includes(name))
          .map((name) => `${element.localName}[${name}]`),
      ),
    )

  await expect.poll(states).toEqual(['c2-list:padding-top-0', 'c2-list:padding-bottom-0', 'c2-list-item:joined-after', 'c2-list-item:joined-before'])
  await expect(box('Apple')).toHaveCSS('border-top-left-radius', '12px')
  await expect(box('Apple')).toHaveCSS('border-bottom-left-radius', '0px')
  await expect(box('Banana')).toHaveCSS('border-top-left-radius', '0px')
  await expect(box('Cherry')).toHaveCSS('border-bottom-left-radius', '12px')
  expect(await unauthored()).toEqual([])

  await option(page, 'Banana').click()
  await expect(host).toHaveJSProperty('value', ['a'])
  await expect.poll(states).toEqual(['c2-list:padding-top-0', 'c2-list:padding-bottom-0'])
  await expect(box('Apple')).toHaveCSS('border-bottom-left-radius', '6px')
  expect(await unauthored()).toEqual([])
  await expect(host).not.toHaveAttribute('class')
})

test('a delete button inside a row handles its own click and Enter without selecting the row', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-list aria-label="Drafts"><c2-list-item value="a">Apple<button slot="suffix-icon" class="delete">Delete</button></c2-list-item><c2-list-item value="b">Banana</c2-list-item></c2-list>',
  )
  const host = page.locator('c2-list')
  await watch(host, 'selection-change')
  await page.evaluate(() => {
    const deleted: string[] = []
    ;(window as unknown as { deleted: string[] }).deleted = deleted
    // Delegated on the list, the way an app wires one handler for every row.
    document.querySelector('c2-list')!.addEventListener('click', (event) => {
      const button = (event.target as Element).closest('.delete')
      if (button) deleted.push(button.closest('c2-list-item')!.value)
    })
  })
  await page.locator('.delete').click()
  await page.locator('.delete').press('Enter')
  await page.locator('.delete').press('Space')
  expect(await page.evaluate(() => (window as unknown as { deleted: string[] }).deleted)).toEqual(['a', 'a', 'a'])
  await expect(host).toHaveJSProperty('value', [])
  await expect(host).toHaveAttribute('data-events', '[]')
  await option(page, 'Banana').click()
  await expect(host).toHaveJSProperty('value', ['b'])
})

test('a row may sit inside a wrapper, with whitespace around it or a wrapper inside the wrapper', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-list aria-label="Fruit">
  <div>
    <c2-list-item value="a">Apple</c2-list-item>
  </div>
  <div><span> <c2-list-item value="b">Banana</c2-list-item> </span></div>
  <div><c2-list aria-label="Inner"><c2-list-item value="x">Inner row</c2-list-item></c2-list></div>
</c2-list>`)
  const outer = page.locator('c2-list[aria-label="Fruit"]')
  // The inner list's row belongs to the inner list, not to the row wrapper around it.
  await expect.poll(() => outer.evaluate((list) => (list as HTMLElement & { items: { value: string }[] }).items.map((item) => item.value))).toEqual(['a', 'b'])
  await option(page, 'Apple').click()
  await page.keyboard.press('ArrowDown')
  await expect(option(page, 'Banana')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(outer).toHaveJSProperty('value', ['b'])
})
test('a list with no enabled row is not a tab stop', async ({ page, renderScenario }) => {
  await renderScenario(
    `<button>Before</button><c2-list aria-label="Fruit"><c2-list-item value="a" disabled>Apple</c2-list-item></c2-list><c2-list aria-label="Empty"></c2-list><button>After</button>`,
  )
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'After' })).toBeFocused()
})

test('a list rendered in the browser updates once on connect, with no update scheduled after its first', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('scheduled an update')) warnings.push(message.text())
  })
  await renderScenario(`<c2-list value="b"><c2-list-item value="a">A</c2-list-item><c2-list-item value="b">B</c2-list-item></c2-list>`)
  await expect(page.locator('c2-list-item[value="b"]')).toHaveJSProperty('selected', true)
  expect(warnings).toEqual([])
})

test('shared selection controls commit once and value assignments stay silent', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-list multiple><c2-list-item value="a">A</c2-list-item><c2-list-item disabled value="b">B</c2-list-item><c2-list-item value="c">C</c2-list-item></c2-list>`,
  )
  await checkSelectionControls(page.locator('c2-list'))
})

test('the wheel over it moves the page while it has nothing to scroll, and only the content otherwise', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-list>${rows}</c2-list>`)
  expect(await wheelOver(page, page.locator('c2-list'))).toBeGreaterThan(0)
  await renderScenario(`<c2-list style="--c2-list--max-height: 60px">${rows}${rows}</c2-list>`)
  // Past the end of the content: the page stays.
  expect(await wheelOver(page, page.locator('c2-list'), 4000)).toBe(0)
  expect(await wheelOver(page, page.locator('c2-list'))).toBe(0)
})

test('a list that gets shorter under the pointer gives the wheel back to the page', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-list style="--c2-list--max-height: 60px">${rows}${rows}</c2-list>`)
  const list = page.locator('c2-list')
  expect(await wheelOver(page, list)).toBe(0)
  await list.evaluate((element) => [...element.children].slice(1).forEach((row) => row.remove()))
  // The turn that finds out may be lost; the next ones are not.
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 100)
      return page.evaluate(() => window.scrollY)
    })
    .toBeGreaterThan(0)
})

test('the wheel over a short list in a popup leaves the page behind it where it is', async ({ page, renderScenario, browserName }) => {
  await renderScenario(`<div popover id="popup"><c2-list>${rows}</c2-list></div>`)
  await page.locator('#popup').evaluate((popup: HTMLElement) => popup.showPopover())
  const list = page.locator('c2-list')
  const scrolled = await wheelOver(page, list)
  await expect(list).toHaveCSS('overscroll-behavior-y', 'contain')
  // Firefox lets the wheel through a container with nothing to scroll whatever its style says, as it always did.
  if (browserName !== 'firefox') expect(scrolled).toBe(0)
})

test('of rows without a value none is drawn as selected, and a press is still reported', async ({ page, renderScenario }) => {
  const list = page.locator('c2-list')
  const selected = page.locator('c2-list-item[selected]')
  await renderScenario('<c2-list><c2-list-item>Home</c2-list-item><c2-list-item>Orders</c2-list-item><c2-list-item disabled>Reports</c2-list-item></c2-list>')
  await watch(list, 'selection-change')
  await option(page, 'Orders').click()
  await expect(list).toHaveAttribute('data-events', JSON.stringify([{ value: [''], data: [null] }]))
  await expect(selected).toHaveCount(0)
  // One empty value is a value like another: "All" in a filter, beside a row that shows the list is loading.
  await renderScenario(
    '<c2-list><c2-list-item value="">All</c2-list-item><c2-list-item value="paid">Paid</c2-list-item><c2-list-item disabled>Loading</c2-list-item></c2-list>',
  )
  await option(page, 'All').click()
  await expect(selected).toHaveCount(1)
  await expect(option(page, 'All')).toHaveAttribute('selected', '')
  await option(page, 'Paid').click()
  await expect(selected).toHaveCount(1)
  await expect(option(page, 'Paid')).toHaveAttribute('selected', '')
  // Picked while it was the only row, it is not told from the others once there are some.
  await renderScenario('<c2-list><c2-list-item>First</c2-list-item></c2-list>')
  await option(page, 'First').click()
  await expect(selected).toHaveCount(1)
  await expect(option(page, 'First')).toHaveAttribute('selected', '')
  await list.evaluate((element) => element.insertAdjacentHTML('beforeend', '<c2-list-item>Second</c2-list-item>'))
  await expect(selected).toHaveCount(0)
})

test('a selected row without a value is drawn as selected once the others can be told from it', async ({ page, renderScenario }) => {
  const selected = page.locator('c2-list-item[selected]')
  for (const change of ['value', 'disabled'] as const) {
    await renderScenario('<c2-list value=\'[""]\'><c2-list-item>All</c2-list-item><c2-list-item id="late">Open</c2-list-item></c2-list>')
    await expect(page.locator('c2-list')).toHaveJSProperty('value', [''])
    await expect(selected).toHaveCount(0)
    const late = page.locator('#late')
    await late.evaluate((row, name) => (name === 'value' ? row.setAttribute('value', 'open') : row.toggleAttribute('disabled', true)), change)
    await expect(selected).toHaveCount(1)
    await expect(option(page, 'All')).toHaveAttribute('selected', '')
    // And back.
    await late.evaluate((row, name) => (name === 'value' ? row.setAttribute('value', '') : row.toggleAttribute('disabled', false)), change)
    await expect(selected).toHaveCount(0)
  }
})
