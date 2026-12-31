import type { Page } from '@playwright/test'
import { test, expect, watch, accessible } from '../../../../tests/component-fixture'

const header = () => `
  <div class="frame">
    <c2-condensing-page-header>
      <c2-breadcrumb slot="breadcrumb">
        <c2-link-button href="#payouts">Payouts</c2-link-button>
        <c2-link-button href="#batches">Batches</c2-link-button>
        <c2-link-button>B-0412</c2-link-button>
      </c2-breadcrumb>
      <h1>October supplier run</h1>
      <c2-badge slot="title-suffix" tone="warning" id="status">Awaiting approval</c2-badge>
      <p slot="description">12 payouts to EU suppliers, due before the SEPA cut-off.</p>
      <c2-link-button slot="actions" href="#export">Export</c2-link-button>
      <c2-button slot="actions" overflow-priority="2" class="reject">Reject</c2-button>
      <c2-button slot="actions" primary>Approve batch</c2-button>
      <nav slot="navigation" aria-label="Batch"><a href="#p" aria-current="page">Payouts</a> <a href="#a">Activity</a></nav>
    </c2-condensing-page-header>
    <div class="tall"></div>
  </div>`

const navBar = (attributes = 'large-title') => `
  <div class="phone" style="width: 390px; height: 480px; overflow: auto">
    <c2-condensing-page-header ${attributes}>
      <c2-breadcrumb slot="breadcrumb">
        <c2-link-button href="#settings">Settings</c2-link-button>
        <c2-link-button>Notifications</c2-link-button>
      </c2-breadcrumb>
      <h1>Notifications</h1>
      <c2-button slot="actions" primary>Done</c2-button>
    </c2-condensing-page-header>
    <div style="height: 1600px"></div>
  </div>`

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('the condensed bar keeps the title and the primary action until the end of the page', async ({ page, renderScenario }) => {
  await renderScenario(header())
  const host = page.locator('c2-condensing-page-header')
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

test('inside a shell that scrolls main, the bar sticks to the top of main', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-app-shell scrolling="main" style="--c2-app-shell--height: 600px">
      <header slot="header" style="height: 56px">App</header>
      ${header()}
    </c2-app-shell>`)
  const host = page.locator('c2-condensing-page-header')
  // Scroll main itself: a wheel over the header reaches main later in WebKit.
  await page.locator('c2-app-shell').evaluate((shell) => (shell.shadowRoot!.querySelector('main')!.scrollTop = 700))
  await expect(host).toHaveState('condensed')
  await expect.poll(async () => Math.round((await host.locator('[part="condensed"]').boundingBox())?.y ?? -1)).toBe(56)
  await expect(page.getByRole('button', { name: 'Approve batch' })).toBeInViewport()
})

test('the condensed bar follows a title that changes', async ({ page, renderScenario }) => {
  await renderScenario(header())
  const host = page.locator('c2-condensing-page-header')
  await page.mouse.wheel(0, 600)
  await expect(host).toHaveState('condensed')
  await page.locator('h1').evaluate((h1) => (h1.textContent = 'November supplier run'))
  await expect(host.locator('[part="condensed"]')).toContainText('November supplier run')
})

test('inside a shell that scrolls the page, the bar sits under the shell header', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-app-shell>
      <header slot="header" style="height: 56px; background: white">App</header>
      ${header()}
    </c2-app-shell>`)
  const host = page.locator('c2-condensing-page-header')
  await expect.poll(() => host.evaluate((element) => getComputedStyle(element).getPropertyValue('--c2-app-shell--sticky-offset').trim())).toBe('56px')
  await page.mouse.wheel(0, 700)
  await expect(host).toHaveState('condensed')
  await expect.poll(async () => Math.round((await host.locator('[part="condensed"]').boundingBox())?.y ?? -1)).toBe(56)
})

/** A value from the page header's shadow root, as the stylesheet resolves it. */
const shadowStyle = (page: Page, selector: string, property: string) =>
  page
    .locator('c2-condensing-page-header')
    .evaluate((element, [selector, property]) => getComputedStyle(element.shadowRoot!.querySelector(selector)!).getPropertyValue(property), [
      selector,
      property,
    ] as const)

