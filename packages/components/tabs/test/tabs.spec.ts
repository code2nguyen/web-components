import { test, expect, props, watch, accessible, hostAria } from '../../../../tests/component-fixture'
import type { Locator, Page } from '@playwright/test'

const markup =
  '<c2-tabs><c2-tab for="one">First</c2-tab><c2-tab for="two" disabled>Locked</c2-tab><c2-tab for="three">Third</c2-tab><div id="one">First content</div><div id="two">Locked content</div><div id="three">Third content</div></c2-tabs>'

// The tabpanel is the panel's wrapper in the shadow root: Playwright reads neither its slotted text (`toHaveText` uses
// `textContent`) nor a label set through `ariaLabelledByElements`, so read both from the browser.
// A hidden panel is `hidden="until-found"`, which skips its content (`content-visibility: hidden`). Playwright's WebKit
// visibility check reads only the computed style and the box, so ask the browser.
const shown = (locator: Locator) => expect.poll(() => locator.evaluate((element) => element.checkVisibility()))

const tabpanel = (page: Page, panel = page.getByRole('tabpanel')) =>
  expect.poll(() =>
    panel.evaluate((panel) => {
      const label = (panel as HTMLElement & { ariaLabelledByElements: Element[] | null }).ariaLabelledByElements?.[0] ?? null
      const text = (panel.querySelector('slot') as HTMLSlotElement).assignedElements().map((element) => element.textContent)
      return `${label?.textContent ?? document.getElementById(panel.getAttribute('aria-labelledby') ?? '')?.textContent}: ${text.join('')}`
    }),
  )

test('consumer-owned tab labels and panels remain directly styleable', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-tabs><c2-tab class="slot-probe" slot="tab" for="panel">Tab</c2-tab><div class="slot-probe" slot="tab-content" id="panel">Panel</div></c2-tabs>',
  )
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)')))
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color)))
    .toEqual(Array(2).fill('rgb(1, 2, 3)'))
})
test('forwards its accessible name to the internal tab list and keeps it synchronized', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('<c2-tabs>', '<c2-tabs aria-label="Account settings">'))
  const host = page.locator('c2-tabs')
  await expect(page.getByRole('tablist', { name: 'Account settings' })).toBeVisible()

  await host.evaluate((element) => element.setAttribute('aria-label', 'Billing settings'))
  await expect(page.getByRole('tablist', { name: 'Billing settings' })).toBeVisible()

  await host.evaluate((element) => element.removeAttribute('aria-label'))
  await expect(host.locator('[role="tablist"]')).not.toHaveAttribute('aria-label')
})
test('selects the first panel and changes panels by keyboard, skipping disabled tabs', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const first = page.locator('c2-tab', { hasText: 'First' })
  await expect(first).toHaveHostAria('aria-selected', 'true')
  await first.press('ArrowRight')
  await expect(page.locator('c2-tab', { hasText: 'Third' })).toBeFocused()
  await tabpanel(page).toBe('Third: Third content')
  await shown(page.getByText('First content', { exact: true })).toBe(false)
  await page.keyboard.press('Home')
  await expect(first).toHaveHostAria('aria-selected', 'true')
  await accessible(page)
})
test('consumer cancellation prevents a tab switch', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await page.locator('c2-tabs').evaluate((el) => el.addEventListener('tab-change', (event) => event.preventDefault()))
  await page.locator('c2-tab', { hasText: 'Third' }).click()
  await tabpanel(page).toBe('First: First content')
})
test('click emits one change and clearing selection restores the first panel', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const host = page.locator('c2-tabs')
  await watch(host, 'selection-change')
  await page.locator('c2-tab', { hasText: 'Third' }).click()
  await expect(host).toHaveAttribute('data-events', '[{"value":"three"}]')
  await props(host, { selectedTab: '' })
  await tabpanel(page).toBe('First: First content')
})

