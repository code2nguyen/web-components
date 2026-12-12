import { test, expect, accessible } from '../../../../tests/component-fixture'
import type { CitationList } from '../src/citation-list'
import type { Citation } from '../src/citation'
import type { Page } from '@playwright/test'

const list = (page: Page, selector = 'c2-citation-list') => page.locator(selector)
const summary = (page: Page, selector?: string) => list(page, selector).locator('[part="summary"]')
const count = (page: Page, selector?: string) => list(page, selector).locator('[part="count"]')
const cards = (page: Page, selector?: string) => list(page, selector).locator('[part="source"]')
const highlighted = (page: Page) =>
  page.locator('c2-citation').evaluateAll((markers) => markers.filter((marker) => (marker as Citation).highlighted).map((marker) => marker.id))

const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"

const ANSWER = `<article>
  <p>Lit renders on the server<c2-citation id="m1" index="1" href="https://www.lit.dev/docs/ssr/" source-title="Server-side rendering – Lit" snippet="Lit's SSR renders components to static HTML." favicon="${ICON}"></c2-citation>
  and the browser attaches declarative shadow roots<c2-citation id="m2" index="2" href="https://developer.chrome.com/dsd" source-title="Declarative Shadow DOM" site="Chrome for Developers"></c2-citation>
  before hydration<c2-citation id="m3" index="1" href="https://www.lit.dev/docs/ssr/"></c2-citation>.</p>
  <c2-citation-list></c2-citation-list>
</article>`

test('collects the markers of its answer, one card per source in the order of their numbers', async ({ page, renderScenario }) => {
  await renderScenario(ANSWER)
  await expect(count(page)).toHaveText('Used 2 sources')
  await expect(list(page).locator('[part="icon"]')).toHaveCount(2)
  await expect(list(page).locator('[part="icon"]').nth(1)).toHaveText('C')
  await expect(cards(page).first()).toBeHidden()
  await summary(page).click()
  await expect(cards(page)).toHaveCount(2)
  const first = list(page).getByRole('link', { name: 'Source 1: Server-side rendering – Lit' })
  await expect(first).toBeVisible()
  await expect(first).toHaveAttribute('href', 'https://www.lit.dev/docs/ssr/')
  await expect(first).toHaveAttribute('target', '_blank')
  await expect(first).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(first).toHaveAccessibleDescription("Lit's SSR renders components to static HTML.")
  await expect(list(page).locator('[part="number"]')).toHaveText(['1', '2'])
  await expect(list(page).locator('[part="site"]')).toHaveText(['lit.dev', 'Chrome for Developers'])
  await expect(list(page)).toHaveJSProperty('open', true)
  await accessible(page)
})

