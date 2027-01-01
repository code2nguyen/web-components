import { test, expect, accessible } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
import type { Beacon } from '../src/beacon'

const markup = (attributes = '') => `
  <div style="display: flex; gap: 48px; margin-top: 160px; align-items: center">
    <button id="search">Search</button>
    <div id="filters" style="padding: 8px">Filters</div>
  </div>
  <c2-beacon ${attributes}>
    <c2-tour-step id="tip-search" target="#search" heading="Search">Find anything here.</c2-tour-step>
    <c2-tour-step target="#filters" heading="Filters">Narrow the results.</c2-tour-step>
    <c2-tour-step target="#missing" heading="Missing">Its target is not on the page.</c2-tour-step>
  </c2-beacon>`

const host = (page: Page) => page.locator('c2-beacon')
const panel = (page: Page) => page.locator('c2-beacon .panel')
const dots = (page: Page) => page.locator('c2-beacon .beacon:popover-open')
const dot = (page: Page, heading: string) => page.getByRole('button', { name: `Show tip: ${heading}`, exact: true })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function record(page: Page) {
  await host(page).evaluate((element) => {
    const log: string[] = []
    ;(window as unknown as { beaconLog: string[] }).beaconLog = log
    for (const name of ['dismiss', 'step-change', 'finish', 'skip', 'show', 'hide'])
      element.addEventListener(name, (event) => log.push(event instanceof CustomEvent ? `${name}:${JSON.stringify(event.detail)}` : name))
  })
}
const events = (page: Page) => page.evaluate(() => (window as unknown as { beaconLog: string[] }).beaconLog)

const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('demo-beacon') ?? 'null'))

test('shows a dot on the top end corner of each target, and opens nothing by itself', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await expect(dot(page, 'Search')).toBeVisible()
  await expect(dot(page, 'Filters')).toBeVisible()
  // A step whose target is missing has no dot.
  await expect(dot(page, 'Missing')).toHaveCount(0)
  await expect(panel(page)).toBeHidden()
  await expect(page.locator('body')).toBeFocused()

  const target = (await page.locator('#search').boundingBox())!
  await expect
    .poll(async () => {
      const box = (await dot(page, 'Search').boundingBox())!
      return [Math.round(box.x + box.width / 2 - (target.x + target.width)), Math.round(box.y + box.height / 2 - target.y)]
    })
    .toEqual([0, 0])
  await expect(dot(page, 'Search')).toHaveAttribute('aria-expanded', 'false')
})

test('a click on a dot opens its tip beside the target, undimmed, with focus on Got it', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await record(page)
  await dot(page, 'Search').click()
  const tip = dialog(page, 'Search')
  await expect(tip).toBeVisible()
  await expect(tip).toHaveAccessibleDescription('Find anything here.')
  await expect(button(page, 'Got it')).toBeFocused()
  await expect(dot(page, 'Search')).toHaveAttribute('aria-expanded', 'true')
  // No tour chrome: no progress, Back, Next or Skip.
  for (const name of ['Next', 'Back', 'Skip', 'Done']) await expect(button(page, name)).toHaveCount(0)
  await expect(panel(page)).toHaveAttribute('data-placement', 'bottom')
  const shadow = await page.locator('c2-beacon .spotlight').evaluate((element) => getComputedStyle(element).boxShadow)
  expect(shadow).toContain('rgba(0, 0, 0, 0)')

  // Another dot moves the panel to its tip.
  await dot(page, 'Filters').click()
  await expect(dialog(page, 'Filters')).toBeVisible()
  await expect(dot(page, 'Search')).toHaveAttribute('aria-expanded', 'false')
  expect(await events(page)).toEqual(['show'])
})

test('Got it dismisses the tip: its dot goes and focus moves to the target', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await record(page)
  await dot(page, 'Search').click()
  await button(page, 'Got it').click()
  await expect(panel(page)).toBeHidden()
  await expect(dot(page, 'Search')).toHaveCount(0)
  await expect(dot(page, 'Filters')).toBeVisible()
  await expect(page.locator('#search')).toBeFocused()
  expect(await events(page)).toEqual(['show', 'dismiss:{"index":0,"key":"tip-search"}', 'hide'])
  expect(await host(page).evaluate((element: Beacon) => element.dismissed)).toEqual(['tip-search'])
})