const scrollPhone = (page: Page, top: number) => page.locator('.phone').evaluate((phone, value) => (phone.scrollTop = value), top)

/** Scroll-driven animations are a progressive enhancement: the engines without them keep the condensed toggle. */
const scrollDriven = (page: Page) => page.evaluate(() => CSS.supports('(animation-timeline: scroll()) and (animation-range: 0% 100%)'))

test('large-title: the title stays large on narrow widths', async ({ page, renderScenario }) => {
  await renderScenario(navBar('large-title'))
  await expect(page.locator('c2-condensing-page-header')).toHaveState('narrow')
  expect(await page.locator('h1').evaluate((h1) => getComputedStyle(h1).fontSize)).toBe('32px')
  // Without it, the narrow title shrinks.
  await renderScenario(navBar(''))
  await expect(page.locator('c2-condensing-page-header')).toHaveState('narrow')
  expect(await page.locator('h1').evaluate((h1) => getComputedStyle(h1).fontSize)).toBe('20px')
})

test('large-title in a scrolling pane: collapses into a bar with a centred title, the back link and the primary action', async ({ page, renderScenario }) => {
  await renderScenario(navBar())
  const host = page.locator('c2-condensing-page-header')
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
  const host = page.locator('c2-condensing-page-header')
  await scrollPhone(page, 400)
  await expect(host).toHaveState('condensed')
  const title = await host.evaluate((element) => element.shadowRoot!.querySelector('.condensed-title')!.getBoundingClientRect().width)
  expect(title).toBeGreaterThan(20)
})

