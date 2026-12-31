import { test, expect, watch } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

type Watcher = HTMLElement & { inView: boolean }

const watcher = (page: Page) => page.locator('c2-in-view')
const events = async (page: Page) => JSON.parse((await watcher(page).getAttribute('data-events'))!)
const matchesState = (page: Page) => watcher(page).evaluate((element: Watcher) => element.matches(':state(in-view)'))

const BELOW = `<div style="height: 1500px">Spacer</div><c2-in-view><p style="margin: 0; height: 100px">Content</p></c2-in-view><div style="height: 1500px"></div>`

test('enter and leave fire as it scrolls in and out of view, and the in-view state follows', async ({ page, renderScenario }) => {
  await renderScenario(BELOW)
  await watch(watcher(page), 'enter')
  expect(await matchesState(page)).toBe(false)
  await watcher(page).scrollIntoViewIfNeeded()
  await expect.poll(() => matchesState(page)).toBe(true)
  expect(await watcher(page).evaluate((element: Watcher) => element.inView)).toBe(true)
  expect((await events(page))[0]).toMatchObject({ ratio: expect.any(Number) })
  await watch(watcher(page), 'leave')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect.poll(() => matchesState(page)).toBe(false)
  await expect.poll(() => events(page)).toHaveLength(1)
  expect(await watcher(page).evaluate((element: HTMLElement) => element.getAttributeNames())).not.toContain('in-view')
})

test('once stops after the first entry; the reveal variables apply while it is out of view', async ({ page, renderScenario }) => {
  await renderScenario(BELOW.replace('<c2-in-view>', '<c2-in-view once style="--c2-in-view__hidden--opacity: 0; --c2-in-view--transition-duration: 0ms">'))
  await watch(watcher(page), 'leave')
  expect(await watcher(page).evaluate((element: HTMLElement) => getComputedStyle(element).opacity)).toBe('0')
  await watcher(page).scrollIntoViewIfNeeded()
  await expect.poll(() => watcher(page).evaluate((element: HTMLElement) => getComputedStyle(element).opacity)).toBe('1')
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  expect(await events(page)).toEqual([])
  expect(await matchesState(page)).toBe(true)
})

test('inside a scroll area it counts as in view only where the area shows it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-scroll-area style="--c2-scroll-area--max-height: 200px">
    <div style="height: 600px">Spacer</div><c2-in-view><p style="margin: 0; height: 40px">Content</p></c2-in-view>
  </c2-scroll-area>`)
  await page.waitForTimeout(200)
  expect(await matchesState(page)).toBe(false)
  await page.locator('c2-scroll-area').evaluate((element: HTMLElement & { scrollToEdge(edge: string): void }) => element.scrollToEdge('bottom'))
  await expect.poll(() => matchesState(page)).toBe(true)
})

test('a disabled watcher never hides its content; enter does not bubble to an outer watcher', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-in-view id="outer"><div style="height: 1500px"></div>
    <c2-in-view id="inner"><p style="margin: 0">Inner</p></c2-in-view></c2-in-view>
    <c2-in-view id="off" disabled style="--c2-in-view__hidden--opacity: 0; --c2-in-view--transition-duration: 0ms"><p>Off</p></c2-in-view>`)
  // The outer watcher is in view itself: let its own enter fire before counting, which a loaded runner can deliver late.
  await expect.poll(() => page.locator('#outer').evaluate((element: Element) => element.matches(':state(in-view)'))).toBe(true)
  await page.locator('#outer').evaluate((element: HTMLElement) => {
    element.dataset.count = '0'
    element.addEventListener('enter', () => (element.dataset.count = String(Number(element.dataset.count) + 1)))
  })
  await page.locator('#inner').scrollIntoViewIfNeeded()
  await expect.poll(() => page.locator('#inner').evaluate((element: Element) => element.matches(':state(in-view)'))).toBe(true)
  expect(await page.locator('#outer').getAttribute('data-count')).toBe('0')
  expect(await page.locator('#off').evaluate((element: HTMLElement) => getComputedStyle(element).opacity)).toBe('1')
})

