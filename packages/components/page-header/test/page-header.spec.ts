import type { Page } from '@playwright/test'
import { test, expect, watch, accessible } from '../../../../tests/component-fixture'

const header = (attributes = '', frame = '', actions?: string, after = '') => `
  <div class="frame ${frame}">
    <c2-page-header ${attributes}>
      <c2-breadcrumb slot="breadcrumb">
        <c2-link-button href="#payouts">Payouts</c2-link-button>
        <c2-link-button href="#batches">Batches</c2-link-button>
        <c2-link-button>B-0412</c2-link-button>
      </c2-breadcrumb>
      <span slot="leading" aria-hidden="true">▣</span>
      <h1>October supplier run</h1>
      <c2-badge slot="title-suffix" tone="warning">Awaiting approval</c2-badge>
      <p slot="description">12 payouts to EU suppliers, due before the SEPA cut-off.</p>
      <span slot="meta">Total €1,284,300.00</span>
      ${
        actions ??
        `<c2-link-button slot="actions" href="#export">Export</c2-link-button>
         <c2-button slot="actions" overflow-priority="2" class="reject">Reject</c2-button>
         <c2-button slot="actions" primary>Approve batch</c2-button>`
      }
      <nav slot="navigation" aria-label="Batch"><a href="#p" aria-current="page">Payouts</a> <a href="#a">Activity</a></nav>
      <div slot="toolbar"><input aria-label="Search payouts" /></div>
    </c2-page-header>
    ${after}
  </div>`

