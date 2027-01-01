import { test, expect, props, watch, accessible } from '../../../../tests/component-fixture'

const items = '<c2-button value="a">Left</c2-button><c2-button value="b">Right</c2-button><c2-button value="c" disabled>Locked</c2-button>'

test('consumer-owned grouped buttons remain directly styleable', async ({ page, renderScenario }) => {
  await renderScenario('<c2-button-group><c2-button class="slot-probe">Choice</c2-button></c2-button-group>')
  await page.locator('.slot-probe').evaluate((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)'))
  await expect(page.locator('.slot-probe')).toHaveCSS('color', 'rgb(1, 2, 3)')
})
test('single selection updates pressed state and emits one change', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group selection="single" aria-label="Alignment">${items}</c2-button-group>`)
  const host = page.locator('c2-button-group')
  await watch(host, 'change')
  await page.getByRole('radio', { name: 'Left', exact: true }).click()
  await page.getByRole('radio', { name: 'Right', exact: true }).click()
  await expect(host).toHaveJSProperty('value', 'b')
  await expect(page.getByRole('radio', { name: 'Left', exact: true })).toHaveAttribute('aria-checked', 'false')
  await expect(host).toHaveAttribute('data-events', '[{"value":"a"},{"value":"b"}]')
  await accessible(page)
})
test('multiple selection toggles independently', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group selection="multiple">${items}</c2-button-group>`)
  await page.getByRole('button', { name: 'Left', exact: true }).click()
  await page.getByRole('button', { name: 'Right', exact: true }).click()
  await expect(page.locator('c2-button-group')).toHaveJSProperty('value', 'a,b')
  await page.getByRole('button', { name: 'Left', exact: true }).click()
  await expect(page.locator('c2-button-group')).toHaveJSProperty('value', 'b')
})
test('reenabling the group preserves author-disabled children', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group disabled>${items}</c2-button-group>`)
  for (const button of await page.getByRole('button').all()) await expect(button).toBeDisabled()
  await props(page.locator('c2-button-group'), { disabled: false })
  await expect(page.getByRole('button', { name: 'Left', exact: true })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Locked' })).toBeDisabled()
})

test('segmented appearance selects the first enabled item by default', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group appearance="segmented" aria-label="View">${items}</c2-button-group>`)
  const host = page.locator('c2-button-group')
  await expect(host).toHaveJSProperty('value', 'a')
  await expect(page.getByRole('radio', { name: 'Left', exact: true })).toHaveAttribute('aria-checked', 'true')
  await expect(host.locator('.indicator')).toHaveCSS('display', 'block')
  await accessible(page)
})

test('segmented surface is not overridden by app-wide button presentation variables', async ({ page, renderScenario }) => {
  await renderScenario(`<style>
      c2-button { --c2-button__container--background-color: rgb(200, 10, 10); --c2-button__container--color: rgb(0, 0, 0); --c2-button__container--box-shadow: 0 4px 18px rgb(200, 10, 10); --c2-button__container__hover--box-shadow: 0 8px 28px rgb(200, 10, 10); }
    </style>
    <c2-button-group appearance="segmented" aria-label="View">${items}</c2-button-group>`)
  const left = page.getByRole('radio', { name: 'Left', exact: true })
  await expect(left).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(left).toHaveCSS('color', 'rgb(24, 24, 27)')
  await expect(left).toHaveCSS('box-shadow', 'none')
  await left.hover()
  await expect(left).toHaveCSS('box-shadow', 'none')
})

test('single selection supports arrow, Home and End keys and skips disabled items', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group appearance="segmented" value="a" aria-label="View">${items}</c2-button-group>`)
  const host = page.locator('c2-button-group')
  await watch(host, 'change')
  const left = page.getByRole('radio', { name: 'Left', exact: true })
  await left.focus()
  await page.keyboard.press('ArrowRight')
  await expect(host).toHaveJSProperty('value', 'b')
  await page.keyboard.press('ArrowRight')
  await expect(host).toHaveJSProperty('value', 'a')
  await page.keyboard.press('End')
  await expect(host).toHaveJSProperty('value', 'b')
  await expect(host).toHaveAttribute('data-events', '[{"value":"b"},{"value":"a"},{"value":"b"}]')
})

test('vertical segmented groups stack their items and, as radio groups, answer to every arrow key', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group appearance="segmented" orientation="vertical" value="a" aria-label="View">${items}</c2-button-group>`)
  const host = page.locator('c2-button-group')
  const indicator = host.locator('.indicator')
  const left = page.getByRole('radio', { name: 'Left', exact: true })
  await expect(host).toHaveCSS('flex-direction', 'column')
  const initialTransform = await indicator.evaluate((element) => getComputedStyle(element).transform)
  await left.focus()
  await page.keyboard.press('ArrowDown')
  await expect(host).toHaveJSProperty('value', 'b')
  await expect.poll(() => indicator.evaluate((element) => getComputedStyle(element).transform)).not.toBe(initialTransform)
  await page.keyboard.press('ArrowUp')
  await expect(host).toHaveJSProperty('value', 'a')
  // Left and Right move a radio group whatever its orientation.
  await page.keyboard.press('ArrowRight')
  await expect(host).toHaveJSProperty('value', 'b')
  await page.keyboard.press('ArrowLeft')
  await expect(host).toHaveJSProperty('value', 'a')
})