test('content that moves with its reveal enters once, where the move would carry it out of view again', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-scroll-area style="--c2-scroll-area--max-height: 200px">
    <c2-in-view style="--c2-in-view__hidden--transform: translateY(60px); --c2-in-view--transition-duration: 60ms"><p style="margin: 0; height: 40px">Content</p></c2-in-view>
    <div style="height: 600px">Rest</div>
  </c2-scroll-area>`)
  await expect.poll(() => matchesState(page)).toBe(true)
  await page.locator('c2-scroll-area').evaluate((element: HTMLElement & { scrollToEdge(edge: string): void }) => element.scrollToEdge('bottom'))
  await expect.poll(() => matchesState(page)).toBe(false)
  await watcher(page).evaluate((element: HTMLElement) => {
    element.dataset.changes = '0'
    for (const type of ['enter', 'leave']) element.addEventListener(type, () => (element.dataset.changes = String(Number(element.dataset.changes) + 1)))
  })
  // The content is above the edge; moved down by 60px, it would show.
  await page.locator('c2-scroll-area').evaluate((element) => {
    const scroller = [...element.shadowRoot!.querySelectorAll<HTMLElement>('*')].find((node) => node.scrollHeight > node.clientHeight + 100)!
    scroller.scrollTop = 70
  })
  // Long enough for several rounds of the reveal: nothing may happen, so there is no state to wait for.
  await page.waitForTimeout(600)
  await expect(watcher(page)).toHaveAttribute('data-changes', '0')
})

test('without a transform a layout set on the element reaches its content', async ({ page, renderScenario }) => {
  await renderScenario('<c2-in-view style="display: flex; gap: 10px"><span id="one">One</span><span id="two">Two</span></c2-in-view>')
  const top = (id: string) => page.locator(id).evaluate((element) => element.getBoundingClientRect().top)
  expect(await top('#one')).toBe(await top('#two'))
})

test('with a transform a layout set on the element still lays its content out', async ({ page, renderScenario }) => {
  const cards = '<p style="margin: 0">One</p><p style="margin: 0">Two</p><p style="margin: 0">Three</p><p style="margin: 0">Four</p>'
  const boxes = (id: string) =>
    page.locator(`${id} p`).evaluateAll((items) => {
      const host = items[0].closest('c2-in-view')!.getBoundingClientRect()
      return items.map((item) => {
        const { x, y, width, height } = item.getBoundingClientRect()
        return [x - host.x, y - host.y, width, height].map((value) => Math.round(value * 10) / 10)
      })
    })
  for (const layout of [
    'display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px',
    'display: grid; grid-auto-flow: column; gap: 4px 20px; height: 90px; align-items: end',
    'display: flex; gap: 10px; justify-content: space-between; align-items: center; height: 80px',
    'display: flex; flex-direction: column; gap: 6px',
    'columns: 2; column-gap: 20px',
    'display: flex; align-items: center; min-height: 120px',
    'display: grid; place-items: center; min-height: 120px',
    'display: inline-block; width: 300px',
    'display: inline-flex; width: 400px; gap: 8px; justify-content: end',
  ]) {
    await renderScenario(`<c2-in-view id="plain" style="${layout}">${cards}</c2-in-view>
      <c2-in-view id="moving" style="${layout}; --c2-in-view__hidden--transform: translateY(16px); --c2-in-view--transition-duration: 0ms">${cards}</c2-in-view>`)
    await expect.poll(() => boxes('#moving'), layout).toEqual(await boxes('#plain'))
  }
})

test('the element starts where the reveal starts, on the first frame', async ({ page, renderScenario }) => {
  await renderScenario('<div id="here"></div>')
  const offset = await page.locator('#here').evaluate(async (place) => {
    const element = document.createElement('c2-in-view') as HTMLElement & { updateComplete: Promise<boolean> }
    element.style.cssText = '--c2-in-view__hidden--transform: translateY(40px); --c2-in-view--transition-duration: 5s'
    element.textContent = 'Content'
    place.append(element)
    await element.updateComplete
    return new DOMMatrix(getComputedStyle(element).transform).f
  })
  expect(offset).toBe(40)
})

test('an element that is a card moves as one piece, and one that cuts its content still enters', async ({ page, renderScenario }) => {
  const reveal = (style: string, attributes = '') =>
    `<c2-in-view ${attributes} style="--c2-in-view--transition-duration: 0ms; border: 1px solid; ${style}"><p style="margin: 0; height: 100px">Content</p></c2-in-view>`
  await renderScenario(`<div style="height: 1500px"></div>${reveal('--c2-in-view__hidden--transform: translateY(40px)')}<div style="height: 1500px"></div>`)
  expect(
    await watcher(page).evaluate((element: HTMLElement) => element.getBoundingClientRect().top - element.parentElement!.getBoundingClientRect().top),
  ).toBeCloseTo(1540, 0)
  // Wholly in view is asked for, and a move that would carry most of it out of its own frame.
  for (const [style, attributes] of [
    ['overflow: hidden; --c2-in-view__hidden--transform: translateY(40px)', 'threshold="1"'],
    ['overflow: hidden; --c2-in-view__hidden--transform: translateX(-100%)', ''],
    ['--c2-in-view__hidden--transform: scale(0)', ''],
    ['--c2-in-view__hidden--transform: translateY(100%)', 'threshold="1"'],
  ]) {
    await renderScenario(`<div style="overflow: hidden">${reveal(style, attributes)}</div>`)
    await expect.poll(() => matchesState(page), style).toBe(true)
  }
})

test('the box that stands still follows the size of the element', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div style="height: 100px"></div><c2-in-view style="--c2-in-view__hidden--transform: translateY(50%); --c2-in-view--transition-duration: 0ms"><p style="margin: 0; height: 100px">Content</p></c2-in-view><div style="height: 3000px"></div>`,
  )
  await expect.poll(() => matchesState(page)).toBe(true)
  await page.evaluate(() => window.scrollTo(0, 2000))
  await expect.poll(() => matchesState(page)).toBe(false)
  const apart = () =>
    watcher(page).evaluate((element: HTMLElement) => {
      const still = element.shadowRoot!.querySelector('.still')!.getBoundingClientRect()
      return still.top - element.previousElementSibling!.getBoundingClientRect().bottom
    })
  expect(await apart()).toBeCloseTo(0, 0)
  await page.locator('c2-in-view p').evaluate((content: HTMLElement) => (content.style.height = '300px'))
  await expect.poll(apart).toBeCloseTo(0, 0)
})

