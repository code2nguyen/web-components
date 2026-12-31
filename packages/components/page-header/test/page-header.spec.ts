import type { Page } from '@playwright/test'
import { test, expect, accessible } from '../../../../tests/component-fixture'

const header = (attributes = '', frame = '', actions?: string) => `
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

test('scrolls away with the page, without a condensed bar', async ({ page, renderScenario }) => {
  await renderScenario(`${header()}<div class="tall"></div>`)
  const host = page.locator('c2-page-header')
  await page.evaluate(() => window.scrollTo(0, 800))
  await expect(page.locator('h1')).not.toBeInViewport()
  await expect(page.getByRole('button', { name: 'Approve batch' })).not.toBeInViewport()
  await expect(host.locator('[part="condensed"]')).toHaveCount(0)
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

const lone = '<c2-button slot="actions" primary>Done</c2-button>'

test('narrow: a lone primary action lines up with the title', async ({ page, renderScenario }) => {
  await renderScenario(header('', 'narrow', lone))
  await expect(page.locator('c2-page-header')).toHaveState('narrow')
  const left = async (selector: string) => (await page.locator(selector).boundingBox())!.x
  expect(Math.abs((await left('c2-button')) - (await left('h1')))).toBeLessThan(1)
})

test('hides the back chevron through its part and leaves no space', async ({ page, renderScenario }) => {
  await renderScenario(header('', 'narrow', lone))
  const link = page.locator('[part="parent-link"]')
  const icon = page.locator('[part="parent-icon"]')
  await expect(icon).toBeVisible()
  const linkWidth = (await link.boundingBox())!.width
  await page.addStyleTag({ content: 'c2-page-header::part(parent-icon) { display: none }' })
  await expect(icon).toBeHidden()
  // The 18px chevron and its 2px gap are gone: the link is as wide as its label.
  expect((await link.boundingBox())!.width).toBeCloseTo(linkWidth - 20, 0)
  expect((await link.boundingBox())!.width).toBeCloseTo((await link.locator('span').boundingBox())!.width, 0)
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