// Menu rows state their role through ElementInternals, which getByRole does not read.
const row = (page: Page, name: string) => page.locator('c2-menu-item', { hasText: name })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('renders every part with the author heading', async ({ page, renderScenario }) => {
  await renderScenario(header())
  await expect(page.getByRole('heading', { level: 1, name: 'October supplier run' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible()
  await expect(page.getByText('Awaiting approval')).toBeVisible()
  await expect(page.getByText('12 payouts')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Batch' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Search payouts' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to Batches' })).toBeHidden()
  // The heading takes the title style, from the shadow root.
  expect(await page.locator('h1').evaluate((h1) => getComputedStyle(h1).fontSize)).toBe('24px')
  // The primary action is drawn last whatever its position in the markup.
  const order = await page
    .locator('c2-page-header [slot="actions"]')
    .evaluateAll((actions) =>
      actions.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((action) => action.textContent?.trim()),
    )
  expect(order).toEqual(['Export', 'Reject', 'Approve batch'])
})

test('narrow: the parent link replaces the breadcrumb, derived or slotted', async ({ page, renderScenario }) => {
  await renderScenario(header('', 'narrow'))
  const host = page.locator('c2-page-header')
  await expect(host).toHaveState('narrow')
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeHidden()
  const back = page.getByRole('link', { name: 'Back to Batches' })
  await expect(back).toBeVisible()
  await expect(back).toHaveAttribute('href', '#batches')
  await host.evaluate((element) => element.setAttribute('parent-label', 'All batches'))
  await expect(page.getByRole('link', { name: 'Back to All batches' })).toBeVisible()
  await host.evaluate((element) => element.insertAdjacentHTML('afterbegin', '<a slot="parent" href="#up">Up one level</a>'))
  await expect(page.getByRole('link', { name: 'Up one level' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Back to/ })).toHaveCount(0)
})

test('actions fold into More actions by priority; the primary never folds', async ({ page, renderScenario }) => {
  const actions = `
    <c2-button slot="actions" overflow-priority="1" class="a">Duplicate</c2-button>
    <c2-link-button slot="actions" href="#export" class="b">Export</c2-link-button>
    <c2-button slot="actions" overflow-priority="5" class="c" disabled>Archive</c2-button>
    <c2-button slot="actions" primary>Approve batch</c2-button>`
  await renderScenario(header('', '', actions))
  const host = page.locator('c2-page-header')
  await host.evaluate((element) =>
    element.addEventListener('overflow-change', (event) =>
      element.setAttribute('data-folded', (event as CustomEvent<{ folded: Element[] }>).detail.folded.map((action) => action.textContent?.trim()).join('|')),
    ),
  )
  await expect(page.getByRole('button', { name: 'More actions' })).toBeHidden()

  const width = (value: string) => host.evaluate((element, w) => ((element as HTMLElement).style.width = w), value)
  await width('640px')
  await expect(host).toHaveState('has-folded')
  const folded = () =>
    host.evaluate((element) => (element as HTMLElement & { foldedActions: Element[] }).foldedActions.map((action) => action.textContent?.trim()))
  // No priority folds first, then the lowest priority.
  await expect.poll(folded).toContain('Export')
  expect(await folded()).not.toContain('Approve batch')
  await expect(page.locator('.b')).toBeHidden()

  await width('300px')
  await expect(host).toHaveState('narrow')
  await expect.poll(folded).toEqual(expect.arrayContaining(['Duplicate', 'Export']))
  await expect(page.getByRole('button', { name: 'Approve batch' })).toBeVisible()
  await expect(host).toHaveAttribute('data-folded', /Duplicate/)

  await page.getByRole('button', { name: 'More actions' }).click()
  const exportRow = row(page, 'Export')
  await expect(exportRow).toBeVisible()
  if ((await folded()).includes('Archive')) await expect(row(page, 'Archive')).toHaveAttribute('disabled', '')
  await page.locator('.a').evaluate((button) => button.addEventListener('click', () => button.setAttribute('data-clicked', '')))
  await row(page, 'Duplicate').click()
  await expect(page.locator('.a')).toHaveAttribute('data-clicked', '')
  await page.getByRole('button', { name: 'More actions' }).click()
  await row(page, 'Export').click()
  await expect(page).toHaveURL(/#export$/)
})

test('a folded submit button submits its form; the menu event stays inside', async ({ page, renderScenario }) => {
  const actions = `
    <c2-button slot="actions" type="submit" class="save">Save draft</c2-button>
    <c2-button slot="actions" class="x">Preview</c2-button>
    <c2-button slot="actions" primary>Publish</c2-button>`
  await renderScenario(`<form onsubmit="event.preventDefault(); this.dataset.submitted = 'yes'">${header('', 'narrow', actions)}</form>`)
  await page.locator('form').evaluate((form) => form.addEventListener('menu-select', () => form.setAttribute('data-leaked', '')))
  await page.locator('c2-page-header').evaluate((element) => ((element as HTMLElement).style.width = '260px'))
  await expect(page.getByRole('button', { name: 'More actions' })).toBeVisible()
  await page.getByRole('button', { name: 'More actions' }).click()
  await row(page, 'Save draft').click()
  await expect(page.locator('form')).toHaveAttribute('data-submitted', 'yes')
  await expect(page.locator('form')).not.toHaveAttribute('data-leaked', '')
})

test('sticky: the condensed bar keeps the title and the primary action until the end of the page', async ({ page, renderScenario }) => {
  await renderScenario(header('sticky', '', undefined, '<div class="tall"></div>'))
  const host = page.locator('c2-page-header')
  await watch(host, 'condensed-change')
  const primary = page.getByRole('button', { name: 'Approve batch' })
  const node = await primary.elementHandle()
  await page.mouse.wheel(0, 600)
  await expect(host).toHaveState('condensed')
  await expect(page.locator('h1')).not.toBeInViewport()
  await expect(primary).toBeInViewport()
  expect(await primary.evaluate((element, original) => element === original, node)).toBe(true)
  await page.mouse.wheel(0, 1400)
  await expect(primary).toBeInViewport()
  await expect(host.locator('[part="condensed"]')).toBeInViewport()
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(host).not.toHaveState('condensed')
  await expect(host).toHaveAttribute('data-events', '[{"condensed":true},{"condensed":false}]')
})

test('not sticky: never condenses', async ({ page, renderScenario }) => {
  await renderScenario(header('', '', undefined, '<div class="tall"></div>'))
  await page.mouse.wheel(0, 800)
  await expect(page.locator('h1')).not.toBeInViewport()
  await expect(page.locator('c2-page-header')).not.toHaveState('condensed')
})

test('inside a shell that scrolls main, the bar sticks to the top of main', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-app-shell scrolling="main" style="--c2-app-shell--height: 600px">
      <header slot="header" style="height: 56px">App</header>
      ${header('sticky', '', undefined, '<div class="tall"></div>')}
    </c2-app-shell>`)
  const host = page.locator('c2-page-header')
  // Scroll main itself: a wheel over the header reaches main later in WebKit.
  await page.locator('c2-app-shell').evaluate((shell) => (shell.shadowRoot!.querySelector('main')!.scrollTop = 700))
  await expect(host).toHaveState('condensed')
  await expect.poll(async () => Math.round((await host.locator('[part="condensed"]').boundingBox())?.y ?? -1)).toBe(56)
  await expect(page.getByRole('button', { name: 'Approve batch' })).toBeInViewport()
})

test('nothing is written on the host or the actions', async ({ page, renderScenario }) => {
  await renderScenario(header('', 'narrow'))
  expect(await page.locator('c2-page-header').evaluate((element) => element.getAttributeNames())).toEqual([])
  expect(await page.locator('[slot="actions"]').evaluateAll((actions) => actions.map((action) => action.getAttribute('slot')))).toEqual([
    'actions',
    'actions',
    'actions',
  ])
})

test('localised More actions and Back to', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div lang="fr">${header('', 'narrow', '<c2-button slot="actions">Un</c2-button><c2-button slot="actions">Deux</c2-button><c2-button slot="actions">Trois</c2-button><c2-button slot="actions">Quatre</c2-button><c2-button slot="actions" primary>Valider</c2-button>')}</div>`,
  )
  await expect(page.getByRole('link', { name: 'Retour à Batches' })).toBeVisible()
  await page.locator('c2-page-header').evaluate((element) => ((element as HTMLElement).style.width = '300px'))
  await expect(page.getByRole('button', { name: 'Plus d’actions' })).toBeVisible()
})

test('accessible, wide and narrow', async ({ page, renderScenario }) => {
  await renderScenario(header())
  await accessible(page)
  await renderScenario(header('', 'narrow'))
  await accessible(page)
})

test('a server-rendered (declarative) shadow root shows every part, wraps instead of folding and writes nothing', async ({ page, renderScenario }) => {
  await renderScenario('<div id="mount" style="width: 300px"></div>')
  await page.locator('#mount').evaluate((mount) =>
    mount.setHTMLUnsafe(`<c2-page-header><template shadowrootmode="open"></template>
      <c2-breadcrumb slot="breadcrumb"><c2-link-button href="#payouts">Payouts</c2-link-button><c2-link-button href="#batches">Batches</c2-link-button><c2-link-button>B-0412</c2-link-button></c2-breadcrumb>
      <h1>October supplier run</h1>
      <c2-badge slot="title-suffix">Draft</c2-badge>
      <c2-button slot="actions">Duplicate</c2-button><c2-button slot="actions">Export</c2-button><c2-button slot="actions" primary>Approve batch</c2-button>
    </c2-page-header>`),
  )
  const host = page.locator('c2-page-header')
  await expect(page.getByRole('heading', { name: 'October supplier run' })).toBeVisible()
  await expect(page.getByText('Draft')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to Batches' })).toBeVisible()
  for (const name of ['Duplicate', 'Export', 'Approve batch']) await expect(page.getByRole('button', { name })).toBeVisible()
  await expect(page.getByRole('button', { name: 'More actions' })).toHaveCount(0)
  expect(await page.locator('[slot="actions"]').evaluateAll((actions) => actions.map((action) => action.getAttribute('slot')))).toEqual([
    'actions',
    'actions',
    'actions',
  ])
  expect(await host.evaluate((element) => element.getAttributeNames())).toEqual([])
})

test('the condensed bar follows a title that changes', async ({ page, renderScenario }) => {
  await renderScenario(header('sticky', '', undefined, '<div class="tall"></div>'))
  const host = page.locator('c2-page-header')
  await page.mouse.wheel(0, 600)
  await expect(host).toHaveState('condensed')
  await page.locator('h1').evaluate((h1) => (h1.textContent = 'November supplier run'))
  await expect(host.locator('[part="condensed"]')).toContainText('November supplier run')
})

test('inside a shell that scrolls the page, the bar sits under the shell header', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-app-shell>
      <header slot="header" style="height: 56px; background: white">App</header>
      ${header('sticky', '', undefined, '<div class="tall"></div>')}
    </c2-app-shell>`)
  const host = page.locator('c2-page-header')
  await expect.poll(() => host.evaluate((element) => getComputedStyle(element).getPropertyValue('--c2-app-shell--sticky-offset').trim())).toBe('56px')
  await page.mouse.wheel(0, 700)
  await expect(host).toHaveState('condensed')
  await expect.poll(async () => Math.round((await host.locator('[part="condensed"]').boundingBox())?.y ?? -1)).toBe(56)
})

test('actions that grow after the first measurement (a late upgrade) fold', async ({ page, renderScenario }) => {
  await renderScenario(
    header(
      '',
      '',
      '<button slot="actions" class="late">A</button><button slot="actions" class="late">B</button><button slot="actions" primary>Approve</button>',
    ),
  )
  const host = page.locator('c2-page-header')
  await host.evaluate((element) => ((element as HTMLElement).style.width = '420px'))
  await expect(host).toHaveState('narrow')
  await expect(page.getByRole('button', { name: 'More actions' })).toBeHidden()
  await page.locator('.late').evaluateAll((buttons) => buttons.forEach((button) => ((button as HTMLElement).style.width = '200px')))
  await expect(host).toHaveState('has-folded')
  await expect(page.getByRole('button', { name: 'More actions' })).toBeVisible()
})

const navBar = (attributes = 'sticky large-title') => `
  <div class="phone" style="width: 390px; height: 480px; overflow: auto">
    <c2-page-header ${attributes}>
      <c2-breadcrumb slot="breadcrumb">
        <c2-link-button href="#settings">Settings</c2-link-button>
        <c2-link-button>Notifications</c2-link-button>
      </c2-breadcrumb>
      <h1>Notifications</h1>
      <c2-button slot="actions" primary>Done</c2-button>
    </c2-page-header>
    <div style="height: 1600px"></div>
  </div>`

/** A value from the page header's shadow root, as the stylesheet resolves it. */
const shadowStyle = (page: Page, selector: string, property: string) =>
  page
    .locator('c2-page-header')
    .evaluate((element, [selector, property]) => getComputedStyle(element.shadowRoot!.querySelector(selector)!).getPropertyValue(property), [
      selector,
      property,
    ] as const)

const scrollPhone = (page: Page, top: number) => page.locator('.phone').evaluate((phone, value) => (phone.scrollTop = value), top)

/** Scroll-driven animations are a progressive enhancement: the engines without them keep the condensed toggle. */
const scrollDriven = (page: Page) => page.evaluate(() => CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)'))

test('narrow: a lone primary action lines up with the title', async ({ page, renderScenario }) => {
  await renderScenario(navBar(''))
  const left = async (selector: string) => (await page.locator(selector).boundingBox())!.x
  expect(Math.abs((await left('c2-button')) - (await left('h1')))).toBeLessThan(1)
})

test('large-title: the title stays large on narrow widths', async ({ page, renderScenario }) => {
  await renderScenario(navBar('large-title'))
  await expect(page.locator('c2-page-header')).toHaveState('narrow')
  expect(await page.locator('h1').evaluate((h1) => getComputedStyle(h1).fontSize)).toBe('32px')
  // Without it, the narrow title shrinks as before.
  await renderScenario(navBar(''))
  await expect(page.locator('c2-page-header')).toHaveState('narrow')
  expect(await page.locator('h1').evaluate((h1) => getComputedStyle(h1).fontSize)).toBe('20px')
})

test('large-title in a scrolling pane: collapses into a bar with a centred title, the back link and the primary action', async ({ page, renderScenario }) => {
  await renderScenario(navBar())
  const host = page.locator('c2-page-header')
  await watch(host, 'condensed-change')
  // The back control: the parent link, repeated in the bar (inert until condensed).
  await expect(host.locator('.parent .parent-link')).toBeVisible()
  await scrollPhone(page, 400)
  await expect(host).toHaveState('condensed')
  const bar = host.locator('[part="condensed"]')
  await expect(bar).toBeInViewport()
  await expect(bar).toContainText('Notifications')
  // The bar's title is centred on the bar, whatever sits at each end.
  const centre = await host.evaluate((element) => {
    const bar = element.shadowRoot!.querySelector('.condensed-bar')!.getBoundingClientRect()
    const title = element.shadowRoot!.querySelector('.condensed-title')!.getBoundingClientRect()
    return Math.abs(bar.left + bar.width / 2 - (title.left + title.width / 2))
  })
  expect(centre).toBeLessThan(2)
  await expect.poll(() => shadowStyle(page, '.condensed-bar', 'opacity')).toBe('1')
  // The bar's back control is reachable once the title has gone.
  expect(await shadowStyle(page, '.condensed-bar .parent-link', 'visibility')).toBe('visible')
  await host.evaluate((element) => (element.shadowRoot!.querySelector('.condensed-bar .parent-link') as HTMLElement).focus())
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#settings$/)
  const done = page.getByRole('button', { name: 'Done' })
  await expect
    .poll(async () => {
      const barBox = (await bar.boundingBox())!
      const box = (await done.boundingBox())!
      return box.y >= barBox.y - 1 && box.y + box.height <= barBox.y + barBox.height + 1
    })
    .toBe(true)
  await scrollPhone(page, 0)
  await expect(host).not.toHaveState('condensed')
  await expect(host).toHaveAttribute('data-events', '[{"condensed":true},{"condensed":false}]')
})

test('large-title: a bar too narrow to centre the title still shows it beside the back link', async ({ page, renderScenario }) => {
  await renderScenario(navBar().replace('width: 390px', 'width: 200px'))
  const host = page.locator('c2-page-header')
  await scrollPhone(page, 400)
  await expect(host).toHaveState('condensed')
  const title = await host.evaluate((element) => element.shadowRoot!.querySelector('.condensed-title')!.getBoundingClientRect().width)
  expect(title).toBeGreaterThan(20)
})

test('large-title: a header holding only its title condenses on the page scroller too', async ({ page, renderScenario }) => {
  await renderScenario(`<div class="frame narrow"><c2-page-header sticky large-title><h1>Inbox</h1></c2-page-header><div class="tall"></div></div>`)
  const host = page.locator('c2-page-header')
  // Not one turn of the wheel, which a busy page can miss.
  await page.evaluate(() => window.scrollTo(0, 300))
  await expect(host).toHaveState('condensed')
  await expect(host.locator('[part="condensed"]')).toBeInViewport()
  await expect(host.locator('[part="condensed"]')).toContainText('Inbox')
})

/** Scrolls the pane step by step and records how far the fade and the condensed state have gone at each step. */
const fadeSteps = (page: Page, until: number) =>
  page.locator('c2-page-header').evaluate(async (element, until) => {
    const pane = element.parentElement!
    const root = element.shadowRoot!
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const steps: { top: number; title: number; bar: number; condensed: boolean; inert: boolean }[] = []
    for (let top = 0; top <= until; top += 4) {
      pane.scrollTop = top
      await frame()
      steps.push({
        top,
        title: Number(getComputedStyle(root.querySelector('.heading')!).opacity),
        bar: Number(getComputedStyle(root.querySelector('.condensed-bar')!).opacity),
        condensed: root.querySelector('.c2-page-header')!.classList.contains('condensed'),
        inert: root.querySelector('.condensed-bar')!.hasAttribute('inert'),
      })
    }
    return steps
  }, until)

test('large-title: the fade follows the scroll position where scroll-driven animations exist', async ({ page, renderScenario }) => {
  await renderScenario(navBar())
  test.skip(!(await scrollDriven(page)), 'No scroll-driven animations: the condensed toggle is the whole behaviour')
  const steps = await fadeSteps(page, 200)
  expect(steps[0]).toMatchObject({ title: 1, bar: 0, condensed: false, inert: true })
  // Part way: both half drawn, the bar still inert (its back link out of reach).
  const midway = steps.filter((step) => step.title > 0.1 && step.title < 0.9)
  expect(midway.length).toBeGreaterThan(1)
  for (const step of midway) expect(step).toMatchObject({ condensed: false, inert: true })
  expect(midway.some((step) => step.bar > 0.1 && step.bar < 0.9)).toBe(true)
  // The fade is complete by the time the header condenses.
  const first = steps.find((step) => step.condensed)!
  expect(first).toMatchObject({ bar: 1, inert: false })
  expect(first.title).toBeLessThan(0.05)
})

test('large-title: a short header is not faded at rest and condenses as it sticks', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div class="phone" style="width: 390px; height: 400px; overflow: auto"><c2-page-header sticky large-title><h1>Inbox</h1></c2-page-header><div style="height: 1600px"></div></div>`,
  )
  const host = page.locator('c2-page-header')
  const steps = await fadeSteps(page, 80)
  expect(steps[0]).toMatchObject({ title: 1, condensed: false })
  const offset = await host.evaluate((element) => (element as HTMLElement).offsetHeight - 48)
  const first = steps.find((step) => step.condensed)!
  // Condensed within a step of the point where the header sticks, not while its bar is still moving.
  expect(Math.abs(first.top - offset)).toBeLessThanOrEqual(4)
  if (await scrollDriven(page)) expect(steps.find((step) => step.top >= offset)!.title).toBeLessThan(0.05)
})

test('large-title: no scroll animation without it or with reduced motion', async ({ page, renderScenario }) => {
  const animations = () => page.locator('c2-page-header').evaluate((element) => element.shadowRoot!.getAnimations().length)
  await renderScenario(navBar('sticky'))
  expect(await animations()).toBe(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await renderScenario(navBar())
  expect(await animations()).toBe(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await renderScenario(navBar())
  // The heading and the bar (the hidden leading and badge boxes have none).
  expect(await animations()).toBe((await scrollDriven(page)) ? 2 : 0)
})

test('hides the back chevrons through their parts and leaves no space', async ({ page, renderScenario }) => {
  await renderScenario(navBar('sticky'))
  const host = page.locator('c2-page-header')
  const link = host.locator('[part="parent-link"]')
  const icon = host.locator('[part="parent-icon"]')
  await expect(icon).toBeVisible()
  const linkWidth = (await link.boundingBox())!.width
  await page.addStyleTag({ content: 'c2-page-header::part(parent-icon) { display: none }' })
  await expect(icon).toBeHidden()
  // The 18px chevron and its 2px gap are gone: the link is as wide as its label.
  expect((await link.boundingBox())!.width).toBeCloseTo(linkWidth - 20, 0)
  expect((await link.boundingBox())!.width).toBeCloseTo((await link.locator('span').boundingBox())!.width, 0)

  await scrollPhone(page, 400)
  await expect(host).toHaveState('condensed')
  const back = host.locator('[part="condensed-parent-link"]')
  const title = host.locator('.condensed-title')
  await expect(back).toBeVisible()
  await expect(host.locator('[part="condensed-parent-icon"]')).toBeVisible()
  const titleLeft = (await title.boundingBox())!.x
  await page.addStyleTag({ content: 'c2-page-header::part(condensed-parent-link) { display: none }' })
  await expect(back).toBeHidden()
  // The title takes the place of the 32px link and of the 8px gap after it.
  expect((await title.boundingBox())!.x).toBeCloseTo(titleLeft - 40, 0)
})

test('a folded link or submit button is clicked itself, once, so its listeners run and it is the submitter', async ({ page, renderScenario }) => {
  const actions = `
    <c2-link-button slot="actions" href="#export" class="link">Export</c2-link-button>
    <a slot="actions" href="#history" class="anchor">History</a>
    <c2-button slot="actions" type="submit" name="intent" value="draft" class="save">Save draft</c2-button>
    <button slot="actions" type="reset" class="reset">Reset</button>
    <c2-button slot="actions" primary>Publish</c2-button>`
  await renderScenario(`<form>${header('', 'narrow', actions)}</form>`)
  await page.locator('form').evaluate((form: HTMLFormElement) => {
    const log: string[] = []
    Object.assign(window, { log })
    for (const type of ['submit', 'reset'])
      form.addEventListener(type, (event) => {
        event.preventDefault()
        log.push(type === 'submit' ? `submit ${new FormData(form, null).get('intent') ?? ''}` : 'reset')
      })
    for (const action of form.querySelectorAll('.link, .anchor, .save, .reset')) action.addEventListener('click', () => log.push(action.className))
    // What a router or usage tracking on the page sees of a link: one click, on the link.
    document.addEventListener('click', (event) => {
      if (event.composedPath().some((target) => target instanceof HTMLAnchorElement))
        log.push(`link ${event.composedPath().includes(form.querySelector('.link')!) || event.composedPath().includes(form.querySelector('.anchor')!)}`)
    })
  })
  const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log.splice(0))
  await page.locator('c2-page-header').evaluate((element) => ((element as HTMLElement).style.width = '200px'))
  const choose = async (name: string) => {
    await page.getByRole('button', { name: 'More actions' }).click()
    await row(page, name).click()
  }
  await choose('Export')
  await expect(page).toHaveURL(/#export$/)
  expect(await log()).toEqual(['link', 'link true'])
  await choose('History')
  await expect(page).toHaveURL(/#history$/)
  expect(await log()).toEqual(['anchor', 'link true'])
  await choose('Save draft')
  // A c2-button submits before its click reaches the host, folded or not.
  expect(await log()).toEqual(['submit draft', 'save'])
  await choose('Reset')
  expect(await log()).toEqual(['reset', 'reset'])

  // A listener that cancels the click keeps the link from being followed.
  await page.locator('.link').evaluate((link) => link.addEventListener('click', (event) => event.preventDefault()))
  await choose('Export')
  expect(await log()).toEqual(['link', 'link true'])
  await expect(page).toHaveURL(/#history$/)
})

test('a folded action whose href comes or goes later is still clicked once', async ({ page, renderScenario }) => {
  const actions = `
    <c2-link-button slot="actions" href="#export" id="export">Export</c2-link-button>
    <c2-link-button slot="actions" id="print">Print</c2-link-button>
    <c2-button slot="actions" primary>Publish</c2-button>`
  await renderScenario(header('', 'narrow', actions))
  await page.locator('c2-page-header').evaluate((element) => ((element as HTMLElement).style.width = '200px'))
  const more = page.getByRole('button', { name: 'More actions' })
  await more.click()
  await expect(row(page, 'Export')).toBeVisible()
  await expect(row(page, 'Print')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.evaluate(() => {
    const clicks: string[] = []
    Object.assign(window, { clicks })
    for (const id of ['export', 'print'])
      document.getElementById(id)!.addEventListener('click', (event) => {
        event.preventDefault()
        clicks.push(id)
      })
    document.getElementById('export')!.removeAttribute('href')
    document.getElementById('print')!.setAttribute('href', '#print')
  })
  for (const name of ['Export', 'Print']) {
    await more.click()
    await row(page, name).click()
  }
  expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['export', 'print'])
})

test('a folded link still opens in a new tab with a modified click on its row', async ({ page, renderScenario, context }) => {
  const actions = `<c2-link-button slot="actions" href="#export">Export</c2-link-button><c2-button slot="actions" primary>Publish</c2-button>`
  await renderScenario(header('', 'narrow', actions))
  await page.locator('c2-page-header').evaluate((element) => ((element as HTMLElement).style.width = '160px'))
  await page.getByRole('button', { name: 'More actions' }).click()
  const opened = context.waitForEvent('page')
  await row(page, 'Export').click({ modifiers: ['ControlOrMeta'] })
  await expect(await opened).toHaveURL(/#export$/)
  await expect(page).not.toHaveURL(/#export$/)
})