test('dismissing a tip whose target cannot take focus moves focus to the next dot', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await dot(page, 'Filters').click()
  await button(page, 'Got it').click()
  await expect(dot(page, 'Filters')).toHaveCount(0)
  await expect(dot(page, 'Search')).toBeFocused()
})

test('the close button, Escape and a click outside close the tip and keep its dot', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await record(page)
  await dot(page, 'Search').click()
  await button(page, 'Close tour').click()
  await expect(panel(page)).toBeHidden()
  await expect(dot(page, 'Search')).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(dialog(page, 'Search')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(dot(page, 'Search')).toBeFocused()

  await dot(page, 'Search').click()
  await expect(dialog(page, 'Search')).toBeVisible()
  await page.mouse.click(400, 20)
  await expect(panel(page)).toBeHidden()

  // A click on the open tip's own dot closes it too.
  await dot(page, 'Filters').click()
  await expect(dialog(page, 'Filters')).toBeVisible()
  await dot(page, 'Filters').click()
  await expect(panel(page)).toBeHidden()

  await expect(dots(page)).toHaveCount(2)
  expect(await events(page)).toEqual(['show', 'hide', 'show', 'hide', 'show', 'hide', 'show', 'hide'])
})

test('the dots are reached with Tab and opened with the keyboard', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await page.locator('#search').focus()
  await page.keyboard.press('Tab')
  await expect(dot(page, 'Search')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dot(page, 'Filters')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(dialog(page, 'Filters')).toBeVisible()
  // The arrow keys do not move between tips.
  await page.keyboard.press('ArrowLeft')
  await expect(dialog(page, 'Filters')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(dot(page, 'Filters')).toHaveCount(0)
})

test('storage-key remembers the dismissed tips across loads, and reset() brings them back', async ({ page, renderScenario }) => {
  await page.goto('/packages/components/tour/test/scenarios.html')
  await page.evaluate(() => localStorage.removeItem('demo-beacon'))
  await renderScenario(markup('storage-key="demo-beacon"'))
  await dot(page, 'Search').click()
  await button(page, 'Got it').click()
  await dot(page, 'Filters').click()
  await button(page, 'Close tour').click()
  expect(await stored(page)).toEqual({ dismissed: ['tip-search'] })

  // A tip is remembered by its id, so a new tip before it does not bring it back.
  await renderScenario(
    markup('storage-key="demo-beacon"').replace(
      '<c2-tour-step id="tip-search"',
      '<c2-tour-step target="#filters" heading="New">New.</c2-tour-step><c2-tour-step id="tip-search"',
    ),
  )
  await expect(dot(page, 'New')).toBeVisible()
  await expect(dot(page, 'Search')).toHaveCount(0)

  await host(page).evaluate((element: Beacon) => element.reset())
  await expect(dot(page, 'Search')).toBeVisible()
  expect(await stored(page)).toBeNull()
})

test('storage that throws leaves the beacon working', async ({ page, renderScenario }) => {
  await page.goto('/packages/components/tour/test/scenarios.html')
  await page.evaluate(() => {
    Storage.prototype.getItem = () => {
      throw new Error('blocked')
    }
    Storage.prototype.setItem = () => {
      throw new Error('blocked')
    }
  })
  await renderScenario(markup('storage-key="demo-beacon"'))
  await dot(page, 'Search').click()
  await button(page, 'Got it').click()
  await expect(dot(page, 'Search')).toHaveCount(0)
})

test('a dot hides while its target is not rendered and follows it when it moves', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await expect(dot(page, 'Search')).toBeVisible()
  await page.locator('#search').evaluate((element) => (element.style.display = 'none'))
  await expect(dot(page, 'Search')).toBeHidden()
  await page.locator('#search').evaluate((element) => {
    element.style.display = ''
    element.style.marginLeft = '200px'
  })
  await expect(dot(page, 'Search')).toBeVisible()
  const target = (await page.locator('#search').boundingBox())!
  await expect
    .poll(async () => {
      const box = (await dot(page, 'Search').boundingBox())!
      return Math.round(box.x + box.width / 2 - (target.x + target.width))
    })
    .toBe(0)
})