test('the keyboard opens the list, and focusing a card highlights the markers that cite it', async ({ page, renderScenario }) => {
  // A link after the answer gives the last Tab a target in the page: tabbing out of the document is not the same in
  // every browser.
  await renderScenario(`${ANSWER}<p><a href="#after">After</a></p>`)
  await summary(page).focus()
  await expect(summary(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(cards(page).first()).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(list(page).getByRole('link', { name: /^Source 1:/ })).toBeFocused()
  await expect.poll(() => highlighted(page)).toEqual(['m1', 'm3'])
  await expect(page.locator('#m1').locator('[part="marker"]')).toHaveClass(/highlighted/)
  await page.keyboard.press('Tab')
  await expect.poll(() => highlighted(page)).toEqual(['m2'])
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  await expect.poll(() => highlighted(page)).toEqual([])
})

test('pointing at a card highlights its markers until the pointer leaves', async ({ page, renderScenario }) => {
  await renderScenario(ANSWER)
  await summary(page).click()
  await cards(page).nth(1).hover()
  await expect.poll(() => highlighted(page)).toEqual(['m2'])
  await page.mouse.move(5, 5)
  await expect.poll(() => highlighted(page)).toEqual([])
})

test('follows the answer as markers are added and changed, as while it streams', async ({ page, renderScenario }) => {
  await renderScenario(ANSWER)
  await expect(count(page)).toHaveText('Used 2 sources')
  await page.locator('article > p').evaluate((paragraph) => {
    const marker = document.createElement('c2-citation')
    marker.setAttribute('index', '3')
    marker.setAttribute('href', 'https://example.com/third')
    paragraph.append(marker)
  })
  await expect(count(page)).toHaveText('Used 3 sources')
  await page.locator('#m2').evaluate((marker) => marker.setAttribute('site', 'web.dev'))
  await summary(page).click()
  await expect(list(page).locator('[part="site"]')).toHaveText(['lit.dev', 'web.dev', 'example.com'])
  await page.locator('#m2').evaluate((marker) => marker.remove())
  await expect(count(page)).toHaveText('Used 2 sources')
})

test('with no sources it draws nothing', async ({ page, renderScenario }) => {
  await renderScenario(`<div><p>No citations here.</p><c2-citation-list></c2-citation-list></div>`)
  await expect(list(page).locator('details')).toHaveCount(0)
  await expect.poll(async () => (await list(page).boundingBox())?.height ?? 0).toBe(0)
})

test('for names the answer elsewhere on the page, and sources win over the markers', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-citation-list id="later" for="answer"></c2-citation-list>
    <c2-citation-list id="given" for="answer" sources='[{"index":7,"href":"https://example.org/a","title":"Given source","snippet":"From the server."}]'></c2-citation-list>
    <div id="answer"><p>Text<c2-citation id="m9" index="9" href="https://example.net/x" source-title="Ninth"></c2-citation></p></div>`)
  await expect(count(page, '#later')).toHaveText('Used 1 source')
  await expect(count(page, '#given')).toHaveText('Used 1 source')
  await summary(page, '#given').click()
  await expect(list(page, '#given').locator('[part="title"]')).toHaveText('Given source')
  await expect(list(page, '#given').locator('[part="number"]')).toHaveText('7')
  // An answer named by `for` that appears only later is found then.
  await list(page, '#later').evaluate((element: CitationList) => (element.for = 'missing'))
  await expect(list(page, '#later').locator('details')).toHaveCount(0)
  await page.locator('#answer').evaluate((answer) => {
    const late = document.createElement('div')
    for (const [index, href] of [
      ['1', 'https://example.com/late'],
      ['2', 'https://example.com/later'],
    ]) {
      const marker = late.appendChild(document.createElement('c2-citation'))
      marker.setAttribute('index', index)
      marker.setAttribute('href', href)
    }
    answer.after(late)
  })
  await expect(list(page, '#later').locator('details')).toHaveCount(0)
  // Inserted first, then given the id the list waits for.
  await page.locator('#answer + div').evaluate((late) => (late.id = 'missing'))
  await expect(count(page, '#later')).toHaveText('Used 2 sources')
})

test('a source whose address is not http(s) is not a link, and its icon is not loaded', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div><c2-citation index="1" href="javascript:alert(1)" source-title="Untrusted" site="model output" favicon="javascript:alert(2)"></c2-citation><c2-citation-list open></c2-citation-list></div>`,
  )
  await expect(cards(page)).toHaveCount(1)
  await expect(list(page).getByRole('link')).toHaveCount(0)
  await expect(list(page).locator('img')).toHaveCount(0)
  await expect(list(page).locator('[part="icon"]')).toHaveText('M')
  await expect(list(page).locator('[part="title"]')).toHaveText('Untrusted')
})

test('the slots replace the summary text and add a footer, and renderSource draws the cards', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="plain">${ANSWER}</div>`)
  await expect(list(page).locator('[part="footer"]')).toBeHidden()
  await list(page).evaluate((element: CitationList) => {
    element.innerHTML = '<span slot="summary">2 pages read</span><button slot="footer">Copy all</button>'
    element.renderSource = ({ source, number }) => `#${number} ${source.title ?? ''}`
    element.open = true
  })
  await expect(page.getByRole('button', { name: 'Copy all' })).toBeVisible()
  await expect(cards(page).first()).toHaveText('#1 Server-side rendering – Lit')
  // The card keeps its link and its name; only the content is the renderer's.
  await expect(list(page).getByRole('link', { name: 'Source 1: Server-side rendering – Lit' })).toHaveAttribute('href', 'https://www.lit.dev/docs/ssr/')
  const shown = await summary(page)
    .locator('slot')
    .evaluate((slot) =>
      (slot as HTMLSlotElement)
        .assignedNodes()
        .map((node) => node.textContent)
        .join(''),
    )
  expect(shown).toBe('2 pages read')
})