test('a reveal that no longer fits its own frame after a resize still enters', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="height: 1500px"></div>
    <c2-in-view style="overflow: hidden; width: 400px; --c2-in-view__hidden--opacity: 0; --c2-in-view__hidden--transform: translateX(200px); --c2-in-view--transition-duration: 0ms"><p style="margin: 0; height: 100px">Content</p></c2-in-view>
    <div style="height: 1500px"></div>`)
  await watcher(page).evaluate((element: HTMLElement) => (element.style.width = '200px'))
  await watcher(page).evaluate((element) => element.scrollIntoView())
  await expect.poll(() => matchesState(page)).toBe(true)
})

test('a reveal whose transform the application changes later still enters', async ({ page, renderScenario }) => {
  for (const change of [
    '--c2-in-view__hidden--transform: translateY(80px)',
    'transform: translateX(30px)',
    '--c2-in-view__hidden--transform: none',
    'animation: float 3s infinite',
  ]) {
    await renderScenario(`<style>@keyframes float { from { transform: translateX(5px) } to { transform: translateX(40px) } }</style><div style="height: 1500px"></div>
      <c2-in-view style="--c2-in-view__hidden--opacity: 0; --c2-in-view__hidden--transform: translateY(20px); --c2-in-view--transition-duration: 0ms"><p style="margin: 0; height: 100px">Content</p></c2-in-view>
      <div style="height: 1500px"></div>`)
    expect(await matchesState(page)).toBe(false)
    await watcher(page).evaluate((element: HTMLElement, more) => (element.style.cssText += `; ${more}`), change)
    await watcher(page).evaluate((element) => element.scrollIntoView())
    await expect.poll(() => matchesState(page), change).toBe(true)
  }
})

test('an element that leaves its own frame while hidden still waits for its threshold', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="height: 1500px"></div>
    <c2-in-view threshold="0.5" style="overflow: hidden; --c2-in-view__hidden--transform: translateX(100%); --c2-in-view--transition-duration: 0ms"><p style="margin: 0; height: 200px">Content</p></c2-in-view>
    <div style="height: 1500px"></div>`)
  const show = (pixels: number) =>
    watcher(page).evaluate((element, by) => window.scrollBy(0, element.getBoundingClientRect().top - window.innerHeight + by), pixels)
  await show(40)
  // Nothing may happen, so there is no state to wait for.
  await page.waitForTimeout(300)
  expect(await matchesState(page)).toBe(false)
  await show(160)
  await expect.poll(() => matchesState(page)).toBe(true)
})