test('several beacons coexist, each with its own dots and memory', async ({ page, renderScenario }) => {
  await renderScenario(`${markup()}
    <button id="export" style="margin: 40px">Export</button>
    <c2-beacon id="second"><c2-tour-step target="#export" heading="Export">Download a CSV.</c2-tour-step></c2-beacon>`)
  await expect(dots(page)).toHaveCount(3)
  await dot(page, 'Export').click()
  await expect(dialog(page, 'Export')).toBeVisible()
  await button(page, 'Got it').click()
  await expect(dot(page, 'Export')).toHaveCount(0)
  await expect(dot(page, 'Search')).toBeVisible()
  await expect(dot(page, 'Filters')).toBeVisible()
})

test('the tip and the dots follow the language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${markup()}</div>`)
  const search = page.getByRole('button', { name: 'Voir l’astuce : Search', exact: true })
  await expect(search).toBeVisible()
  await search.click()
  await expect(button(page, 'Compris')).toBeVisible()
  await expect(button(page, 'Fermer la visite')).toBeVisible()
})

test('a step without a heading gets a generic name for its dot', async ({ page, renderScenario }) => {
  await renderScenario(`<button id="lone">Lone</button><c2-beacon><c2-tour-step target="#lone">No heading.</c2-tour-step></c2-beacon>`)
  await expect(button(page, 'Show tip')).toBeVisible()
})

test('is accessible with the dots shown and with a tip open', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await expect(dot(page, 'Search')).toBeVisible()
  await accessible(page)
  await dot(page, 'Search').click()
  await expect(dialog(page, 'Search')).toBeVisible()
  await accessible(page)
})

test('a beacon that is moved in the page shows its dots again', async ({ page, renderScenario }) => {
  await renderScenario(`${markup()}<section id="elsewhere"></section>`)
  await expect(dots(page)).toHaveCount(2)
  await page.evaluate(() => document.querySelector('#elsewhere')!.append(document.querySelector('c2-beacon')!))
  await expect(dot(page, 'Search')).toBeVisible()
  await expect(dot(page, 'Filters')).toBeVisible()
})

test('a target added later gets its dot, and a replaced target moves it', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await expect(dot(page, 'Missing')).toHaveCount(0)
  await page.evaluate(() => {
    const late = Object.assign(document.createElement('button'), { id: 'missing', textContent: 'Late' })
    document.querySelector('main')!.append(late)
  })
  await expect(dot(page, 'Missing')).toBeVisible()

  // A framework re-render swaps the element for a new one in another place.
  await page.evaluate(() => {
    const replacement = Object.assign(document.createElement('button'), { id: 'search', textContent: 'Search' })
    replacement.style.marginLeft = '300px'
    document.querySelector('#search')!.remove()
    document.querySelector('main')!.append(replacement)
  })
  const target = page.locator('#search')
  await expect
    .poll(async () => {
      const box = (await dot(page, 'Search').boundingBox())!
      const goal = (await target.boundingBox())!
      return Math.round(box.x + box.width / 2 - (goal.x + goal.width))
    })
    .toBe(0)
})

test('focus goes back to the dot of the tip shown last', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await dot(page, 'Search').click()
  await dot(page, 'Filters').click()
  await expect(dialog(page, 'Filters')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dot(page, 'Filters')).toBeFocused()
})

test('a step whose heading changes renames its dot', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await page.locator('c2-tour-step#tip-search').evaluate((step) => step.setAttribute('heading', 'Find'))
  await expect(dot(page, 'Find')).toBeVisible()
})

/** How far the dot's centre is from its target's top end corner, right after the page scrolls by `by` and before any scroll event. */
const driftAfterScroll = (page: Page, by: number) =>
  page.evaluate((by) => {
    scrollBy({ top: by, behavior: 'instant' })
    const box = document.querySelector('c2-beacon')!.shadowRoot!.querySelector('.beacon')!.getBoundingClientRect()
    const target = document.querySelector('#search')!.getBoundingClientRect()
    return [Math.round(box.x + box.width / 2 - target.right), Math.round(box.y + box.height / 2 - target.top)]
  }, by)