// Every test above renders parsed markup, which is the one path that never checks whether a custom element
// constructor added attributes. `document.createElement` does check, and it is how React, Angular and every
// other framework renderer builds an element — so a constructor that called `setAttribute` threw
// `NotSupportedError` and took the whole tab strip with it, invisibly to the suite.
test('tabs built with createElement, the way a framework renderer builds them, behave like parsed ones', async ({ page, renderScenario }) => {
  await renderScenario('<c2-tabs></c2-tabs>')
  await page.locator('c2-tabs').evaluate(async (tabs) => {
    for (const [id, label] of [
      ['one', 'First'],
      ['two', 'Second'],
    ]) {
      const tab = document.createElement('c2-tab')
      tab.setAttribute('for', id)
      tab.textContent = label
      const panel = document.createElement('div')
      panel.id = id
      panel.textContent = `${label} content`
      tabs.append(tab, panel)
      await customElements.whenDefined('c2-tab')
      await (tab as Element & { updateComplete?: Promise<boolean> }).updateComplete
    }
    await (tabs as Element & { updateComplete?: Promise<boolean> }).updateComplete
  })

  // The strip assigns its tabs to the header slot itself; nothing writes `slot` on them.
  await expect(page.locator('c2-tab[for="one"]')).not.toHaveAttribute('slot')
  await expect(page.locator('c2-tab[for="two"]')).toBeVisible()

  const first = page.locator('c2-tab', { hasText: 'First' })
  await expect(first).toHaveHostAria('aria-selected', 'true')
  await page.locator('c2-tab', { hasText: 'Second' }).click()
  await tabpanel(page).toBe('Second: Second content')
})