test('a transform that comes later, or on an element with no box yet, does not flicker either', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-in-view style="--c2-in-view--transition-duration: 60ms"><p style="margin: 0; height: 40px">Content</p></c2-in-view>
    <div id="tab" hidden><c2-in-view id="closed" style="--c2-in-view--transition-duration: 5s; --c2-in-view__hidden--transform: translateY(60px)"><p>Closed</p></c2-in-view></div>
    <div style="height: 3000px"></div>`)
  const moves = (id: string) => page.locator(id).evaluate((element: Element) => element.matches(':state(moves)'))
  await page
    .locator('c2-in-view')
    .first()
    .evaluate((element: HTMLElement) => element.style.setProperty('--c2-in-view__hidden--transform', 'translateY(60px)'))
  await page.evaluate(() => window.scrollTo(0, 2000))
  await expect.poll(() => moves('c2-in-view:not(#closed)')).toBe(true)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.locator('#tab').evaluate((tab: HTMLElement) => (tab.hidden = false))
  await expect.poll(() => moves('#closed')).toBe(true)
})

test('a small element with a border that cuts its content still enters', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-in-view threshold="1" style="box-sizing: border-box; height: 40px; border: 2px solid; overflow: hidden; --c2-in-view__hidden--transform: translateY(4px); --c2-in-view--transition-duration: 0ms">Content</c2-in-view>',
  )
  await expect.poll(() => matchesState(page)).toBe(true)
})

test('with reduced motion an element that cuts its content waits for its whole threshold', async ({ page, renderScenario }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await renderScenario(`<div style="height: 1500px"></div>
    <c2-in-view threshold="0.9" style="overflow: hidden; --c2-in-view__hidden--transform: translateY(50%)"><p style="margin: 0; height: 200px">Content</p></c2-in-view>
    <div style="height: 1500px"></div>`)
  const show = (pixels: number) =>
    watcher(page).evaluate((element, by) => window.scrollBy(0, element.getBoundingClientRect().top - window.innerHeight + by), pixels)
  await show(140)
  // Nothing may happen, so there is no state to wait for.
  await page.waitForTimeout(300)
  expect(await matchesState(page)).toBe(false)
  await show(200)
  await expect.poll(() => matchesState(page)).toBe(true)
})

test('at rest it is no frame for content placed by the element around it', async ({ page, renderScenario }) => {
  for (const once of ['', 'once']) {
    await renderScenario(`<section style="position: relative; height: 400px">
        <c2-in-view ${once} style="--c2-in-view__hidden--transform: translateY(16px); --c2-in-view--transition-duration: 80ms"><div id="overlay" style="position: absolute; inset: 0">Overlay</div></c2-in-view>
      </section><div style="height: 3000px"></div>`)
    const height = () => page.locator('#overlay').evaluate((overlay) => (overlay as HTMLElement).offsetHeight)
    await expect.poll(() => matchesState(page)).toBe(true)
    await expect.poll(height).toBe(400)
    if (once) continue
    // It still leaves and comes back, once.
    await watch(watcher(page), 'enter')
    await page.evaluate(() => window.scrollTo(0, 2000))
    await expect.poll(() => matchesState(page)).toBe(false)
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => matchesState(page)).toBe(true)
    await expect.poll(height).toBe(400)
    expect(JSON.parse((await watcher(page).getAttribute('data-events'))!)).toHaveLength(1)
  }
})

test('an element that cuts its content in another way enters too', async ({ page, renderScenario }) => {
  // Moved out of its own frame: a box that stays behind in it could never show.
  for (const cut of ['overflow-y: clip', 'clip-path: inset(0)', 'contain: paint', 'content-visibility: auto']) {
    await renderScenario(
      `<c2-in-view style="${cut}; --c2-in-view__hidden--opacity: 0; --c2-in-view__hidden--transform: translateY(150%); --c2-in-view--transition-duration: 0ms"><p style="margin: 0; height: 100px">Content</p></c2-in-view>`,
    )
    await expect.poll(() => matchesState(page), cut).toBe(true)
  }
})

test('scrolled away and back at once, it enters again without waiting for its reveal to end', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-in-view style="--c2-in-view__hidden--opacity: 0; --c2-in-view__hidden--transform: translateY(40px); --c2-in-view--transition-duration: 50ms"><p style="margin: 0; height: 100px">Content</p></c2-in-view>
    <div style="height: 3000px"></div>`)
  // At rest: the box that is watched while it moves is gone.
  await expect.poll(() => matchesState(page)).toBe(true)
  await expect.poll(() => watcher(page).evaluate((element: Element) => element.matches(':state(moves)'))).toBe(false)
  await watcher(page).evaluate((element: HTMLElement) => element.style.setProperty('--c2-in-view--transition-duration', '20s'))
  await page.evaluate(() => window.scrollTo(0, 2000))
  await expect.poll(() => matchesState(page)).toBe(false)
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect.poll(() => matchesState(page)).toBe(true)
})