test('large-title: a header holding only its title condenses on the page scroller too', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div class="frame narrow"><c2-condensing-page-header large-title><h1>Inbox</h1></c2-condensing-page-header><div class="tall"></div></div>`,
  )
  const host = page.locator('c2-condensing-page-header')
  // Not one turn of the wheel, which a busy page can miss.
  await page.evaluate(() => window.scrollTo(0, 300))
  await expect(host).toHaveState('condensed')
  await expect(host.locator('[part="condensed"]')).toBeInViewport()
  await expect(host.locator('[part="condensed"]')).toContainText('Inbox')
})

/** Scrolls the pane step by step and records how far the fade and the condensed state have gone at each step. */
const fadeSteps = (page: Page, until: number) =>
  page.locator('c2-condensing-page-header').evaluate(async (element, until) => {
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
        condensed: element.matches(':state(condensed)'),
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
    `<div class="phone" style="width: 390px; height: 400px; overflow: auto"><c2-condensing-page-header large-title><h1>Inbox</h1></c2-condensing-page-header><div style="height: 1600px"></div></div>`,
  )
  const host = page.locator('c2-condensing-page-header')
  const steps = await fadeSteps(page, 80)
  expect(steps[0]).toMatchObject({ title: 1, condensed: false })
  const offset = await host.evaluate((element) => (element as HTMLElement).offsetHeight - 48)
  const first = steps.find((step) => step.condensed)!
  // Condensed within a step of the point where the header sticks, not while its bar is still moving.
  expect(Math.abs(first.top - offset)).toBeLessThanOrEqual(4)
  if (await scrollDriven(page)) expect(steps.find((step) => step.top >= offset)!.title).toBeLessThan(0.05)
})

test('large-title: no scroll animation without it or with reduced motion', async ({ page, renderScenario }) => {
  const animations = () => page.locator('c2-condensing-page-header').evaluate((element) => element.shadowRoot!.getAnimations().length)
  await renderScenario(navBar(''))
  expect(await animations()).toBe(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await renderScenario(navBar())
  expect(await animations()).toBe(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await renderScenario(navBar())
  // The heading and the bar (the hidden leading and badge boxes have none).
  expect(await animations()).toBe((await scrollDriven(page)) ? 2 : 0)
})

test('hides the back link of the condensed bar through its part and leaves no space', async ({ page, renderScenario }) => {
  await renderScenario(navBar(''))
  const host = page.locator('c2-condensing-page-header')
  await scrollPhone(page, 400)
  await expect(host).toHaveState('condensed')
  const back = host.locator('[part="condensed-parent-link"]')
  const title = host.locator('.condensed-title')
  await expect(back).toBeVisible()
  await expect(host.locator('[part="condensed-parent-icon"]')).toBeVisible()
  const titleLeft = (await title.boundingBox())!.x
  await page.addStyleTag({ content: 'c2-condensing-page-header::part(condensed-parent-link) { display: none }' })
  await expect(back).toBeHidden()
  // The title takes the place of the link's icon, in line with the content: the link starts 8px before it, and is 32px wide
  // with a gap of 8px after it.
  expect((await title.boundingBox())!.x).toBeCloseTo(titleLeft - 32, 0)
})

test('leaving the page condensed and coming back at the top opens the header again', async ({ page, renderScenario }) => {
  await renderScenario(header())
  const host = page.locator('c2-condensing-page-header')
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect(host).toHaveState('condensed')
  await host.evaluate((element) => {
    const parent = element.parentElement!
    element.remove()
    window.scrollTo(0, 0)
    parent.prepend(element)
  })
  await expect(host).not.toHaveState('condensed')
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect(host).toHaveState('condensed')
  await expect(page.getByRole('button', { name: 'Approve batch' })).toBeInViewport()
})

test('large-title can come and go', async ({ page, renderScenario }) => {
  await renderScenario(navBar(''))
  const host = page.locator('c2-condensing-page-header')
  const size = () => page.locator('h1').evaluate((h1) => getComputedStyle(h1).fontSize)
  expect(await size()).toBe('20px')
  await host.evaluate((element) => element.toggleAttribute('large-title', true))
  expect(await size()).toBe('32px')
  await scrollPhone(page, 400)
  await expect(host).toHaveState('condensed')
  await host.evaluate((element) => element.toggleAttribute('large-title', false))
  await scrollPhone(page, 0)
  await expect(host).not.toHaveState('condensed')
})

test('the badges in the bar follow the badges of the title, without their ids', async ({ page, renderScenario }) => {
  await renderScenario(header())
  const host = page.locator('c2-condensing-page-header')
  const copy = host.locator('.condensed-suffix')
  await expect(copy).toHaveText('Awaiting approval')
  expect(await copy.locator('[id]').count()).toBe(0)
  await page.locator('#status').evaluate((badge) => (badge.textContent = 'Approved'))
  await expect(copy).toHaveText('Approved')
})

test('actions fold as in a page header, and nothing is written on the host', async ({ page, renderScenario }) => {
  await renderScenario(header())
  const host = page.locator('c2-condensing-page-header')
  expect(await host.evaluate((element) => element.getAttributeNames())).toEqual([])
  await host.evaluate((element) => ((element.parentElement as HTMLElement).style.width = '300px'))
  await expect(host).toHaveState('has-folded')
  await expect(page.getByRole('button', { name: 'More actions' })).toBeVisible()
})

test('the back link of the bar is translated', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${header()}</div>`)
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect(page.locator('c2-condensing-page-header')).toHaveState('condensed')
  await expect(page.getByRole('link', { name: 'Retour à Batches' })).toBeVisible()
})

test('accessible, open and condensed', async ({ page, renderScenario }) => {
  await renderScenario(header())
  await accessible(page)
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect(page.locator('c2-condensing-page-header')).toHaveState('condensed')
  await accessible(page)
})