// `c2-list`, `c2-select`, `c2-table`, `c2-tabs` and `c2-virtual-list` all fire `selection-change`. If it bubbled,
// a selection made inside a tab panel would arrive at the tab strip's own listener and look like a tab switch,
// which is exactly the trap the event used to have while it was called `change`.
test('selection-change does not reach an ancestor', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="wrapper">${markup}</div>`)
  const wrapper = page.locator('#wrapper')
  await watch(wrapper, 'selection-change')
  const host = page.locator('c2-tabs')
  await watch(host, 'selection-change')

  await page.locator('c2-tab', { hasText: 'Third' }).click()

  await expect(host).toHaveAttribute('data-events', '[{"value":"three"}]')
  await expect(wrapper).toHaveAttribute('data-events', '[]')
})

// React hydrates server markup against what the element looks like after it upgrades: every attribute the element
// writes on itself is one the server never rendered, and React reports it as a mismatch. So the tabs state their
// role, selection, disabled state and panel through ElementInternals, and the hosts carry only what the author wrote.
test('states its semantics without writing host attributes, so server-rendered markup hydrates unchanged', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const hosts = page.locator('c2-tabs, c2-tab')
  const hostSemantics = () =>
    hosts.evaluateAll((elements) =>
      elements.flatMap((element) =>
        element
          .getAttributeNames()
          .filter((name) => name === 'role' || name.startsWith('aria-'))
          .map((name) => `${element.localName}[${name}]`),
      ),
    )
  const first = page.locator('c2-tab[for="one"]')
  const locked = page.locator('c2-tab[for="two"]')
  const third = page.locator('c2-tab[for="three"]')

  await expect(first).toHaveHostAria('aria-selected', 'true')
  expect(await hostSemantics()).toEqual([])
  for (const tab of [first, locked, third]) await expect(tab).toHaveHostAria('role', 'tab')
  await expect(locked).toHaveHostAria('aria-disabled', 'true')
  await expect(first).toHaveHostAria('aria-disabled', null)
  await expect(third).toHaveHostAria('aria-selected', 'false')
  expect(await first.evaluate((tab) => (tab as unknown as { internals: ElementInternals }).internals.ariaControlsElements?.map((panel) => panel.id))).toEqual([
    'one',
  ])

  await third.click()
  await expect(third).toHaveHostAria('aria-selected', 'true')
  await expect(first).toHaveHostAria('aria-selected', 'false')
  expect(await hostSemantics()).toEqual([])
  expect(await hostAria(third, 'role')).toBe('tab')
})

// A tab is selected and the panels are slotted while the page upgrades, before React (or any framework) hydrates.
// Writing `slot` on the children or reflecting `selected` would make the hydrated markup differ from the server's,
// so the strip assigns its slots by hand and the selected tab is a custom state.
test('upgrading and switching tabs write no slot or selected attribute on the children', async ({ page, renderScenario }) => {
  await renderScenario(
    markup
      .replace('<div id="one">', '<div id="one" role="tabpanel" aria-labelledby="tab-one">')
      .replace('<c2-tab for="one">', '<c2-tab for="one" id="tab-one">'),
  )
  const unauthored = () =>
    page.locator('c2-tabs').evaluate((tabs) =>
      [...tabs.children].flatMap((el) =>
        el
          .getAttributeNames()
          .filter((name) => !['for', 'disabled', 'id', 'tabindex'].includes(name) && !(el.id === 'one' && ['role', 'aria-labelledby'].includes(name)))
          .map((name) => `${el.localName}#${el.id || el.getAttribute('for')}[${name}]`),
      ),
    )
  const first = page.locator('c2-tab[for="one"]')
  const third = page.locator('c2-tab[for="three"]')

  await expect(first).toHaveHostAria('aria-selected', 'true')
  await expect(page.getByText('First content', { exact: true })).toBeVisible()
  await shown(page.getByText('Third content', { exact: true })).toBe(false)
  expect(await first.evaluate((el) => el.matches(':state(selected)'))).toBe(true)
  await expect(first).toHaveCSS('color', 'rgb(2, 101, 220)')
  expect(await unauthored()).toEqual([])

  await third.click()
  await expect(page.getByText('Third content', { exact: true })).toBeVisible()
  await shown(page.getByText('First content', { exact: true })).toBe(false)
  expect(await third.evaluate((el) => el.matches(':state(selected)'))).toBe(true)
  expect(await first.evaluate((el) => el.matches(':state(selected)'))).toBe(false)
  await expect(third).toHaveCSS('color', 'rgb(2, 101, 220)')
  // The tabpanel role and its label sit on the panel's wrapper in the shadow root, so no panel gained attributes.
  expect(await unauthored()).toEqual([])
  const wrapper = page.locator('c2-tabs .c2-tabs-panel[data-panel="three"]')
  await expect(wrapper).toHaveAttribute('role', 'tabpanel')
  await tabpanel(page, wrapper).toBe('Third: Third content')
})

test('tabs and panels added later are assigned to the strip', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await page.locator('c2-tabs').evaluate((tabs) => {
    const tab = document.createElement('c2-tab')
    tab.setAttribute('for', 'four')
    tab.textContent = 'Fourth'
    const panel = document.createElement('div')
    panel.id = 'four'
    panel.textContent = 'Fourth content'
    tabs.append(tab, panel)
  })
  await page.locator('c2-tab', { hasText: 'Fourth' }).click()
  await expect(page.getByText('Fourth content', { exact: true })).toBeVisible()
  await expect(page.locator('c2-tab[for="four"]')).not.toHaveAttribute('slot')
})

// Declarative shadow DOM (server rendering) always yields a named-mode shadow root, where `assign()` does nothing:
// the strip then falls back to writing `slot`, as it always did.
test('a server-rendered shadow root falls back to slot attributes', async ({ page, renderScenario }) => {
  await renderScenario('<div id="host"></div>')
  await page
    .locator('#host')
    .evaluate((host) =>
      host.setHTMLUnsafe(
        '<c2-tabs><template shadowrootmode="open"></template><c2-tab for="one">First</c2-tab><c2-tab for="two">Second</c2-tab><div id="one">First content</div><div id="two">Second content</div></c2-tabs>',
      ),
    )
  await expect(page.locator('c2-tab[for="one"]')).toHaveAttribute('slot', 'tab')
  await expect(page.getByText('First content', { exact: true })).toBeVisible()
  await page.locator('c2-tab', { hasText: 'Second' }).click()
  await expect(page.getByText('Second content', { exact: true })).toBeVisible()
  await shown(page.getByText('First content', { exact: true })).toBe(false)
})

