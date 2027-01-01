import { test, expect, watch, accessible, wheelOver } from '../../../../tests/component-fixture'
import type { Locator } from '@playwright/test'

const shell = (attributes = '', frame = '', extra = '') => `
  <div class="frame ${frame}">
    <c2-app-shell aside-label="Payout details" ${attributes}>
      <p slot="banner">Test mode</p>
      <c2-header slot="header">
        <c2-app-shell-toggle slot="brand"></c2-app-shell-toggle>
        <a slot="brand" href="#home">Ledgerline</a>
      </c2-header>
      <div slot="navigation-header">Acme EU</div>
      <ul slot="navigation">
        <li><a href="#payouts">P<span class="label">ayouts</span></a></li>
        <li><a href="#batches">B<span class="label">atches</span></a></li>
      </ul>
      <button slot="navigation-footer">Settings</button>
      <h1>Payouts</h1>
      <button app-shell-toggle="aside">Show details</button>
      <section slot="aside"><c2-app-shell-toggle for="aside"></c2-app-shell-toggle><p>PO-2291</p></section>
      <p slot="footer">Synced</p>
      ${extra}
    </c2-app-shell>
  </div>`

const columnWidth = (host: Locator, name: 'navigation' | 'aside') =>
  host.evaluate((element, region) => {
    const columns = getComputedStyle(element.shadowRoot!.querySelector('.c2-app-shell')!).gridTemplateColumns.split(' ')
    return Math.round(parseFloat(columns[region === 'navigation' ? 0 : 2]))
  }, name)

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
})

test('slots land in their landmarks and the skip link moves focus to main', async ({ page, renderScenario, tab }) => {
  await renderScenario(shell())
  const host = page.locator('c2-app-shell')
  await expect(host).toHaveState('desktop')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Payout details' })).toBeHidden()
  // The scenario page wraps everything in a <main>, which would hide a banner; the shell keeps its header outside its own.
  await page.evaluate(() => document.body.append(document.querySelector('.frame')!))
  await expect(page.getByRole('banner')).toBeVisible()
  await tab()
  const skip = page.getByRole('link', { name: 'Skip to main content' })
  await expect(skip).toBeFocused()
  await skip.press('Enter')
  await expect(host.locator('[part="main"]')).toBeFocused()
})

test('reads its own width, not the window: side, rail and drawer', async ({ page, renderScenario }) => {
  await renderScenario(shell())
  const host = page.locator('c2-app-shell')
  await watch(host, 'mode-change')
  await expect(host).toHaveState('side')
  await expect(host).toHaveState('navigation-opened')
  await expect.poll(() => columnWidth(host, 'navigation')).toBe(240)

  await page.locator('.frame').evaluate((frame) => frame.classList.add('tablet'))
  await expect(host).toHaveState('rail')
  await expect(host).not.toHaveState('navigation-opened')
  await expect.poll(() => columnWidth(host, 'navigation')).toBe(64)

  await page.locator('.frame').evaluate((frame) => frame.classList.replace('tablet', 'phone'))
  await expect(host).toHaveState('over')
  await expect.poll(() => columnWidth(host, 'navigation')).toBe(0)
  await expect(host).toHaveAttribute('data-events', '[{"breakpoint":"tablet","mode":"rail"},{"breakpoint":"phone","mode":"over"}]')
})