test('a dot scrolls with its target, not after it', async ({ page, renderScenario }) => {
  await renderScenario(`${markup()}<div style="height: 3000px"></div>`)
  await expect(dot(page, 'Search')).toBeVisible()
  await expect.poll(() => driftAfterScroll(page, 0)).toEqual([0, 0])
  expect(await driftAfterScroll(page, 60)).toEqual([0, 0])
})

test('the dot of a target in a sticky bar stays with the bar', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="position: sticky; top: 0; padding: 20px">${markup().replace('margin-top: 160px', 'margin-top: 20px')}</div>
    <div style="height: 3000px"></div>`)
  await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }))
  await expect(dot(page, 'Search')).toBeVisible()
  await expect.poll(() => driftAfterScroll(page, 0)).toEqual([0, 0])
  expect(await driftAfterScroll(page, 60)).toEqual([0, 0])
})

test('a dot hides while its target is under a sticky header, and comes back', async ({ page, renderScenario }) => {
  await renderScenario(`<header style="position: sticky; top: 0; z-index: 1; height: 80px; background: #eee">Header</header>
    ${markup()}<div style="height: 3000px"></div>`)
  await expect(dot(page, 'Search')).toBeVisible()
  await page.evaluate(() => scrollBy({ top: document.querySelector('#search')!.getBoundingClientRect().top - 30, behavior: 'instant' }))
  await expect(dot(page, 'Search')).toBeHidden()
  // Its corner has left the viewport, and the rest of it is still under the header.
  await page.evaluate(() => scrollBy({ top: document.querySelector('#search')!.getBoundingClientRect().top + 4, behavior: 'instant' }))
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(dot(page, 'Search')).toBeHidden()
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await expect(dot(page, 'Search')).toBeVisible()
})

test('content that is not pinned over the target does not hide its dot', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="position: relative">${markup()}<a href="#x" aria-label="Open" style="position: absolute; inset: 0"></a></div>`)
  await expect(dot(page, 'Search')).toBeVisible()
  // Placed again on a scroll or a resize, and still there.
  await page.setViewportSize({ width: 900, height: 500 })
  await expect.poll(() => driftAfterScroll(page, 0)).toEqual([0, 0])
  await expect(dot(page, 'Search')).toBeVisible()
})

test('dots at the edge of the page or down a scrolled panel do not make the page scroll', async ({ page, renderScenario }) => {
  await renderScenario(`<button id="wide" style="display: block; position: absolute; left: 0; top: 40px; width: 100vw">Wide</button>
    <div style="margin-top: 120px; height: 100px; overflow: auto"><div style="height: 4000px; width: 3000px"></div><button id="deep">Deep</button></div>
    <c2-beacon><c2-tour-step target="#wide" heading="Wide">Wide.</c2-tour-step><c2-tour-step target="#deep" heading="Deep">Deep.</c2-tour-step></c2-beacon>`)
  await expect(dot(page, 'Wide')).toBeVisible()
  await expect(dot(page, 'Deep')).toBeHidden()
  const overflow = () => page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])
  expect(await overflow()).toEqual([0, 0])
})

test('a dot comes back when the bar over its target goes or slides away without a scroll', async ({ page, renderScenario }) => {
  await renderScenario(`${markup()}<div id="bar" style="position: fixed; inset: 0 0 auto; height: 400px; background: #eee">Cookies</div>`)
  await expect(dot(page, 'Search')).toBeHidden()
  await page.locator('#bar').evaluate((bar) => {
    bar.style.transition = 'translate 50ms'
    bar.getBoundingClientRect()
    bar.style.translate = '0 -400px'
  })
  await expect(dot(page, 'Search')).toBeVisible()

  await renderScenario(`${markup()}<div id="bar" style="position: fixed; inset: 0 0 auto; height: 400px; background: #eee">Cookies</div>`)
  await expect(dot(page, 'Search')).toBeHidden()
  await page.locator('#bar').evaluate((bar) => (bar.style.visibility = 'hidden'))
  await expect(dot(page, 'Search')).toBeVisible()
})