// Find-in-page and text-fragment links reveal a `hidden="until-found"` element and fire `beforematch` on it first.
test('every enabled panel is findable while hidden, and a find selects its tab like a click', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const host = page.locator('c2-tabs')
  await page.locator('c2-tabs').evaluate((tabs) => {
    tabs.dataset.events = '[]'
    tabs.addEventListener('selection-change', (event) => {
      tabs.dataset.events = JSON.stringify([...JSON.parse(tabs.dataset.events!), (event as CustomEvent).detail])
    })
  })
  const wrapper = (id: string) => host.locator(`.c2-tabs-panel[data-panel="${id}"]`)
  await expect(wrapper('one')).not.toHaveAttribute('hidden')
  await expect(wrapper('three')).toHaveAttribute('hidden', 'until-found')
  // A disabled tab cannot be selected, so its panel is not findable.
  await expect(wrapper('two')).toHaveAttribute('hidden', '')
  await shown(page.getByText('Third content', { exact: true })).toBe(false)
  await expect(page.getByRole('tabpanel')).toHaveCount(1)

  await wrapper('three').evaluate((element) => element.dispatchEvent(new Event('beforematch', { bubbles: true })))
  await expect(page.locator('c2-tab[for="three"]')).toHaveHostAria('aria-selected', 'true')
  await expect(host).toHaveAttribute('data-events', '[{"value":"three"}]')
  await tabpanel(page).toBe('Third: Third content')
  await expect(wrapper('one')).toHaveAttribute('hidden', 'until-found')
})

// c2-tab reports no change to the strip, so a tab disabled after the last render leaves its panel `until-found`.
// A find that matches it then must not reveal it: the strip hides it again and keeps the selection.
test('a find in the panel of a tab disabled since the last render hides it again and keeps the selection', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('<c2-tab for="two" disabled>', '<c2-tab for="two">'))
  const host = page.locator('c2-tabs')
  const wrapper = host.locator('.c2-tabs-panel[data-panel="two"]')
  await expect(wrapper).toHaveAttribute('hidden', 'until-found')

  await page.locator('c2-tab[for="two"]').evaluate((tab) => ((tab as HTMLElement & { disabled: boolean }).disabled = true))
  // The browser reveals a matched panel right after `beforematch`: mimic it by removing `hidden` in the same task.
  await wrapper.evaluate((element) => {
    element.dispatchEvent(new Event('beforematch', { bubbles: true }))
    element.removeAttribute('hidden')
  })
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))

  await expect(wrapper).toHaveAttribute('hidden', '')
  await shown(page.getByText('Locked content', { exact: true })).toBe(false)
  await expect(page.locator('c2-tab[for="one"]')).toHaveHostAria('aria-selected', 'true')
  await expect(page.locator('c2-tab[for="two"]')).toHaveHostAria('aria-selected', 'false')
  await expect(host).toHaveJSProperty('selectedTab', 'one')
})

// Code tabs: strips with one `sync-key` switch together, matched by label, and remember the choice.
const group = (prefix: string, selected = '') =>
  `<c2-tabs sync-key="pm" aria-label="Package manager ${prefix}"${selected ? ` selected-tab="${prefix}-${selected}"` : ''}><c2-tab for="${prefix}-npm">npm</c2-tab><c2-tab for="${prefix}-pnpm">pnpm</c2-tab><c2-tab for="${prefix}-yarn" label="yarn"></c2-tab><div id="${prefix}-npm">${prefix} npm</div><div id="${prefix}-pnpm">${prefix} pnpm</div><div id="${prefix}-yarn">${prefix} yarn</div></c2-tabs>`