test('vertical segmented icon buttons move the indicator on pointer selection', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-button-group appearance="segmented" orientation="vertical" value="list" aria-label="View layout">
      <c2-icon-button value="list" aria-label="List view"><svg viewBox="0 0 24 24"><path d="M4 6h16"></path></svg></c2-icon-button>
      <c2-icon-button value="grid" aria-label="Grid view"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6"></rect></svg></c2-icon-button>
    </c2-button-group>`)
  const host = page.locator('c2-button-group')
  const indicator = host.locator('.indicator')
  const initialTransform = await indicator.evaluate((element) => getComputedStyle(element).transform)

  await page.getByRole('radio', { name: 'Grid view' }).click()

  await expect(host).toHaveJSProperty('value', 'grid')
  await expect(page.locator('c2-icon-button[value="grid"]')).toHaveAttribute('selected', '')
  await expect.poll(() => indicator.evaluate((element) => getComputedStyle(element).transform)).not.toBe(initialTransform)
})

/** Id of the element that has focus, looking through shadow roots to the light-DOM host that holds it. */
async function focusedId(page: import('@playwright/test').Page) {
  return page.evaluate(() => document.activeElement?.id ?? null)
}

test('a single-selection group is one Tab stop, on the pressed item', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-button id="before">Before</c2-button>
    <c2-button-group selection="single" value="b" aria-label="Alignment">
      <c2-button id="a" value="a">Left</c2-button><c2-button id="b" value="b">Centre</c2-button><c2-button id="c" value="c">Right</c2-button>
    </c2-button-group>
    <c2-button id="after">After</c2-button>`)
  await page.locator('#before').focus()
  await page.keyboard.press('Tab')
  await expect.poll(() => focusedId(page)).toBe('b')
  await page.keyboard.press('Tab')
  await expect.poll(() => focusedId(page)).toBe('after')

  // The Tab stop follows the selection.
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('c2-button-group')).toHaveJSProperty('value', 'c')
  await page.locator('#before').focus()
  await page.keyboard.press('Tab')
  await expect.poll(() => focusedId(page)).toBe('c')

  // Leaving single selection gives every item its own Tab stop back.
  await props(page.locator('c2-button-group'), { selection: 'none' })
  await expect(page.locator('#a')).not.toHaveAttribute('tabindex')
  await expect(page.locator('#b')).not.toHaveAttribute('tabindex')
})