test('the open property and the toggle event follow each other', async ({ page, renderScenario }) => {
  await renderScenario(ANSWER)
  await list(page).evaluate((element: CitationList) => {
    ;(window as unknown as { toggles: string[] }).toggles = []
    element.addEventListener('toggle', (event) => (window as unknown as { toggles: string[] }).toggles.push(event.newState))
  })
  await list(page).evaluate((element: CitationList) => (element.open = true))
  await expect(cards(page).first()).toBeVisible()
  await summary(page).click()
  await expect(cards(page).first()).toBeHidden()
  await expect(list(page)).toHaveJSProperty('open', false)
  await expect.poll(() => page.evaluate(() => (window as unknown as { toggles: string[] }).toggles)).toEqual(['open', 'closed'])
})

test('the summary is counted in the page language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${ANSWER}</div>`)
  await expect(count(page)).toHaveText('2 sources utilisées')
  await summary(page).click()
  await expect(list(page).getByRole('link', { name: 'Source 2 : Declarative Shadow DOM' })).toBeVisible()
})

test('a wrapper that holds nothing but the list, such as an island element, is passed on the way to the answer', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div><p>One<c2-citation index="1" href="https://example.com/one"></c2-citation> two<c2-citation index="2" href="https://example.com/two"></c2-citation></p><astro-island><c2-citation-list></c2-citation-list></astro-island></div>`,
  )
  await expect(count(page)).toHaveText('Used 2 sources')
})

test('an answer with text but no markers yet is not a wrapper: the list does not reach the answers above it', async ({ page, renderScenario }) => {
  await renderScenario(
    `<section><div>Earlier<c2-citation index="1" href="https://example.com/old"></c2-citation></div><div id="new">Generating… <c2-citation-list></c2-citation-list></div></section>`,
  )
  await expect(list(page).locator('details')).toHaveCount(0)
  await page.locator('#new').evaluate((answer) => {
    const marker = document.createElement('c2-citation')
    marker.setAttribute('index', '1')
    marker.setAttribute('href', 'https://example.com/new')
    answer.prepend(marker)
  })
  await expect(count(page)).toHaveText('Used 1 source')
})

test('a repeat marker that comes first lends its source the details a later marker carries', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div><p>First<c2-citation index="2" href="https://example.com/a"></c2-citation> then<c2-citation index="2" href="https://example.com/a" source-title="Full title" snippet="The passage."></c2-citation></p><c2-citation-list open></c2-citation-list></div>`,
  )
  await expect(list(page).locator('[part="title"]')).toHaveText('Full title')
  await expect(list(page).locator('[part="snippet"]')).toHaveText('The passage.')
})

test('the stack shows one icon per site, the site’s favicon wherever it appears, up to max-icons', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div><p>A<c2-citation index="1" href="https://mdn.dev/a"></c2-citation> B<c2-citation index="2" href="https://mdn.dev/b" favicon="${ICON}"></c2-citation> C<c2-citation index="3" href="https://example.com/c"></c2-citation></p><c2-citation-list></c2-citation-list></div>`,
  )
  const icons = list(page).locator('[part="icon"]')
  await expect(icons).toHaveCount(2)
  await expect(icons.first().locator('img')).toHaveCount(1)
  await list(page).evaluate((element: CitationList) => (element.maxIcons = 0))
  await expect(icons).toHaveCount(0)
  await expect(count(page)).toHaveText('Used 3 sources')
})

test('a card without an address highlights its markers on focus inside it, and keeps them while focused', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div><p>Note<c2-citation id="n1" index="1" source-title="Internal memo"></c2-citation></p><c2-citation-list open></c2-citation-list></div>`,
  )
  await list(page).evaluate((element: CitationList) => {
    element.renderSource = ({ source }) => {
      const button = document.createElement('button')
      button.textContent = `Open ${source.title}`
      return button
    }
  })
  const open = list(page).getByRole('button', { name: 'Open Internal memo' })
  await open.focus()
  await expect.poll(() => highlighted(page)).toEqual(['n1'])
  await cards(page).hover()
  await page.mouse.move(5, 5)
  await expect.poll(() => highlighted(page)).toEqual(['n1'])
  await open.blur()
  await expect.poll(() => highlighted(page)).toEqual([])
})

test('the toggle chevron is a part an app can hide, and the toggle shrinks by its width and gap', async ({ page, renderScenario }) => {
  await renderScenario(ANSWER)
  const chevron = list(page).locator('[part="chevron"]')
  await expect(chevron).toBeVisible()
  const before = (await summary(page).boundingBox())!.width
  await page.addStyleTag({ content: 'c2-citation-list::part(chevron) { display: none }' })
  await expect(chevron).toBeHidden()
  // 14px of chevron and the 8px gap before it.
  expect(before - (await summary(page).boundingBox())!.width).toBeCloseTo(22, 0)
})