test('strips with the same sync-key follow a pick made in one of them, and others do not', async ({ page, renderScenario }) => {
  await page.goto('/packages/components/tabs/test/scenarios.html')
  await page.evaluate(() => localStorage.clear())
  await renderScenario(
    group('a') +
      group('b') +
      '<c2-tabs sync-key="other"><c2-tab for="c-npm">npm</c2-tab><c2-tab for="c-pnpm">pnpm</c2-tab><div id="c-npm">c npm</div><div id="c-pnpm">c pnpm</div></c2-tabs>' +
      '<c2-tabs><c2-tab for="d-npm">npm</c2-tab><c2-tab for="d-pnpm">pnpm</c2-tab><div id="d-npm">d npm</div><div id="d-pnpm">d pnpm</div></c2-tabs>',
  )
  const b = page.locator('c2-tabs').nth(1)
  await watch(b, 'selection-change')

  await page.locator('c2-tab[for="a-pnpm"]').click()
  await expect(page.locator('c2-tab[for="b-pnpm"]')).toHaveHostAria('aria-selected', 'true')
  await expect(b).toHaveAttribute('data-events', '[{"value":"b-pnpm"}]')
  await expect(page.locator('c2-tab[for="c-npm"]')).toHaveHostAria('aria-selected', 'true')
  await expect(page.locator('c2-tab[for="d-npm"]')).toHaveHostAria('aria-selected', 'true')

  // Keyboard picks sync too; a `label` attribute matches like text.
  await page.locator('c2-tab[for="b-pnpm"]').press('ArrowRight')
  await expect(page.locator('c2-tab[for="a-yarn"]')).toHaveHostAria('aria-selected', 'true')
  expect(await page.evaluate(() => localStorage.getItem('c2n-tabs:pm'))).toBe('yarn')
  await accessible(page)
})

test('a sync-key group opens on the remembered choice', async ({ page, renderScenario }) => {
  await page.goto('/packages/components/tabs/test/scenarios.html')
  await page.evaluate(() => localStorage.setItem('c2n-tabs:pm', 'pnpm'))
  await renderScenario(group('a', 'npm') + group('b'))
  await expect(page.locator('c2-tab[for="a-pnpm"]')).toHaveHostAria('aria-selected', 'true')
  await expect(page.locator('c2-tab[for="b-pnpm"]')).toHaveHostAria('aria-selected', 'true')
  await expect(page.locator('c2-tabs').first()).toHaveJSProperty('selectedTab', 'a-pnpm')
  await page.evaluate(() => localStorage.clear())
})

test('without a sync-key nothing is shared or stored', async ({ page, renderScenario }) => {
  await page.goto('/packages/components/tabs/test/scenarios.html')
  await page.evaluate(() => localStorage.clear())
  await renderScenario(markup + markup.replaceAll('"one"', '"one-b"').replaceAll('"two"', '"two-b"').replaceAll('"three"', '"three-b"'))
  await page.locator('c2-tab[for="three"]').click()
  await expect(page.locator('c2-tab[for="three"]')).toHaveHostAria('aria-selected', 'true')
  await expect(page.locator('c2-tab[for="one-b"]')).toHaveHostAria('aria-selected', 'true')
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
})

// #501: six tabs in a phone-width strip.
const crowded = (attributes = 'overflow="scroll"', width = 240, selected = 'a') =>
  `<div style="width: ${width}px"><c2-tabs ${attributes} selected-tab="${selected}" aria-label="Sections">${['a', 'b', 'c', 'd', 'e', 'f']
    .map((id) => `<c2-tab for="${id}">Section ${id.toUpperCase()}</c2-tab>`)
    .join('')}${['a', 'b', 'c', 'd', 'e', 'f'].map((id) => `<div id="${id}">Panel ${id}</div>`).join('')}</c2-tabs></div>`