test('a dot hides under a sticky header drawn inside a shadow root', async ({ page, renderScenario }) => {
  await renderScenario(`<section id="shell">${markup()}<div style="height: 3000px"></div></section>`)
  await page.locator('#shell').evaluate((shell) => {
    shell.attachShadow({ mode: 'open' }).innerHTML =
      '<div style="position: sticky; top: 0; z-index: 1; height: 80px; background: #eee">Header</div><slot></slot>'
  })
  await expect(dot(page, 'Search')).toBeVisible()
  await page.evaluate(() => scrollBy({ top: document.querySelector('#search')!.getBoundingClientRect().top - 30, behavior: 'instant' }))
  await expect(dot(page, 'Search')).toBeHidden()
})

test('a page with a margin on its root element keeps the dots on their targets', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  await page.evaluate(() => (document.documentElement.style.margin = '32px 0 0 40px'))
  await expect.poll(() => driftAfterScroll(page, 0)).toEqual([0, 0])
})

test('in a right-to-left page a dot sits on the top left corner and scrolls with its target', async ({ page, renderScenario }) => {
  await renderScenario(`<div dir="rtl">${markup()}<div style="height: 3000px"></div></div>`)
  const drift = (by: number) =>
    page.evaluate((by) => {
      scrollBy({ top: by, behavior: 'instant' })
      const box = document.querySelector('c2-beacon')!.shadowRoot!.querySelector('.beacon')!.getBoundingClientRect()
      const target = document.querySelector('#search')!.getBoundingClientRect()
      return [Math.round(box.x + box.width / 2 - target.left), Math.round(box.y + box.height / 2 - target.top)]
    }, by)
  await expect.poll(() => drift(0)).toEqual([0, 0])
  expect(await drift(60)).toEqual([0, 0])
})

test('closing a tip whose target went under a sticky header gives the focus back to its dot', async ({ page, renderScenario }) => {
  await renderScenario(`<header style="position: sticky; top: 0; z-index: 1; height: 80px; background: #eee">Header</header>
    ${markup()}<div style="height: 3000px"></div>`)
  await dot(page, 'Search').click()
  await expect(dialog(page, 'Search')).toBeVisible()
  await page.evaluate(() => scrollBy({ top: document.querySelector('#search')!.getBoundingClientRect().top - 30, behavior: 'instant' }))
  // The scroll event and the placement that follows it.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await page.keyboard.press('Escape')
  await expect(dot(page, 'Search')).toBeFocused()
  // No longer in use, it hides under the header like any other.
  await dot(page, 'Search').evaluate((element) => element.blur())
  await expect(dot(page, 'Search')).toBeHidden()
})