test('a toolbar moves focus across mixed controls without selecting, and keeps one Tab stop', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-button id="before">Before</c2-button>
    <c2-button-group toolbar selection="single" value="left" aria-label="Formatting" style="--c2-button-group--gap: 8px">
      <c2-button id="left" value="left">Left</c2-button>
      <c2-button id="right" value="right">Right</c2-button>
      <c2-select id="font" aria-label="Font" value="sans"><c2-list-item value="sans">Sans</c2-list-item><c2-list-item value="serif">Serif</c2-list-item></c2-select>
      <c2-text-field id="search" aria-label="Find" value="abc"></c2-text-field>
      <c2-button id="locked" value="locked" disabled>Locked</c2-button>
    </c2-button-group>
    <c2-button id="after">After</c2-button>`)
  const host = page.locator('c2-button-group')
  await expect(host).toHaveHostAria('role', 'toolbar')
  await expect(host).toHaveHostAria('aria-orientation', 'horizontal')
  await watch(host, 'change')

  await page.locator('#before').focus()
  await page.keyboard.press('Tab')
  await expect.poll(() => focusedId(page)).toBe('left')
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => focusedId(page)).toBe('right')
  // Focus moves, the selection does not.
  await expect(host).toHaveJSProperty('value', 'left')
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => focusedId(page)).toBe('font')
  await page.keyboard.press('End')
  await expect.poll(() => focusedId(page)).toBe('search')

  // In a text field the arrow keys move the caret, so focus stays put.
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => focusedId(page)).toBe('search')

  // The Tab stop is where focus last was, and Tab leaves the toolbar in one step.
  await page.keyboard.press('Tab')
  await expect.poll(() => focusedId(page)).toBe('after')
  await page.keyboard.press('Shift+Tab')
  await expect.poll(() => focusedId(page)).toBe('search')

  // Home, like the arrows, is a caret key in the text field, so it stays there.
  await page.keyboard.press('Home')
  await expect.poll(() => focusedId(page)).toBe('search')

  // Space still selects the focused button.
  await page.locator('#left').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await expect(host).toHaveJSProperty('value', 'right')
  await expect(host).toHaveAttribute('data-events', '[{"value":"right"}]')
  await accessible(page)
})

test('a named group submits its pressed values, resets with its form and follows a disabled fieldset', async ({ page, renderScenario }) => {
  await renderScenario(`
    <form>
      <fieldset>
        <c2-button-group name="view" appearance="segmented" value="grid" aria-label="View">
          <c2-button value="list">List</c2-button><c2-button value="grid">Grid</c2-button>
        </c2-button-group>
        <c2-button-group name="tags" selection="multiple" value="a,c" aria-label="Tags">
          <c2-button value="a">A</c2-button><c2-button value="b">B</c2-button><c2-button value="c">C</c2-button>
        </c2-button-group>
      </fieldset>
    </form>`)
  const entries = () => page.evaluate(() => [...new FormData(document.querySelector('form')!).entries()].map(([key, value]) => `${key}=${value}`))
  await expect.poll(entries).toEqual(['view=grid', 'tags=a', 'tags=c'])

  const view = page.locator('c2-button-group[name="view"]')
  await watch(view, 'input')
  await page.getByRole('radio', { name: 'List', exact: true }).click()
  await expect(view).toHaveAttribute('data-events', '[null]')
  await expect.poll(entries).toEqual(['view=list', 'tags=a', 'tags=c'])

  await page.evaluate(() => document.querySelector('form')!.reset())
  await expect(view).toHaveJSProperty('value', 'grid')

  await page.evaluate(() => (document.querySelector('fieldset')!.disabled = true))
  await expect(page.getByRole('radio', { name: 'List', exact: true })).toBeDisabled()
  await page.evaluate(() => (document.querySelector('fieldset')!.disabled = false))
  await expect(page.getByRole('radio', { name: 'List', exact: true })).toBeEnabled()
})

test('a single-selection group is a radio group, a multiple-selection group a group of toggle buttons', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button id="before">Before</c2-button>
    <c2-button-group id="billing" selection="single" value="b" aria-label="Billing">${items}</c2-button-group>
    <c2-button-group id="tags" selection="multiple" value="a" aria-label="Tags">${items}</c2-button-group>`)
  await expect(page.locator('#billing')).toHaveHostAria('role', 'radiogroup')
  const billing = page.locator('#billing')
  await expect(billing.getByRole('radio')).toHaveCount(3)
  await expect(billing.getByRole('radio', { name: 'Right' })).toHaveAttribute('aria-checked', 'true')
  await expect(billing.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'false')
  await expect(billing.getByRole('radio', { name: 'Left' })).not.toHaveAttribute('aria-pressed', /.*/)
  // One Tab stop, on the checked radio.
  await page.locator('#before').focus()
  await page.keyboard.press('Tab')
  await expect(billing.getByRole('radio', { name: 'Right' })).toBeFocused()

  await expect(page.locator('#tags')).toHaveHostAria('role', 'group')
  await expect(page.locator('#tags').getByRole('radio')).toHaveCount(0)
  await expect(page.locator('#tags').getByRole('button', { name: 'Left' })).toHaveAttribute('aria-pressed', 'true')

  // Switched to multiple selection, the items are toggle buttons again.
  await page.locator('#billing').evaluate((element) => element.setAttribute('selection', 'multiple'))
  await expect(page.locator('#billing')).toHaveHostAria('role', 'group')
  await expect(billing.getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'true')
  await accessible(page)
})