test('the toggle in the slotted header collapses and restores the side navigation', async ({ page, renderScenario }) => {
  await renderScenario(shell())
  const host = page.locator('c2-app-shell')
  await watch(host, 'navigation-opened-change')
  const toggle = page.getByRole('button', { name: 'Close navigation' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expect(host).not.toHaveState('navigation-opened')
  await expect.poll(() => columnWidth(host, 'navigation')).toBe(0)
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
  const open = page.getByRole('button', { name: 'Open navigation' })
  await expect(open).toHaveAttribute('aria-expanded', 'false')
  await open.click()
  await expect.poll(() => columnWidth(host, 'navigation')).toBe(240)
  await expect(host).toHaveAttribute('data-events', '[{"opened":false,"mode":"side"},{"opened":true,"mode":"side"}]')
})

test('a rail expands from its icons and labels follow the state', async ({ page, renderScenario }) => {
  await renderScenario(shell('', 'tablet'))
  const host = page.locator('c2-app-shell')
  await expect(host).toHaveState('rail')
  await expect(page.locator('.label').first()).toBeHidden()
  await expect(page.getByRole('link', { name: 'P', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect.poll(() => columnWidth(host, 'navigation')).toBe(240)
  await expect(page.locator('.label').first()).toBeVisible()
})

test('the drawer is modal: focus moves in, the rest is inert, Escape closes it and returns focus', async ({ page, renderScenario, tab }) => {
  await renderScenario(shell('', 'phone'))
  const host = page.locator('c2-app-shell')
  await expect(host).toHaveState('over')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
  await tab()
  await tab()
  const toggle = page.getByRole('button', { name: 'Open navigation' })
  await expect(toggle).toBeFocused()
  await toggle.press('Enter')
  await expect(host).toHaveState('navigation-opened')
  await expect(page.getByRole('link', { name: 'Payouts' })).toBeFocused()
  await expect(host.locator('[part="main"]')).toHaveAttribute('inert', '')
  await expect(host.locator('div[part="header"]')).toHaveAttribute('inert', '')
  await expect(page.getByRole('dialog', { name: 'Main' })).toBeVisible()
  // Fixed to the viewport even though the host is a size container.
  await expect.poll(() => page.getByRole('dialog', { name: 'Main' }).boundingBox()).toMatchObject({ x: 0, y: 0, height: 800 })
  await page.keyboard.press('Escape')
  await expect(host).not.toHaveState('navigation-opened')
  await expect(toggle).toBeFocused()
  await expect(host.locator('[part="main"]')).not.toHaveAttribute('inert', '')
})

test('closing the drawer leaves a scrolled page where it was', async ({ page, renderScenario }) => {
  await renderScenario(shell('', 'phone'))
  await page.addStyleTag({ content: 'html { scroll-padding-top: 120px } h1 { height: 4000px }' })
  const host = page.locator('c2-app-shell')
  const toggle = page.getByRole('button', { name: 'Open navigation' })
  await page.evaluate(() => window.scrollTo(0, 1500))
  await toggle.evaluate((button) => button.focus({ preventScroll: true }))
  await page.keyboard.press('Enter')
  await expect(host).toHaveState('navigation-opened')
  await page.keyboard.press('Escape')
  await expect(host).not.toHaveState('navigation-opened')
  await expect(toggle).toBeFocused()
  // A focus scrolls in the next frame at the latest.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  expect(await page.evaluate(() => window.scrollY)).toBe(1500)
})

test('closing the drawer brings back a button that the layout moved out of the main region', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 480, height: 800 })
  await renderScenario(shell('scrolling="main"', 'phone'))
  const host = page.locator('c2-app-shell')
  const button = page.locator('button[app-shell-toggle]')
  await page.addStyleTag({ content: 'h1 { height: 1200px } section { min-height: 200px }' })
  await host.evaluate((shell) => shell.insertAdjacentHTML('beforeend', '<p style="height: 3000px">More</p>'))
  await button.press('Enter')
  await expect(host).toHaveState('aside-opened')
  // As text that takes less room does: the button goes above the region, which keeps its place.
  await page.addStyleTag({ content: 'c2-app-shell::part(main) { overflow-anchor: none } h1 { height: 100px }' })
  await page.keyboard.press('Escape')
  await expect(host).not.toHaveState('aside-opened')
  await expect(button).toBeFocused()
  await expect(button).toBeInViewport()
})

test('the backdrop closes the drawer, and close-on-navigate closes it after a link', async ({ page, renderScenario }) => {
  await renderScenario(shell('close-on-navigate', 'phone'))
  const host = page.locator('c2-app-shell')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(host).toHaveState('navigation-opened')
  await page.mouse.click(460, 400)
  await expect(host).not.toHaveState('navigation-opened')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('link', { name: 'Batches' }).click()
  await expect(host).not.toHaveState('navigation-opened')
  await expect(host.locator('[part="main"]')).toBeFocused()
})

test('an app-shell-toggle attribute opens the aside: a column on desktop, a sheet below', async ({ page, renderScenario }) => {
  await renderScenario(shell())
  const host = page.locator('c2-app-shell')
  await watch(host, 'aside-opened-change')
  await page.getByRole('button', { name: 'Show details' }).first().click()
  await expect(host).toHaveState('aside-opened')
  await expect.poll(() => columnWidth(host, 'aside')).toBe(320)
  await expect(page.getByRole('complementary', { name: 'Payout details' })).toBeVisible()
  await page.getByRole('button', { name: 'Close details' }).click()
  await expect.poll(() => columnWidth(host, 'aside')).toBe(0)
  await expect(host).toHaveAttribute('data-events', '[{"opened":true},{"opened":false}]')

  await page.locator('.frame').evaluate((frame) => frame.classList.add('tablet'))
  await expect(host).toHaveState('tablet')
  await page.getByRole('button', { name: 'Show details' }).first().click()
  await expect(page.getByRole('dialog', { name: 'Payout details' })).toBeVisible()
  await expect.poll(() => columnWidth(host, 'aside')).toBe(0)
  await page.keyboard.press('Escape')
  await expect(host).not.toHaveState('aside-opened')
})

test('setting a property fires no event; nothing is written on the host', async ({ page, renderScenario }) => {
  await renderScenario(shell())
  const host = page.locator('c2-app-shell')
  await expect(host).toHaveState('navigation-opened')
  await watch(host, 'navigation-opened-change')
  const before = await host.evaluate((element) =>
    element
      .getAttributeNames()
      .filter((name) => name !== 'data-events')
      .sort(),
  )
  await host.evaluate(async (element) => {
    ;(element as HTMLElement & { navigationOpened: boolean }).navigationOpened = false
    await (element as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete
  })
  await expect(host).not.toHaveState('navigation-opened')
  await expect(host).toHaveAttribute('data-events', '[]')
  expect(
    await host.evaluate((element) =>
      element
        .getAttributeNames()
        .filter((name) => name !== 'data-events')
        .sort(),
    ),
  ).toEqual(before)
})

test('navigationOpened set from code before the first measurement wins over the side default', async ({ page, renderScenario }) => {
  await renderScenario('<div class="frame"></div>')
  await page.locator('.frame').evaluate((frame) => {
    const element = document.createElement('c2-app-shell') as HTMLElement & { navigationOpened: boolean }
    element.navigationOpened = false
    frame.append(element)
  })
  const host = page.locator('c2-app-shell')
  await expect(host).toHaveState('side')
  await expect(host).not.toHaveState('navigation-opened')
})

test('a toggle belongs to the nearest shell', async ({ page, renderScenario }) => {
  const inner =
    '<c2-app-shell slot="aside" id="inner"><button app-shell-toggle slot="header">Inner toggle</button><nav slot="navigation" aria-label="Inner">x</nav></c2-app-shell>'
  await renderScenario(shell('aside-opened', '', inner))
  const outer = page.locator('c2-app-shell').first()
  await expect(outer).toHaveState('navigation-opened')
  await page.getByRole('button', { name: 'Inner toggle' }).click()
  await expect(outer).toHaveState('navigation-opened')
})

test('sticky offset: the header height with the page scrolling, 0 when main scrolls', async ({ page, renderScenario }) => {
  await renderScenario(shell())
  const host = page.locator('c2-app-shell')
  const offset = () => host.evaluate((element) => getComputedStyle(element).getPropertyValue('--c2-app-shell--sticky-offset').trim())
  const header = await host.locator('div[part="header"]').evaluate((element) => Math.round(element.getBoundingClientRect().height))
  await expect.poll(offset).toBe(`${header}px`)
  await host.evaluate((element) => element.setAttribute('scrolling', 'main'))
  await expect.poll(offset).toBe('0px')
})

test('the navigation and the aside start right under the header and stay in view while the page scrolls', async ({ page, renderScenario }) => {
  await renderScenario(shell('aside-opened', '', '<div style="height: 3000px"></div>'))
  await page.evaluate(() => document.body.append(document.querySelector('.frame')!))
  const tops = () =>
    page.locator('c2-app-shell').evaluate((host) => {
      const top = (selector: string) => Math.round(host.shadowRoot!.querySelector(selector)!.getBoundingClientRect().top)
      return { navigation: top('.navigation-inner') - top('.navigation'), aside: top('.aside-inner') - top('.aside'), inView: top('.navigation-inner') }
    })
  await expect.poll(tops).toMatchObject({ navigation: 0, aside: 0 })
  await page.evaluate(() => window.scrollTo(0, 1500))
  const header = await page.locator('c2-header').evaluate((element) => Math.round(element.getBoundingClientRect().bottom))
  await expect.poll(async () => (await tops()).inView).toBe(header)
})

test('storage-key keeps the side choice across reloads', async ({ page, renderScenario }) => {
  await renderScenario(shell('storage-key="shell-test"'))
  await page.getByRole('button', { name: 'Close navigation' }).click()
  expect(await page.evaluate(() => localStorage.getItem('shell-test'))).toBe('{"side":false,"rail":false}')
  await renderScenario(shell('storage-key="shell-test"'))
  await expect(page.locator('c2-app-shell')).not.toHaveState('navigation-opened')
  await page.evaluate(() => localStorage.removeItem('shell-test'))
})

test('localised names follow lang', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${shell()}</div>`)
  await expect(page.getByRole('navigation', { name: 'Principale' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Fermer la navigation' })).toBeVisible()
})

test('accessible on desktop and with the drawer open', async ({ page, renderScenario }) => {
  await renderScenario(shell())
  await accessible(page)
  await renderScenario(shell('', 'phone'))
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(page.locator('c2-app-shell')).toHaveState('navigation-opened')
  await accessible(page)
})

test('a toggle that upgrades before the shell is defined still finds it', async ({ page }) => {
  await page.goto('/packages/components/app-shell/test/late.html')
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.toggleReady)).toBe('true')
  await expect(page.locator('c2-app-shell-toggle')).toBeHidden()
  await page.evaluate(() => (window as unknown as { loadShell: () => Promise<unknown> }).loadShell())
  const toggle = page.getByRole('button', { name: 'Close navigation' })
  await expect(toggle).toBeVisible()
  await toggle.click()
  await expect(page.locator('c2-app-shell')).not.toHaveState('navigation-opened')
})

test('a c2-bottom-nav in the footer stays at the bottom of the viewport while the page scrolls; another footer scrolls away', async ({
  page,
  renderScenario,
}) => {
  await page.setViewportSize({ width: 375, height: 640 })
  const long = '<p style="height: 2000px">Long page</p>'
  await renderScenario(`<c2-app-shell>${long}<c2-bottom-nav slot="footer" aria-label="Sections"></c2-bottom-nav></c2-app-shell>`)
  const bar = page.locator('c2-bottom-nav')
  await page.mouse.wheel(0, 600)
  await expect.poll(() => bar.evaluate((element) => Math.round(element.getBoundingClientRect().bottom))).toBe(640)
  // A wrapper around the bar, such as a framework's island, keeps it there too.
  await renderScenario(`<c2-app-shell>${long}<div slot="footer"><c2-bottom-nav aria-label="Sections"></c2-bottom-nav></div></c2-app-shell>`)
  await page.mouse.wheel(0, 600)
  await expect.poll(() => bar.evaluate((element) => Math.round(element.getBoundingClientRect().bottom))).toBe(640)
  await renderScenario(`<c2-app-shell>${long}<div slot="footer" id="page-footer">© Example</div></c2-app-shell>`)
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect.poll(() => page.locator('#page-footer').evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThan(640)
})

test('a c2-bottom-nav rendered later into a footer wrapper that is already slotted still sticks to the bottom', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 375, height: 640 })
  await renderScenario(`<c2-app-shell><p style="height: 2000px">Long page</p><div slot="footer" id="island"></div></c2-app-shell>`)
  // A framework island or a conditional render adds the bar inside the wrapper: no slotchange fires.
  await page.evaluate(() => {
    const bar = document.createElement('c2-bottom-nav')
    bar.setAttribute('aria-label', 'Sections')
    document.getElementById('island')!.append(bar)
  })
  await page.mouse.wheel(0, 600)
  const bar = page.locator('c2-bottom-nav')
  await expect.poll(() => bar.evaluate((element) => Math.round(element.getBoundingClientRect().bottom))).toBe(640)
})

/** The bottom edge of an element in the viewport, in whole pixels. */
const bottom = (locator: Locator) => locator.evaluate((element) => Math.round(element.getBoundingClientRect().bottom))
const addTallContent = (host: Locator) => host.evaluate((element) => element.insertAdjacentHTML('beforeend', '<div style="height: 2000px"></div>'))

test('--c2-app-shell--min-height lets a short page fill the window, with navigation-footer at the bottom of the navigation', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(shell('style="--c2-app-shell--min-height: 100dvh"'))
  const host = page.locator('c2-app-shell')
  const settings = page.locator('[slot="navigation-footer"]')
  const footer = host.locator('[part="footer"]')
  await expect.poll(() => bottom(host)).toBe(800)
  expect(await bottom(footer)).toBe(800)
  const footerTop = Math.round((await footer.boundingBox())!.y)
  await expect.poll(() => bottom(host.locator('div.navigation'))).toBe(footerTop)
  // 8px is the padding of the navigation.
  await expect.poll(async () => Math.abs(footerTop - 8 - (await bottom(settings)))).toBeLessThanOrEqual(1)

  // On a long page it is in the window before and after the banner has scrolled away; the banner's room then stays free.
  await addTallContent(host)
  await expect.poll(() => bottom(settings)).toBeGreaterThan(780)
  await expect(settings).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => window.scrollTo(0, 900))
  await expect.poll(() => bottom(host.locator('[part="banner"]'))).toBeLessThan(0)
  expect(await bottom(settings)).toBeGreaterThan(700)
  await expect(settings).toBeInViewport({ ratio: 1 })
})

test('with --c2-app-shell--min-height, a sticky footer does not cover navigation-footer', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 1280, height: 640 })
  const markup = (attributes: string) => `
    <c2-app-shell style="--c2-app-shell--min-height: 100dvh" ${attributes}>
      <p slot="banner">Test mode</p>
      <button slot="navigation-footer">Settings</button>
      <div style="height: 2000px">Long page</div>
      <c2-bottom-nav slot="footer" aria-label="Sections"></c2-bottom-nav>
    </c2-app-shell>`
  await renderScenario(markup(''))
  const settings = page.locator('[slot="navigation-footer"]')
  const bar = page.locator('c2-bottom-nav')
  const gap = async () => Math.round((await bar.boundingBox())!.y) - (await bottom(settings))
  await expect.poll(gap).toBeGreaterThanOrEqual(0)
  expect(await gap()).toBeLessThan(20)
  // Beside the banner, the header and the footer, the navigation keeps the whole height of the window.
  await renderScenario(markup('layout="navigation-first"'))
  await expect.poll(async () => 640 - (await bottom(settings))).toBeLessThan(20)
  await expect(settings).toBeInViewport({ ratio: 1 })
})

test('without --c2-app-shell--min-height the shell and its navigation are as tall as their content', async ({ page, renderScenario }) => {
  await renderScenario(shell())
  const host = page.locator('c2-app-shell')
  const settings = page.locator('[slot="navigation-footer"]')
  await expect(host).toHaveState('side')
  expect((await host.boundingBox())!.height).toBeLessThan(500)
  const before = await bottom(settings)
  await addTallContent(host)
  expect(await bottom(settings)).toBe(before)
})

test('with an absolute position the drawer and the aside sheet have their width, and start at the top of the shell', async ({ page, renderScenario }) => {
  await renderScenario(shell('style="--c2-app-shell__over--position: absolute"', 'phone'))
  const host = page.locator('c2-app-shell')
  await expect(host).toHaveState('over')
  const frame = (await host.boundingBox())!
  // The closed sheet waits at the side without making the page wider.
  await expect.poll(() => host.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
  const settled = (part: string) =>
    host.locator(`[data-region="${part}"]`).evaluate(async (element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished))
      const { x, y, width } = element.getBoundingClientRect()
      return { x, y, width }
    })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(host).toHaveState('navigation-opened')
  const drawer = await settled('navigation')
  expect(drawer.width).toBeGreaterThan(200)
  expect(drawer.y).toBeCloseTo(frame.y, 0)
  expect(drawer.x).toBeCloseTo(frame.x, 0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Show details' }).click()
  await expect(page.getByRole('dialog', { name: 'Payout details' })).toBeVisible()
  const sheet = await settled('aside')
  expect(sheet.width).toBeGreaterThan(200)
  expect(sheet.y).toBeCloseTo(frame.y, 0)
  expect(sheet.x + sheet.width).toBeCloseTo(frame.x + frame.width, 0)
})

test('the wheel over it moves the page while it has nothing to scroll', async ({ page, renderScenario }) => {
  await renderScenario(shell('scrolling="main"'))
  const host = page.locator('c2-app-shell')
  for (const part of ['.main', '.navigation-inner']) expect(await wheelOver(page, host.locator(part)), part).toBeGreaterThan(0)
})

test('on a phone, content wider than the shell can still be scrolled to', async ({ page, renderScenario }) => {
  for (const position of ['fixed', 'absolute']) {
    await renderScenario(shell(`style="--c2-app-shell__over--position: ${position}"`, 'phone', '<pre id="wide" style="width: 900px">Wide</pre>'))
    const host = page.locator('c2-app-shell')
    await expect(host).toHaveState('over')
    expect(await host.evaluate((element) => getComputedStyle(element.shadowRoot!.querySelector('.c2-app-shell')!).overflowX), position).toBe('visible')
    expect(await host.evaluate((element) => element.scrollWidth), position).toBeGreaterThanOrEqual(900)
  }
})