test('closing a tip does not scroll the page back to its dot', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="search" style="margin-top: 100px; width: 200px; height: 900px; background: #eee">Card</div>
    <c2-beacon><c2-tour-step target="#search" heading="Search">A tall card.</c2-tour-step></c2-beacon><div style="height: 3000px"></div>`)
  await dot(page, 'Search').click()
  await expect(dialog(page, 'Search')).toBeVisible()
  await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }))
  await page.mouse.click(600, 300)
  await expect(panel(page)).toBeHidden()
  expect(await page.evaluate(() => scrollY)).toBe(400)
})

test('a dot near the edge scrolls with its target, and one moved past it does not widen the page', async ({ page, renderScenario }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await renderScenario(`<style>c2-beacon { --c2-beacon__dot--size: 24px; --c2-beacon__pulse--duration: 200ms }</style><button id="search" style="position: absolute; right: 14px; top: 200px">Edge</button>
    <c2-beacon><c2-tour-step target="#search" heading="Search">At the edge.</c2-tour-step></c2-beacon><div style="height: 3000px"></div>`)
  await expect(dot(page, 'Search')).toBeVisible()
  await expect.poll(() => driftAfterScroll(page, 0)).toEqual([0, 0])
  expect(await driftAfterScroll(page, 60)).toEqual([0, 0])
  // The widest the page gets over two pulses.
  const overflow = () =>
    page.evaluate(async () => {
      const root = document.documentElement
      let most = 0
      for (const end = performance.now() + 400; performance.now() < end; await new Promise(requestAnimationFrame))
        most = Math.max(most, root.scrollWidth - root.clientWidth)
      return most
    })
  expect(await overflow()).toBe(0)
  await host(page).evaluate((element) => element.style.setProperty('--c2-beacon__dot--translate', '30px 0'))
  await page.setViewportSize({ width: 800, height: 600 })
  await expect.poll(overflow).toBe(0)
})

test('a bar that slides over a target after the scroll hides its dot, and one that faded out does not', async ({ page, renderScenario }) => {
  await renderScenario(`${markup()}<div id="bar" style="position: fixed; inset: 0 0 auto; height: 300px; background: #eee; translate: 0 -300px; transition: translate 200ms">Bar</div>
    <div style="height: 3000px"></div>`)
  await expect(dot(page, 'Search')).toBeVisible()
  // The header comes back as the user scrolls: still out of the way when the last scroll event places the dot.
  await page.evaluate(() => {
    scrollBy({ top: 20, behavior: 'instant' })
    document.querySelector<HTMLElement>('#bar')!.style.translate = '0 0'
  })
  await expect(dot(page, 'Search')).toBeHidden()
  await page.locator('#bar').evaluate((bar) => (bar.style.opacity = '0'))
  await expect(dot(page, 'Search')).toBeVisible()
})

test('a pinned target drawn over a pinned bar keeps its dot, and so does one over a pinned backdrop', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="position: fixed; inset: 0; background: #fafafa"></div>
    <div style="position: fixed; inset: auto 0 0; height: 100px; background: #eee">Bar</div>
    <button id="search" style="position: fixed; right: 40px; bottom: 20px; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%">?</button>
    <button id="round" style="position: relative; margin: 100px; width: 96px; height: 96px; border-radius: 50%">Round</button>
    <c2-beacon><c2-tour-step target="#search" heading="Search">Ask us.</c2-tour-step><c2-tour-step target="#round" heading="Round">Round.</c2-tour-step></c2-beacon>`)
  await expect(dot(page, 'Search')).toBeVisible()
  // Past the second look a dot takes once placed.
  await page.waitForTimeout(500)
  await expect(dot(page, 'Search')).toBeVisible()
  await expect(dot(page, 'Round')).toBeVisible()
})

test('a round target that takes no pointer loses its dot under a sticky header, a dialog open or not', async ({ page, renderScenario }) => {
  await renderScenario(`<header style="position: sticky; top: 0; z-index: 1; height: 80px; background: #eee">Header</header>
    <div id="search" style="margin-top: 100px; width: 96px; height: 96px; border-radius: 50%; background: #ccc; pointer-events: none">Ada</div>
    <c2-beacon><c2-tour-step target="#search" heading="Search">Ask us.</c2-tour-step></c2-beacon><div style="height: 3000px"></div>`)
  await expect(dot(page, 'Search')).toBeVisible()
  await page.evaluate(() => scrollBy({ top: document.querySelector('#search')!.getBoundingClientRect().top - 30, behavior: 'instant' }))
  await expect(dot(page, 'Search')).toBeHidden()
  await page.evaluate(() => {
    // In a shadow root, as the modals of the library are.
    const dialog = document.createElement('dialog')
    const modal = document.createElement('div')
    modal.attachShadow({ mode: 'open' }).append(dialog)
    document.body.append(modal)
    dialog.showModal()
  })
  await page.waitForTimeout(500)
  expect(await host(page).evaluate((element) => element.shadowRoot!.querySelector('.beacon')!.hasAttribute('data-hidden'))).toBe(true)
})