test('an item moved out of a single-selection group is a toggle button again', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group selection="single" value="a" aria-label="View">${items}</c2-button-group><div id="elsewhere"></div>`)
  await expect(page.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'true')
  await page.evaluate(() => document.querySelector('#elsewhere')!.append(document.querySelector('c2-button[value="a"]')!))
  const moved = page.locator('#elsewhere').getByRole('button', { name: 'Left' })
  await expect(moved).toBeVisible()
  await expect(moved).not.toHaveAttribute('aria-checked', /.*/)
  await expect(moved).toHaveAttribute('aria-pressed', 'true')
})

test('the items of a removed single-selection group are toggle buttons again', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group selection="single" value="a" aria-label="View">${items}</c2-button-group><div id="elsewhere"></div>`)
  await expect(page.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'true')
  await page.evaluate(() => {
    const group = document.querySelector('c2-button-group')!
    document.querySelector('#elsewhere')!.append(...group.children)
    group.remove()
  })
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.locator('#elsewhere').getByRole('button', { name: 'Left' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#elsewhere').getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'false')
})

test('a removed group does not take its items back when it updates', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group selection="single" value="a" aria-label="View">${items}</c2-button-group>`)
  await expect(page.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'true')
  const radio = await page.evaluate(async () => {
    const group = document.querySelector('c2-button-group') as HTMLElement & { value: string; updateComplete: Promise<unknown> }
    group.remove()
    group.value = 'b'
    await group.updateComplete
    const item = group.querySelector('c2-button') as HTMLElement & { radio: boolean }
    return { radio: item.radio, toggle: item.hasAttribute('toggle') }
  })
  expect(radio).toEqual({ radio: false, toggle: true })
})

test('a single-selection group with an item that has no radio mode stays a group of toggle buttons', async ({ page, renderScenario }) => {
  await page.addInitScript(() =>
    customElements.define(
      'x-toggle',
      class extends HTMLElement {
        static observedAttributes = ['toggle', 'selected']
        attributeChangedCallback() {
          this.dataset.state = this.hasAttribute('toggle') ? String(this.hasAttribute('selected')) : 'none'
        }
      },
    ),
  )
  await renderScenario(
    `    <c2-button-group selection="single" value="x" aria-label="Mixed"><c2-button value="a">A</c2-button><x-toggle value="x">X</x-toggle></c2-button-group>`,
  )
  await expect(page.locator('x-toggle')).toHaveAttribute('toggle', '')
  await expect(page.locator('x-toggle')).toHaveAttribute('data-state', 'true')
  // A radiogroup must hold radios only: with one item that cannot be a radio, none is.
  await expect(page.locator('c2-button-group')).toHaveHostAria('role', 'group')
  await expect(page.getByRole('radio')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'A' })).toHaveAttribute('aria-pressed', 'false')
})

test('an item moved from one single-selection group to another stays a radio, whichever group syncs first', async ({ page, renderScenario }) => {
  // B is created first, so its observer runs before A's.
  await renderScenario(`<c2-button-group id="b" selection="single" aria-label="B"><c2-button value="1">One</c2-button></c2-button-group>
    <c2-button-group id="a" selection="single" aria-label="A"><c2-button value="2">Two</c2-button><c2-button value="3">Three</c2-button></c2-button-group>
    <c2-button-group id="m" selection="multiple" aria-label="M"><c2-button value="4">Four</c2-button></c2-button-group>`)
  await page.evaluate(() => document.querySelector('#b')!.append(document.querySelector('c2-button[value="2"]')!))
  await expect(page.locator('#b').getByRole('radio', { name: 'Two' })).toBeVisible()
  await page.evaluate(() => document.querySelector('#m')!.append(document.querySelector('c2-button[value="3"]')!))
  await expect(page.locator('#m').getByRole('button', { name: 'Three' })).toHaveAttribute('aria-pressed', 'false')
})

test('a group whose items are defined later becomes a radio group once they are', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group selection="single" value="b" aria-label="Late"></c2-button-group>`)
  const group = page.locator('c2-button-group')
  // Items whose element is not defined yet: the group cannot tell whether they have a radio mode.
  await group.evaluate((element) => element.insertAdjacentElement('beforeend', document.createElement('c2-late-item')))
  await group.evaluate((element) => element.insertAdjacentElement('beforeend', document.createElement('c2-late-item')))
  await expect(group).toHaveHostAria('role', 'group')
  await expect(page.locator('c2-late-item').first()).toHaveAttribute('toggle', '')
  await page.evaluate(() =>
    customElements.define(
      'c2-late-item',
      class extends HTMLElement {
        radio = false
      },
    ),
  )
  await expect(group).toHaveHostAria('role', 'radiogroup')
  await expect(page.locator('c2-late-item').first()).not.toHaveAttribute('toggle', /.*/)
  expect(
    await page
      .locator('c2-late-item')
      .first()
      .evaluate((element) => (element as HTMLElement & { radio: boolean }).radio),
  ).toBe(true)
})
test('a radio item drops the popup state its button declares', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-button-group selection="single" value="a" aria-label="View">
      <c2-button value="a" aria-haspopup="menu" aria-expanded="false">A</c2-button><c2-button value="b">B</c2-button>
    </c2-button-group>`)
  const radio = page.getByRole('radio', { name: 'A' })
  await expect(radio).not.toHaveAttribute('aria-haspopup', /.*/)
  await expect(radio).not.toHaveAttribute('aria-expanded', /.*/)
  await accessible(page)
})
test('a button with an empty value is selected by its index, like one with no value', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-button-group selection="single" aria-label="Pick"><c2-button value="">First</c2-button><c2-button value="">Second</c2-button></c2-button-group>',
  )
  await page.getByRole('radio', { name: 'Second', exact: true }).click()
  await expect(page.locator('c2-button-group')).toHaveJSProperty('value', '1')
  await expect(page.getByRole('radio', { name: 'Second', exact: true })).toHaveAttribute('aria-checked', 'true')
})
test('a value set as a property, before it reflects, names the button', async ({ page, renderScenario }) => {
  await renderScenario('<c2-button-group selection="single" aria-label="Pick"><c2-button>First</c2-button><c2-button>Second</c2-button></c2-button-group>')
  await page
    .locator('c2-button')
    .nth(1)
    .evaluate((node) => ((node as HTMLElement & { value: string }).value = 'second'))
  await page.getByRole('radio', { name: 'Second', exact: true }).click()
  await expect(page.locator('c2-button-group')).toHaveJSProperty('value', 'second')
})
test('a button renamed from one value to another is resynced, and the app keeps the selection', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-button-group selection="single" aria-label="Pick" value="old"><c2-button value="old">First</c2-button><c2-button value="b">Second</c2-button></c2-button-group>',
  )
  await expect(page.getByRole('radio', { name: 'First', exact: true })).toHaveAttribute('aria-checked', 'true')
  // An element may be reused for another option (an unkeyed list): the group does not guess, it resyncs.
  await page
    .locator('c2-button')
    .first()
    .evaluate((node) => node.setAttribute('value', 'new'))
  await expect(page.getByRole('radio', { name: 'First', exact: true })).toHaveAttribute('aria-checked', 'false')
  await page.locator('c2-button-group').evaluate((group) => ((group as HTMLElement & { value: string }).value = 'new'))
  await expect(page.getByRole('radio', { name: 'First', exact: true })).toHaveAttribute('aria-checked', 'true')
})

test('a button selected by its position keeps the selection when its value arrives, and a reset restores it', async ({ page, renderScenario }) => {
  await renderScenario(
    '<form><c2-button-group name="view" appearance="segmented" selection="single" aria-label="View"><c2-button>List</c2-button><c2-button>Grid</c2-button></c2-button-group><button type="reset">Reset</button></form>',
  )
  const group = page.locator('c2-button-group')
  await expect(group).toHaveJSProperty('value', '0')
  await page
    .locator('c2-button')
    .first()
    .evaluate((node) => node.setAttribute('value', 'list'))
  await expect(group).toHaveJSProperty('value', 'list')
  await page.locator('c2-button').nth(1).click()
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(group).toHaveJSProperty('value', 'list')
})

test('the segmented indicator sits on the selected item when the group is drawn scaled', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div style="scale: 0.5; width: 400px"><c2-button-group appearance="segmented" value="b" aria-label="View">${items}</c2-button-group></div>`,
  )
  const gap = () =>
    page.locator('c2-button-group').evaluate((group) => {
      const indicator = group.shadowRoot!.querySelector('.indicator')!.getBoundingClientRect()
      const item = group.querySelector('[value="b"]')!.getBoundingClientRect()
      return Math.max(...(['left', 'top', 'right', 'bottom'] as const).map((side) => Math.abs(indicator[side] - item[side])))
    })
  await expect.poll(gap).toBeLessThan(0.6)
})