const strip = (page: Page) => page.locator('c2-tabs').locator('.c2-tabs-header')
const edges = (page: Page) => strip(page).evaluate((header) => ['overflow-start', 'overflow-end'].filter((name) => header.classList.contains(name)))
/**
 * Whether the tab lies wholly inside the strip's visible box, give or take a pixel: the scroll range is whole pixels,
 * so with a font that gives the tabs fractional widths the last tab of a right-to-left strip stops up to a pixel short
 * of the edge (as `c2-tab-nav`'s 1px root margin allows for).
 */
const inView = (page: Page, id: string) =>
  page.evaluate((id) => {
    const header = document.querySelector('c2-tabs')!.shadowRoot!.querySelector('.c2-tabs-header')!.getBoundingClientRect()
    const tab = document.querySelector(`c2-tab[for="${id}"]`)!.getBoundingClientRect()
    return tab.left >= header.left - 1 && tab.right <= header.right + 1
  }, id)

test('overflow="scroll" keeps the strip inside its container and fades the edge where tabs are hidden', async ({ page, renderScenario }) => {
  await renderScenario(crowded())
  const host = page.locator('c2-tabs')
  expect(await host.evaluate((element) => Math.round(element.getBoundingClientRect().width))).toBe(240)
  await expect.poll(() => strip(page).evaluate((header) => header.scrollWidth > header.clientWidth)).toBe(true)
  await expect.poll(() => edges(page)).toEqual(['overflow-end'])
  await strip(page).evaluate((header) => header.scrollTo({ left: header.scrollWidth, behavior: 'instant' }))
  await expect.poll(() => edges(page)).toEqual(['overflow-start'])
  await strip(page).evaluate((header) => header.scrollTo({ left: 200, behavior: 'instant' }))
  await expect.poll(() => edges(page)).toEqual(['overflow-start', 'overflow-end'])
  await accessible(page)
})

test('overflow="scroll" scrolls the selected tab into view, on load, on a pick and from the keyboard', async ({ page, renderScenario }) => {
  await renderScenario(crowded('overflow="scroll"', 240, 'e'))
  await expect.poll(() => inView(page, 'e')).toBe(true)
  await expect.poll(() => inView(page, 'a')).toBe(false)

  await props(page.locator('c2-tabs'), { selectedTab: 'a' })
  await expect.poll(() => inView(page, 'a')).toBe(true)

  // The arrow keys reach every tab, each scrolled into view as it is selected.
  await page.locator('c2-tab[for="a"]').focus()
  for (const id of ['b', 'c', 'd', 'e', 'f']) {
    await page.keyboard.press('ArrowRight')
    await expect(page.locator(`c2-tab[for="${id}"]`)).toBeFocused()
    await expect.poll(() => inView(page, id)).toBe(true)
  }
  await expect(page.locator('c2-tabs')).toHaveJSProperty('selectedTab', 'f')
  // Only the strip scrolled: the page did not.
  expect(await page.evaluate(() => window.scrollX)).toBe(0)
})

test('without overflow="scroll" the strip does not scroll and draws no fade', async ({ page, renderScenario }) => {
  await renderScenario(crowded(''))
  await expect.poll(() => strip(page).evaluate((header) => getComputedStyle(header).overflowX)).toBe('visible')
  await expect.poll(() => edges(page)).toEqual([])
  expect(await page.locator('c2-tabs').evaluate((element) => element.getAttributeNames())).toEqual(['selected-tab', 'aria-label'])
})

for (const font of ['inherit', 'DejaVu Sans']) {
  test(`overflow="scroll" in a right-to-left strip reveals the selected tab and fades the far edge (font: ${font})`, async ({ page, renderScenario }) => {
    // DejaVu Sans, the Linux CI runner's font, gives the tabs fractional widths, which the scroll range rounds.
    await renderScenario(`<div dir="rtl" style="font-family: ${font}">${crowded()}</div>`)
    await expect.poll(() => inView(page, 'a')).toBe(true)
    await expect.poll(() => edges(page)).toEqual(['overflow-end'])
    await props(page.locator('c2-tabs'), { selectedTab: 'f' })
    await expect.poll(() => inView(page, 'f')).toBe(true)
    await expect.poll(() => edges(page)).toEqual(['overflow-start'])
  })
}