test('a target with a sticky part of its own keeps its dot', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="search" style="margin-top: 100px; width: 300px; height: 200px; overflow: auto"><div style="position: sticky; top: 0; background: #eee">Head</div><div style="height: 900px"></div></div>
    <c2-beacon><c2-tour-step target="#search" heading="Search">A table.</c2-tour-step></c2-beacon>`)
  await expect(dot(page, 'Search')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(dot(page, 'Search')).toBeVisible()
})

test('Got it gives the focus to a dot under a bar when no other is left', async ({ page, renderScenario }) => {
  await renderScenario(`<header style="position: fixed; inset: 0 0 auto; z-index: 1; height: 80px; background: #eee">Header</header>
    <div id="under" style="position: absolute; top: 40px; left: 20px; width: 100px; height: 100px">Under</div><div id="note" style="margin-top: 200px">Note</div>
    <c2-beacon><c2-tour-step target="#note" heading="Note">A note.</c2-tour-step><c2-tour-step target="#under" heading="Under">Under.</c2-tour-step></c2-beacon>`)
  await expect(dot(page, 'Under')).toBeHidden()
  await dot(page, 'Note').click()
  await button(page, 'Got it').press('Enter')
  await expect(dot(page, 'Under')).toBeFocused()
})

test('opening another tip hides the dot left over a sticky header', async ({ page, renderScenario }) => {
  await renderScenario(`<header style="position: sticky; top: 0; z-index: 1; height: 80px; background: #eee">Header</header>
    ${markup().replace('<div id="filters"', '<div id="filters" class="low"')}<style>.low { margin-top: 400px }</style><div style="height: 3000px"></div>`)
  await dot(page, 'Search').click()
  await expect(dialog(page, 'Search')).toBeVisible()
  await page.evaluate(() => scrollBy({ top: document.querySelector('#search')!.getBoundingClientRect().top - 30, behavior: 'instant' }))
  await dot(page, 'Filters').click()
  await expect(dialog(page, 'Filters')).toBeVisible()
  await expect(dot(page, 'Search')).toBeHidden()
})

test('Got it brings the next dot into view when it takes the focus', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="card" style="margin-top: 100px; width: 200px; height: 900px; background: #eee">Card</div>
    <div id="note" style="position: absolute; left: 400px; top: 600px">Note</div>
    <c2-beacon><c2-tour-step target="#note" heading="Note">A note.</c2-tour-step><c2-tour-step target="#card" heading="Card">A card.</c2-tour-step></c2-beacon>
    <div style="height: 3000px"></div>`)
  await page.evaluate(() => scrollTo({ top: 400, behavior: 'instant' }))
  await dot(page, 'Note').click()
  await button(page, 'Got it').press('Enter')
  await expect(dot(page, 'Card')).toBeFocused()
  await expect(dot(page, 'Card')).toBeInViewport()
})

test('a dot moved past the bottom of the page does not lengthen it', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="height: 1200px"></div><button id="search" style="position: absolute; top: 1300px; left: 40px; height: 30px">Last</button>
    <c2-beacon><c2-tour-step target="#search" heading="Search">The end.</c2-tour-step></c2-beacon>`)
  const height = () => page.evaluate(() => document.documentElement.scrollHeight)
  const before = await height()
  await page.evaluate(() => scrollTo({ top: 10000, behavior: 'instant' }))
  await expect(dot(page, 'Search')).toBeVisible()
  await host(page).evaluate((element) => element.style.setProperty('--c2-beacon__dot--translate', '0 60px'))
  await page.setViewportSize({ width: 800, height: 600 })
  await expect.poll(height).toBe(before)
})

test('a dot hides under the sticky header of a fixed app root, and stays hidden while the root is inert', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="app" style="position: fixed; inset: 0; overflow: auto">
    <header style="position: sticky; top: 0; z-index: 1; height: 80px; background: #eee">Header</header>${markup()}<div style="height: 3000px"></div></div>`)
  await expect(dot(page, 'Search')).toBeVisible()
  await page.locator('#app').evaluate((app) => app.scrollBy({ top: document.querySelector('#search')!.getBoundingClientRect().top - 30, behavior: 'instant' }))
  await expect(dot(page, 'Search')).toBeHidden()
  await page.locator('#app').evaluate((app: HTMLElement) => (app.inert = true))
  await page.waitForTimeout(500)
  expect(await host(page).evaluate((element) => element.shadowRoot!.querySelector('.beacon')!.hasAttribute('data-hidden'))).toBe(true)
})