for (const [variant, attributes] of [
  ['', ''],
  ['large-title: ', 'large-title'],
] as const)
  test(`${variant}a narrow bar drops the badges before it cuts the title`, async ({ page, renderScenario }) => {
    await renderScenario(`
      <div class="pane" style="width: 900px; height: 280px; overflow: auto">
        <c2-condensing-page-header ${attributes}>
          <h1>October supplier run</h1>
          <c2-badge slot="title-suffix" tone="warning">Awaiting approval</c2-badge>
          <c2-button slot="actions" primary>Approve batch</c2-button>
        </c2-condensing-page-header>
        <div style="height: 1600px"></div>
      </div>`)
    const pane = page.locator('.pane')
    await pane.evaluate((element) => element.scrollTo(0, 400))
    await expect(page.locator('c2-condensing-page-header')).toHaveJSProperty('condensed', true)
    /** Whether the badge shows in the bar, and how much of its natural width the title has. */
    const bar = () =>
      page.locator('.condensed-bar').evaluate((element) => {
        const title = element.querySelector('.condensed-title')!
        const badge = element.querySelector('.condensed-suffix c2-badge')!.getBoundingClientRect()
        const box = element.getBoundingClientRect()
        return { badge: badge.bottom <= box.bottom && badge.width > 0, title: title.clientWidth / title.scrollWidth }
      })
    await expect.poll(bar).toEqual({ badge: true, title: 1 })
    // How wide the texts are depends on the fonts of the machine, so the bar is narrowed until something gives way.
    let width = 600
    const narrowBy = async (pixels: number) => {
      width -= pixels
      await pane.evaluate(async (element, width) => {
        element.style.width = `${width}px`
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      }, width)
      return bar()
    }
    let shown = await bar()
    while (shown.badge && width > 200) shown = await narrowBy(10)
    expect(shown).toEqual({ badge: false, title: 1 })
    while (shown.title === 1 && width > 200) shown = await narrowBy(10)
    // The title loses what is missing, and no more.
    shown = await narrowBy(20)
    expect(shown.badge).toBe(false)
    expect(shown.title).toBeLessThan(1)
    expect(shown.title).toBeGreaterThan(0.7)
  })

test('the title in the bar lines up with the title above it when there is no back link, and the icon of the link does otherwise', async ({
  page,
  renderScenario,
}) => {
  const starts = async (parts: string) => {
    await renderScenario(`<div class="pane" style="width: 700px; height: 280px; overflow: auto">
      <c2-condensing-page-header>${parts}<h1>Payout rules</h1><p slot="description">Who approves what.</p></c2-condensing-page-header>
      <div style="height: 1600px"></div>
    </div>`)
    const host = page.locator('c2-condensing-page-header')
    const start = await page.locator('c2-condensing-page-header h1').evaluate((element) => element.getBoundingClientRect().left)
    await page.locator('.pane').evaluate((element) => element.scrollTo(0, 400))
    await expect(host).toHaveJSProperty('condensed', true)
    return { start, host }
  }
  const plain = await starts('')
  expect(await plain.host.locator('.condensed-title').evaluate((element) => element.getBoundingClientRect().left)).toBeCloseTo(plain.start, 0)
  const linked = await starts('<c2-breadcrumb slot="breadcrumb"><a href="#rules">Rules</a><span>Payouts</span></c2-breadcrumb>')
  const icon = await linked.host.locator('.condensed-bar .back').evaluate((element) => element.getBoundingClientRect().left)
  expect(linked.start - icon).toBeCloseTo(8, 0)
})

test('a header that holds only its title condenses as it sticks, and one no taller than its bar stays as it is', async ({ page, renderScenario }) => {
  const pane = (style = '') => `<div class="pane" style="height: 280px; overflow: auto">
    <c2-condensing-page-header style="${style}"><h1>Payout rules</h1></c2-condensing-page-header>
    <div style="height: 1600px"></div>
  </div>`
  await renderScenario(pane())
  const host = page.locator('c2-condensing-page-header')
  const scroll = (top: number) => page.locator('.pane').evaluate((element, top) => element.scrollTo(0, top), top)
  await scroll(4)
  await expect(host).toHaveJSProperty('condensed', false)
  await scroll(300)
  await expect(host).toHaveJSProperty('condensed', true)
  await scroll(0)
  await expect(host).toHaveJSProperty('condensed', false)

  await renderScenario(pane('--c2-page-header--padding-top: 0px; --c2-page-header--padding-bottom: 0px'))
  await expect(host).toHaveJSProperty('offsetHeight', await host.evaluate((element) => Math.min(48, (element as HTMLElement).offsetHeight)))
  await scroll(300)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(host).toHaveJSProperty('condensed', false)
})