// #501, `overflow="menu"`: the tabs that do not fit fold into a "More" menu; the selected one never does.
const shownTabs = (page: Page) =>
  page
    .locator('c2-tabs')
    .evaluate((element) => [...element.querySelectorAll('c2-tab')].filter((tab) => tab.assignedSlot?.name === 'tab').map((tab) => tab.getAttribute('for')))
const more = (page: Page) => page.locator('c2-tabs').locator('.more')

test('overflow="menu" folds the tabs that do not fit, from the end, behind a More trigger', async ({ page, renderScenario }) => {
  await renderScenario(crowded('overflow="menu"', 420))
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c'])
  await expect(more(page)).toBeVisible()
  await expect(more(page)).toHaveAttribute('aria-label', '3 more tabs')
  // Shown tabs and the trigger stay inside the strip.
  const right = await page.locator('c2-tabs').evaluate((element) => element.getBoundingClientRect().right)
  expect((await more(page).boundingBox())!.x + (await more(page).boundingBox())!.width).toBeLessThanOrEqual(right + 0.5)
  // Folding writes no `slot` on the tabs: they are routed between slots by hand.
  expect(await page.locator('c2-tab').evaluateAll((tabs) => tabs.filter((tab) => tab.hasAttribute('slot')).length)).toBe(0)

  await more(page).click()
  await expect
    .poll(() => page.locator('c2-menu-item').evaluateAll((rows) => rows.filter((row) => row.checkVisibility()).map((row) => row.textContent?.trim())))
    .toEqual(['Section D', 'Section E', 'Section F'])
  await page.locator('c2-menu-item', { hasText: 'Section F' }).click()
  await expect(page.locator('c2-tabs')).toHaveJSProperty('selectedTab', 'f')
  await expect.poll(() => shownTabs(page)).toContain('f')
  await expect(page.locator('c2-tab[for="f"]')).toBeFocused()
  await expect(page.locator('#f')).toBeVisible()
  await accessible(page)
})

test('overflow="menu" keeps the selected tab, unfolds as the strip widens, and shows no trigger when all fit', async ({ page, renderScenario }) => {
  await renderScenario(crowded('overflow="menu"', 420, 'e'))
  await expect.poll(() => shownTabs(page)).toContain('e')
  await page.locator('c2-tabs').evaluate((element) => ((element.parentElement as HTMLElement).style.width = '1200px'))
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  await expect(more(page)).toBeHidden()
})

test('overflow="menu": the arrow keys reach folded tabs and bring them into the strip', async ({ page, renderScenario }) => {
  await renderScenario(crowded('overflow="menu"', 420))
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c'])
  await page.locator('c2-tab[for="c"]').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('c2-tab[for="d"]')).toBeFocused()
  await expect(page.locator('c2-tabs')).toHaveJSProperty('selectedTab', 'd')
  await expect.poll(() => shownTabs(page)).toContain('d')
  await page.keyboard.press('End')
  await expect(page.locator('c2-tab[for="f"]')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(page.locator('c2-tab[for="a"]')).toBeFocused()
})

test('overflow="menu": a vetoed tab-change keeps the current tab when a folded one is picked', async ({ page, renderScenario }) => {
  await renderScenario(crowded('overflow="menu"', 420))
  await page.locator('c2-tabs').evaluate((element) => element.addEventListener('tab-change', (event) => event.preventDefault()))
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c'])
  await more(page).click()
  await page.locator('c2-menu-item', { hasText: 'Section E' }).click()
  await expect(page.locator('c2-tabs')).toHaveJSProperty('selectedTab', 'a')
})