test('a dot moved into its target hides when it goes under the header itself, not when the corner does', async ({ page, renderScenario }) => {
  await renderScenario(`<style>c2-beacon { --c2-beacon__dot--translate: -20px 300px }</style>
    <header style="position: sticky; top: 0; z-index: 1; height: 80px; background: #eee">Header</header>
    <div id="search" style="margin-top: 60px; width: 300px; height: 600px; background: #ddd">Card</div>
    <c2-beacon><c2-tour-step target="#search" heading="Search">A card.</c2-tour-step></c2-beacon><div style="height: 3000px"></div>`)
  const scrollCardTo = (top: number) =>
    page.evaluate((top) => scrollBy({ top: document.querySelector('#search')!.getBoundingClientRect().top - top, behavior: 'instant' }), top)
  await scrollCardTo(30)
  await page.waitForTimeout(500)
  await expect(dot(page, 'Search')).toBeVisible()
  await scrollCardTo(-260)
  await expect(dot(page, 'Search')).toBeHidden()
  // A percentage is of the dot: drawn 12px into the card, so at 42px, under the header.
  await host(page).evaluate((element) => element.style.setProperty('--c2-beacon__dot--translate', '-50% 50%'))
  await scrollCardTo(90)
  await expect(dot(page, 'Search')).toBeVisible()
  await scrollCardTo(30)
  await expect(dot(page, 'Search')).toBeHidden()
})

test('a dot hides under a banner that comes up later, and once a dialog open from the start closes', async ({ page, renderScenario }) => {
  await renderScenario(`<dialog id="welcome">Hello</dialog><script>document.querySelector('#welcome').showModal()</script>${markup()}`)
  await page.evaluate(() => {
    const welcome = document.querySelector<HTMLDialogElement>('#welcome')!
    if (!welcome.open) welcome.showModal()
  })
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    const { top, height } = document.querySelector('#search')!.getBoundingClientRect()
    const banner = document.createElement('div')
    banner.style.cssText = `position: fixed; left: 0; right: 0; top: ${top - 20}px; height: ${height + 40}px; background: #eee`
    document.body.append(banner)
  })
  await page.waitForTimeout(600)
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('#welcome')!.close())
  await expect(dot(page, 'Search')).toBeHidden()
})

test('the empty part of a pinned wrapper does not hide the dot, what is drawn in it does', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="position: fixed; z-index: 1; inset: 0 0 auto; height: 120px"><div id="pill" style="width: 100px; height: 60px; background: #eee">Menu</div></div>
    <button id="search" style="position: absolute; top: 20px; left: 300px">Search</button>
    <c2-beacon><c2-tour-step target="#search" heading="Search">Look.</c2-tour-step></c2-beacon>`)
  await page.waitForTimeout(500)
  await expect(dot(page, 'Search')).toBeVisible()
  await page.locator('#pill').evaluate((pill) => (pill.style.width = '600px'))
  await expect(dot(page, 'Search')).toBeHidden()
  await page.locator('#pill').evaluate((pill) => (pill.style.width = '100px'))
  await expect(dot(page, 'Search')).toBeVisible()
  // A divider does not fill the bar.
  await page.addStyleTag({ content: `div:has(> #pill)::after { content: ''; position: absolute; inset: auto 0 0; height: 1px; background: #ddd }` })
  await page.waitForTimeout(1200)
  await expect(dot(page, 'Search')).toBeVisible()
  // A bar drawn by a pseudo-element, as blurred headers are.
  await page.addStyleTag({ content: `div:has(> #pill)::before { content: ''; position: absolute; inset: 0; z-index: -1; background: #eee }` })
  await expect(dot(page, 'Search')).toBeHidden()
})

test('a dot sits on its target in a zoomed page that is scrolled', async ({ page, renderScenario }) => {
  await renderScenario(`<style>body { zoom: 1.25 }</style><div style="height: 1500px"></div><button id="search" style="margin-left: 200px">Search</button>
    <c2-beacon><c2-tour-step target="#search" heading="Search">Look.</c2-tour-step></c2-beacon><div style="height: 1500px"></div>`)
  await page.evaluate(() => document.querySelector('#search')!.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect(dot(page, 'Search')).toBeVisible()
  await expect
    .poll(async () => {
      const [target, box] = [(await page.locator('#search').boundingBox())!, (await dot(page, 'Search').boundingBox())!]
      return Math.max(Math.abs(box.x + box.width / 2 - target.x - target.width), Math.abs(box.y + box.height / 2 - target.y))
    })
    .toBeLessThan(1.5)
})