test('overflow="menu": the trigger follows the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${crowded('overflow="menu"', 420)}</div>`)
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c'])
  await expect(more(page)).toHaveAttribute('aria-label', '3 onglets de plus')
  await expect(more(page)).toContainText('Plus')
})

// Review fixes: switching modes after the first render keeps every tab; a stretched tab look still unfolds.
test('switching overflow after the first render keeps the tabs in the strip', async ({ page, renderScenario }) => {
  await renderScenario(crowded('', 1200))
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  for (const overflow of ['menu', 'visible', 'scroll', 'menu']) {
    await props(page.locator('c2-tabs'), { overflow })
    await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  }
  await page.locator('c2-tabs').evaluate((element) => ((element.parentElement as HTMLElement).style.width = '420px'))
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c'])
  await props(page.locator('c2-tabs'), { overflow: 'visible' })
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
})

test('overflow="menu" with stretched tabs folds and unfolds as the strip changes width', async ({ page, renderScenario }) => {
  await renderScenario(crowded('overflow="menu" style="--c2-tabs__tab--flex: 1 1 0"', 420))
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c'])
  await page.locator('c2-tabs').evaluate((element) => ((element.parentElement as HTMLElement).style.width = '1200px'))
  await expect.poll(() => shownTabs(page)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
})

test('overflow="scroll" keeps a scroll the user made when a tab resizes', async ({ page, renderScenario }) => {
  await renderScenario(crowded())
  // The strip's first edge report brings the selected tab into view once layout has settled, undoing a scroll made
  // before it: scroll until the scroll holds across a frame, as a person scrolling after that would see.
  await expect
    .poll(() =>
      strip(page).evaluate(async (header) => {
        header.scrollTo({ left: header.scrollWidth, behavior: 'instant' })
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        return header.scrollLeft
      }),
    )
    .toBeGreaterThan(100)
  const scrolled = await strip(page).evaluate((header) => header.scrollLeft)
  // A tab growing is not a reason to jump back to the selected (first) tab.
  await page.locator('c2-tab[for="c"]').evaluate((tab) => (tab.textContent = 'Section C, renamed'))
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(await strip(page).evaluate((header) => header.scrollLeft)).toBe(scrolled)
})

test('the chevron of the More trigger is a part an app can hide, and the trigger shrinks by its width and gap', async ({ page, renderScenario }) => {
  await renderScenario(crowded('overflow="menu"', 420))
  await expect(more(page)).toBeVisible()
  const icon = more(page).locator('[part="more-icon"]')
  await expect(icon).toBeVisible()
  const before = (await more(page).boundingBox())!.width
  const gap = await more(page).evaluate((button) => parseFloat(getComputedStyle(button).columnGap) || 0)
  await page.addStyleTag({ content: 'c2-tabs::part(more-icon) { display: none }' })
  await expect(icon).toBeHidden()
  expect(before - (await more(page).boundingBox())!.width).toBeCloseTo(16 + gap, 0)
  // The trigger still sits inside the strip.
  const right = await page.locator('c2-tabs').evaluate((element) => element.getBoundingClientRect().right)
  expect((await more(page).boundingBox())!.x + (await more(page).boundingBox())!.width).toBeLessThanOrEqual(right + 0.5)
})

test('the indicator spans the selected tab when the tabs are drawn scaled', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="scale: 0.5; width: 400px">${markup.replace('<c2-tabs>', '<c2-tabs selected-tab="three">')}</div>`)
  const gap = () =>
    page.locator('c2-tabs').evaluate((tabs) => {
      const indicator = tabs.shadowRoot!.querySelector('.selection-indicator')!.getBoundingClientRect()
      const tab = tabs.querySelector('[for="three"]')!.getBoundingClientRect()
      return Math.max(Math.abs(indicator.left - tab.left), Math.abs(indicator.right - tab.right))
    })
  await expect.poll(gap).toBeLessThan(0.6)
})
