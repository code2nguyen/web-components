import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

// Wednesday of ISO week 40 (an even week), 10:24.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 8, 30, 10, 24) })
})

test('places a block from its start to its end time', async ({ page, scenario }) => {
  await scenario('every-week')
  const workshop = await page.getByRole('button', { name: 'Workshop 10:00–12:00, Tuesday' }).boundingBox()
  const standup = await page.getByRole('button', { name: 'Stand-up 08:30–09:00, Monday' }).boundingBox()
  // 48px per hour: two hours tall, half an hour tall.
  expect(workshop!.height).toBeCloseTo(96 - 2, 0)
  expect(standup!.height).toBeCloseTo(24 - 2, 0)
  expect(workshop!.x).toBeGreaterThan(standup!.x)
  // A block's name starts with the title and time it shows (WCAG 2.5.3, Label in Name).
  expect((await new AxeBuilder({ page }).include('c2-week-planner').withRules(['label-content-name-mismatch']).analyze()).violations).toEqual([])
})

test('cascades overlapping events instead of splitting the column', async ({ page, scenario }) => {
  await scenario('every-week')
  const column = await page.locator('c2-week-planner').getByRole('group', { name: 'Tuesday' }).boundingBox()
  const workshop = await page.getByRole('button', { name: /^Workshop/ }).boundingBox()
  const review = await page.getByRole('button', { name: /^Review/ }).boundingBox()
  // The first takes the whole column, the second steps in by a quarter and runs to the right edge.
  // Within 1.5px: the column box includes its 1px grid line.
  const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThan(1.5)
  near(workshop!.width, column!.width - 4)
  near(review!.x - column!.x, column!.width / 4 + 2)
  near(review!.x + review!.width, workshop!.x + workshop!.width)
  expect(review!.y).toBeGreaterThan(workshop!.y)
})

test('keeps every line of a block inside it when the hour rows are short', async ({ page, scenario }) => {
  await scenario('every-week')
  const planner = page.locator('c2-week-planner')
  await planner.evaluate((element) => element.style.setProperty('--c2-week-planner__hour--height', '24px'))
  // Review (90 minutes) is 34px: too short for title and time on two lines, so they share one row. Workshop (two
  // hours, 46px) keeps two.
  await expect(page.getByRole('button', { name: /^Review/ }).locator('.event-body')).toHaveCSS('flex-direction', 'row')
  await expect(page.getByRole('button', { name: /^Workshop/ }).locator('.event-body')).toHaveCSS('flex-direction', 'column')
  // (Stand-up, 30 minutes, would be 10px: it keeps the height of one line.)
  expect(
    (await page
      .getByRole('button', { name: /^Stand-up 08:30/ })
      .first()
      .boundingBox())!.height,
  ).toBeCloseTo(17.6, 0)
  for (const name of [/^Workshop/, /^Review/]) {
    const event = page.getByRole('button', { name }).first()
    const box = (await event.boundingBox())!
    for (const part of await event.locator('.event-title, .event-time').all()) {
      if (!(await part.isVisible())) continue
      const line = (await part.boundingBox())!
      expect(line.y).toBeGreaterThanOrEqual(box.y - 0.5)
      expect(line.y + line.height).toBeLessThanOrEqual(box.y + box.height + 0.5)
    }
  }
})

test('wraps a title between words and never splits a word', async ({ page, scenario }) => {
  await scenario('every-week')
  const title = page.getByRole('button', { name: /^Workshop/ }).locator('.event-title')
  await expect(title).toHaveCSS('overflow-wrap', 'normal')
  await expect(title).toHaveCSS('hyphens', 'manual')
})

test('skips events whose times do not make sense', async ({ page, scenario }) => {
  await scenario()
  await expect(page.getByRole('button', { name: /Broken/ })).toHaveCount(0)
})

test('marks today with a tinted column and a now line', async ({ page, scenario }) => {
  await scenario('alternate')
  const planner = page.locator('c2-week-planner')
  await expect(planner.getByRole('group', { name: 'Wednesday, today' })).toBeVisible()
  const column = planner.locator('.day.today')
  await expect(column).toHaveCSS('background-color', 'rgba(2, 101, 220, 0.05)')
  // The tint stays inside the column's border: the grid line keeps its own colour.
  await expect(column).toHaveCSS('background-clip', 'padding-box')
  // Hour lines are translucent, so they still show over the tint instead of blending into it.
  await expect(column.locator('.hour-line').first()).toHaveCSS('border-bottom-color', 'rgba(24, 24, 27, 0.06)')
  await expect(planner.locator('.now')).toHaveCount(1)
})

test('shows every event each week while alternate weeks are off', async ({ page, scenario }) => {
  await scenario()
  await expect(page.locator('c2-week-planner').locator('c2-button-group')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Pick-up/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Gym/ })).toBeVisible()
})

test('opens on the current kind of week and switches to the other', async ({ page, scenario }) => {
  await scenario('alternate')
  // The current week's number sits in a badge on its own button only.
  await expect(page.getByRole('radio', { name: 'Even week 40 this week' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Odd week', exact: true })).toBeVisible()
  await expect(page.locator('c2-week-planner').locator('c2-button-group')).toHaveJSProperty('value', 'even')
  await expect(page.getByRole('button', { name: /^Pick-up/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Gym/ })).toHaveCount(0)
  // Every-week events stay in both.
  await expect(page.getByRole('button', { name: /^Stand-up/ })).toBeVisible()

  await page.getByRole('radio', { name: 'Odd week' }).click()
  await expect(page.getByRole('status')).toHaveText('parity:odd')
  await expect(page.locator('c2-week-planner').locator('c2-button-group')).toHaveJSProperty('value', 'odd')
  await expect(page.getByRole('button', { name: /^Gym/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Pick-up/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Stand-up/ })).toBeVisible()
  // Odd weeks are not this week, so today is not marked.
  await expect(page.locator('c2-week-planner').locator('.day.today')).toHaveCount(0)
})

test('switches with the arrow keys', async ({ page, scenario }) => {
  await scenario('odd')
  await page.getByRole('radio', { name: 'Odd week' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('status')).toHaveText('parity:even')
  await expect(page.getByRole('button', { name: /^Pick-up/ })).toBeVisible()
})

test('keeps the button group change event inside', async ({ page, scenario }) => {
  await scenario('alternate')
  await page.evaluate(() => {
    const leaks: Event[] = []
    ;(window as Window & { leaks?: Event[] }).leaks = leaks
    document.querySelector('c2-week-planner')!.addEventListener('change', (event) => leaks.push(event))
  })
  await page.getByRole('radio', { name: 'Odd week' }).click()
  await expect(page.getByRole('status')).toHaveText('parity:odd')
  expect(await page.evaluate(() => (window as Window & { leaks?: Event[] }).leaks!.length)).toBe(0)
})

test('extends the hour scale to fit early events', async ({ page, scenario }) => {
  await scenario('early')
  await expect(page.locator('c2-week-planner').locator('.hour-label').first()).toHaveText('06:00')
})

test('fires event-click from pointer and keyboard', async ({ page, scenario }) => {
  await scenario()
  await page.getByRole('button', { name: /^Workshop/ }).click()
  await expect(page.getByRole('status')).toHaveText('click:workshop')
  await page.getByRole('button', { name: /^Review/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('click:review')
})

test('has no axe violations', async ({ page, scenario }) => {
  await scenario('alternate')
  await expect(page.getByRole('region', { name: 'Week plan' })).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations).toEqual([])
})

test('keeps white text on an event with its own colour when the theme darkens the default text', async ({ page, scenario }) => {
  await scenario()
  await page.locator('c2-week-planner').evaluate((element) => (element as HTMLElement).style.setProperty('--c2-week-planner__event--color', 'rgb(24, 24, 27)'))
  await expect(page.getByRole('button', { name: /^Review/ })).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(page.getByRole('button', { name: /^Workshop/ })).toHaveCSS('color', 'rgb(24, 24, 27)')
})

test('speaks the language set in locale', async ({ page, scenario }) => {
  await scenario('french')
  await expect(page.getByRole('region', { name: 'Planning de la semaine' })).toBeVisible()
  await expect(page.locator('c2-week-planner').locator('c2-button-group')).toHaveAttribute('aria-label', 'Type de semaine')
  await expect(page.getByRole('radio', { name: 'Semaine paire 40 cette semaine' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Semaine impaire', exact: true })).toBeVisible()
  await expect(page.locator('c2-week-planner').locator('.day-header').first()).toHaveText('lun.')
  await expect(page.getByRole('group', { name: /^mercredi, aujourd/ })).toBeVisible()
})

test.describe('without a locale attribute', () => {
  test.use({ locale: 'fr-FR' })

  test("follows the browser's language", async ({ page, scenario }) => {
    await scenario('browser-locale')
    await expect(page.getByRole('radio', { name: 'Semaine paire 40 cette semaine' })).toBeVisible()
  })
})

test.describe('first day of the week', () => {
  for (const [locale, first] of [
    ['en-US', 'Sun'],
    ['en-GB', 'Mon'],
    ['fr', 'lun.'],
    ['ar-EG-u-nu-latn', 'السبت'],
  ]) {
    test(`follows the convention of ${locale}`, async ({ page, scenario }) => {
      await scenario(`week-${locale}`)
      await expect(page.locator('c2-week-planner').locator('.day-header').first()).toHaveText(first)
    })
  }

  test('lets week-start override the locale', async ({ page, scenario }) => {
    await scenario('week-en-US')
    await page.locator('c2-week-planner').evaluate((element) => element.setAttribute('week-start', 'monday'))
    await expect(page.locator('c2-week-planner').locator('.day-header').first()).toHaveText('Mon')
  })
})

test('shows one day of a swipeable strip on a narrow planner, opening on today', async ({ page, scenario }) => {
  await scenario('narrow')
  const planner = page.locator('c2-week-planner')
  const scroller = planner.locator('.scroller')
  const today = planner.getByRole('group', { name: 'Wednesday, today' })
  await expect(today).toBeInViewport({ ratio: 1 })
  await expect(planner.getByRole('group', { name: 'Tuesday' })).not.toBeInViewport()
  const { width } = (await today.boundingBox())!
  expect(width).toBeCloseTo((await scroller.boundingBox())!.width, 0)
  await expect(scroller).toHaveCSS('scroll-snap-type', 'x mandatory')

  // The arrows page one day at a time; the hour labels stay where they are.
  const label = planner.locator('.hour-label').first()
  const labelBox = await label.boundingBox()
  await planner.getByRole('button', { name: 'Previous days' }).click()
  await expect(planner.getByRole('group', { name: 'Tuesday' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: /^Workshop/ })).toBeInViewport()
  expect((await label.boundingBox())!.x).toBeCloseTo(labelBox!.x, 0)
  await planner.getByRole('button', { name: 'Previous days' }).click()
  await expect(planner.getByRole('group', { name: 'Monday' })).toBeInViewport({ ratio: 1 })
  await expect(planner.getByRole('button', { name: 'Previous days' })).toBeDisabled()
})

test('shows three days on a medium planner and all seven on a wide one', async ({ page, scenario }) => {
  await scenario('medium')
  const planner = page.locator('c2-week-planner')
  await expect(planner.getByRole('group', { name: 'Wednesday, today' })).toBeInViewport({ ratio: 1 })
  const columns = planner.locator('.day')
  const scrollerWidth = (await planner.locator('.scroller').boundingBox())!.width
  expect((await columns.first().boundingBox())!.width).toBeCloseTo(scrollerWidth / 3, 0)
  await expect(planner.getByRole('button', { name: 'Next days' })).toBeVisible()

  await scenario()
  await expect(planner.getByRole('button', { name: 'Next days' })).toBeHidden()
  for (const day of ['Monday', 'Sunday']) await expect(planner.getByRole('group', { name: day })).toBeInViewport({ ratio: 1 })
})

test('keeps a content-sized planner from collapsing', async ({ page, scenario }) => {
  await scenario()
  const planner = page.locator('c2-week-planner')
  await planner.evaluate((element) => element.style.removeProperty('width'))
  // The scenario's flex row sizes its items from their content; the planner falls back to its intrinsic 720px.
  await expect.poll(async () => (await planner.boundingBox())!.width).toBeGreaterThan(700)
})

test('has no automatically detectable accessibility violations on a narrow planner', async ({ page, scenario }) => {
  await scenario('narrow')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(results.violations).toEqual([])
})

test('shows a heading that also names the planner', async ({ page, scenario }) => {
  await scenario('heading')
  const planner = page.locator('c2-week-planner')
  await expect(planner.getByRole('heading', { name: 'Team schedule', level: 2 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Team schedule' })).toBeVisible()

  // Next to the switch, the heading takes the free space and pushes the switch to the end.
  await scenario('heading-alternate')
  const heading = await planner.getByRole('heading', { name: 'Team schedule' }).boundingBox()
  const evenWeek = await planner.getByRole('radio', { name: /^Even week/ }).boundingBox()
  expect(evenWeek!.x).toBeGreaterThan(heading!.x + heading!.width - 1)
  expect(Math.abs(evenWeek!.y + evenWeek!.height / 2 - (heading!.y + heading!.height / 2))).toBeLessThan(2)
})

test('replaces the heading text with the heading slot, which then names the planner', async ({ page, scenario }) => {
  await scenario('heading-slot')
  const planner = page.locator('c2-week-planner')
  await expect(planner.getByRole('heading', { name: 'Kids’ schedule', level: 2 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Kids’ schedule' })).toBeVisible()
})

test('puts the actions slot at the end of the header', async ({ page, scenario }) => {
  await scenario('actions')
  const planner = page.locator('c2-week-planner')
  const heading = (await planner.getByRole('heading', { name: 'Team schedule' }).boundingBox())!
  const add = (await page.getByRole('button', { name: 'Add event' }).boundingBox())!
  const settings = (await page.getByRole('button', { name: 'Settings' }).boundingBox())!
  const host = (await planner.boundingBox())!
  expect(add.x).toBeGreaterThan(heading.x + heading.width - 1)
  expect(Math.abs(settings.x - (add.x + add.width) - 8)).toBeLessThan(1)
  // Flush with the end of the header: the planner's 12px padding and 1px border.
  expect(Math.abs(host.x + host.width - (settings.x + settings.width) - 13)).toBeLessThan(1)
  expect(Math.abs(add.y + add.height / 2 - (heading.y + heading.height / 2))).toBeLessThan(2)

  // Narrow, the arrows follow the actions.
  await scenario('actions-narrow')
  const next = (await planner.getByRole('button', { name: 'Next days' }).boundingBox())!
  const narrowSettings = (await page.getByRole('button', { name: 'Settings' }).boundingBox())!
  expect(next.x).toBeGreaterThan(narrowSettings.x + narrowSettings.width - 1)
})

test('shows the header for actions alone, at its end', async ({ page, scenario }) => {
  await scenario('actions-only')
  const planner = page.locator('c2-week-planner')
  await expect(planner.locator('.header')).toBeVisible()
  await expect(planner.getByRole('heading')).toHaveCount(0)
  const add = (await page.getByRole('button', { name: 'Add event' }).boundingBox())!
  const host = (await planner.boundingBox())!
  expect(Math.abs(host.x + host.width - (add.x + add.width) - 13)).toBeLessThan(1)
  await expect(page.getByRole('region', { name: 'Week plan' })).toBeVisible()
})

test('has no header without a heading or the switch on a wide planner', async ({ page, scenario }) => {
  await scenario()
  await expect(page.locator('c2-week-planner').locator('.header')).toBeHidden()
  await expect(page.locator('c2-week-planner').getByRole('heading')).toHaveCount(0)
})

test.describe('dated week', () => {
  test('shows the dates of the week holding date, and today only in that week', async ({ page, scenario }) => {
    await scenario('dated')
    const planner = page.locator('c2-week-planner')
    await expect(planner.locator('.day-header').first()).toHaveText('Mon 28')
    await expect(planner.locator('.day-header').last()).toHaveText('Sun 4')
    await expect(planner.locator('.week-title')).toHaveText('Sep 28 – Oct 4, 2026')
    await expect(planner.getByRole('group', { name: 'Wednesday, September 30, today' })).toBeVisible()
    await expect(planner.locator('.day-header.today')).toHaveText('Wed 30')
    // A dated event shows in its own week only; weekday events repeat.
    await expect(page.getByRole('button', { name: 'Dentist 14:00–15:00, Thursday, October 1' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Trip/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Stand-up 08:30–09:00, Monday, September 28' })).toBeVisible()
  })

  test('pages through weeks and fires a non-bubbling week-change', async ({ page, scenario }) => {
    await scenario('dated')
    const planner = page.locator('c2-week-planner')
    const status = page.getByRole('status')
    await planner.getByRole('button', { name: 'Next week' }).click()
    await expect(status).toHaveText('week:2026-10-05..2026-10-11')
    await expect(status).toHaveAttribute('data-bubbles', 'false')
    await expect(planner).toHaveJSProperty('date', '2026-10-07')
    await expect(planner.locator('.week-title')).toHaveText('Oct 5 – 11, 2026')
    await expect(page.getByRole('button', { name: /^Trip/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Dentist/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Stand-up/ })).toBeVisible()
    await expect(planner.locator('.day.today')).toHaveCount(0)
    await expect(planner.locator('.now')).toHaveCount(0)

    await planner.getByRole('button', { name: 'Previous week' }).click()
    await planner.getByRole('button', { name: 'Previous week' }).click()
    await expect(status).toHaveText('week:2026-09-21..2026-09-27')

    await planner.getByRole('button', { name: 'Today' }).click()
    await expect(status).toHaveText('week:2026-09-28..2026-10-04')
    await expect(planner.locator('.day.today')).toHaveCount(1)
    // Already on this week: no event.
    await page.evaluate(() => (document.querySelector('output')!.value = ''))
    await planner.getByRole('button', { name: 'Today' }).click()
    await expect(status).toHaveText('')
  })

  test('starts the week on week-start', async ({ page, scenario }) => {
    await scenario('dated-sunday')
    const planner = page.locator('c2-week-planner')
    await expect(planner.locator('.day-header').first()).toHaveText('Sun 27')
    await planner.getByRole('button', { name: 'Next week' }).click()
    await expect(page.getByRole('status')).toHaveText('week:2026-10-04..2026-10-10')
  })

  test('speaks the language set in locale', async ({ page, scenario }) => {
    await scenario('dated-french')
    const planner = page.locator('c2-week-planner')
    await expect(planner.locator('.day-header').first()).toHaveText('lun. 28')
    await expect(planner.getByRole('button', { name: 'Semaine suivante' })).toBeVisible()
    await expect(planner.getByRole('button', { name: 'Aujourd’hui' })).toBeVisible()
  })

  test('opens a narrow strip on today', async ({ page, scenario }) => {
    await scenario('dated-narrow')
    await expect(page.locator('c2-week-planner').getByRole('group', { name: 'Wednesday, September 30, today' })).toBeInViewport({ ratio: 1 })
  })

  test('pages a narrow strip with one pair of arrows, crossing into the next and previous weeks', async ({ page, scenario }) => {
    const warnings: string[] = []
    page.on('console', (message) => {
      if (message.text().includes('scheduled an update')) warnings.push(message.text())
    })
    await scenario('dated-narrow')
    const planner = page.locator('c2-week-planner')
    const status = page.getByRole('status')
    // The typical week's day arrows are not shown next to the week arrows.
    await expect(planner.locator('.nav:not(.today-button)')).toHaveCount(2)

    // Opens on Wednesday 30: Thursday to Sunday are a page each, then the arrow steps into the next week.
    for (const day of ['Thursday, October 1', 'Friday, October 2', 'Saturday, October 3', 'Sunday, October 4']) {
      await planner.getByRole('button', { name: 'Next days' }).click()
      await expect(planner.getByRole('group', { name: day })).toBeInViewport({ ratio: 1 })
    }
    await expect(status).toHaveText('')
    await planner.getByRole('button', { name: 'Next week' }).click()
    await expect(status).toHaveText('week:2026-10-05..2026-10-11')
    await expect(planner.getByRole('group', { name: 'Monday, October 5' })).toBeInViewport({ ratio: 1 })

    // Back across the edge: the previous week opens on its last day.
    await planner.getByRole('button', { name: 'Previous week' }).click()
    await expect(status).toHaveText('week:2026-09-28..2026-10-04')
    await expect(planner.getByRole('group', { name: /^Sunday, October 4/ })).toBeInViewport({ ratio: 1 })
    await expect(planner.getByRole('button', { name: 'Previous days' })).toBeVisible()
    // The arrows' edges are read after the strip moved, not from inside the update that moved it.
    expect(warnings).toEqual([])
  })

  test('has no axe violations', async ({ page, scenario }) => {
    await scenario('editable-dated')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(results.violations).toEqual([])
  })
})

test('keeps the typical week without dates, and leaves dated events out of it', async ({ page, scenario }) => {
  await scenario('dateless-with-dates')
  const planner = page.locator('c2-week-planner')
  await expect(planner.locator('.day-header').first()).toHaveText('Mon')
  await expect(planner.getByRole('button', { name: 'Next week' })).toHaveCount(0)
  await expect(planner.locator('.week-title')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Dentist/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Stand-up 08:30–09:00, Monday' })).toBeVisible()
  // Not editable: no add buttons, and a click on the grid does nothing.
  await expect(planner.locator('.add')).toHaveCount(0)
  await planner.getByRole('group', { name: 'Monday' }).click({ position: { x: 40, y: 200 } })
  await expect(page.getByRole('status')).toHaveText('')
})

test.describe('editable', () => {
  /** A point in a day column, `minutes` after midnight; the scale starts at 8:00, 48px an hour. */
  async function pointAt(page: Page, day: string, minutes: number) {
    const box = (await page.locator('c2-week-planner').getByRole('group', { name: day, exact: true }).boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + ((minutes - 8 * 60) / 60) * 48 }
  }

  test('fires slot-click for an empty spot, snapped down', async ({ page, scenario }) => {
    await scenario('editable-dated')
    const point = await pointAt(page, 'Monday, September 28', 13 * 60 + 25)
    await page.mouse.click(point.x, point.y)
    await expect(page.getByRole('status')).toHaveText('slot:mon|2026-09-28|13:00-14:00')
    // A click on an event still opens it.
    await page.getByRole('button', { name: /^Workshop/ }).click()
    await expect(page.getByRole('status')).toHaveText('click:workshop')
  })

  test('snaps to snap-minutes, and leaves the date out in a typical week', async ({ page, scenario }) => {
    await scenario('editable-snap')
    const point = await pointAt(page, 'Monday, September 28', 13 * 60 + 25)
    await page.mouse.click(point.x, point.y)
    await expect(page.getByRole('status')).toHaveText('slot:mon|2026-09-28|13:15-14:15')

    await scenario('editable-dateless')
    const dateless = await pointAt(page, 'Friday', 17 * 60 + 40)
    await page.mouse.click(dateless.x, dateless.y)
    await expect(page.getByRole('status')).toHaveText('slot:fri||17:30-18:30')
  })

  test('adds from the keyboard at the first free hour of a day', async ({ page, scenario }) => {
    await scenario('editable-dated')
    // Stand-up takes 8:30–9:00, so Monday's first free hour starts at 9:00.
    const add = page.getByRole('button', { name: 'New event, Monday, September 28 09:00–10:00' })
    await expect(add).toHaveCSS('opacity', '0')
    await add.focus()
    await expect(add).toHaveCSS('opacity', '1')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status')).toHaveText('slot:mon|2026-09-28|09:00-10:00')
    await expect(page.getByRole('button', { name: 'New event, Tuesday, September 29 08:00–09:00' })).toHaveCount(1)
  })

  test('drags an event to another day and time', async ({ page, scenario }) => {
    await scenario('editable-dated')
    const workshop = page.getByRole('button', { name: /^Workshop/ })
    const box = (await workshop.boundingBox())!
    const wednesday = (await page.locator('c2-week-planner').getByRole('group', { name: 'Wednesday, September 30, today' }).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + 10)
    await page.mouse.down()
    // An hour and a half down, one day to the right.
    await page.mouse.move(wednesday.x + wednesday.width / 2, box.y + 10 + 1.5 * 48, { steps: 6 })
    const preview = page.locator('c2-week-planner').locator('.preview')
    await expect(preview).toHaveCount(1)
    await expect(preview).toContainText('11:30–13:30')
    await expect(workshop).toHaveCSS('opacity', '0.4')
    await page.mouse.up()
    await expect(page.getByRole('status')).toHaveText('change:workshop:{"start":"11:30","end":"13:30","day":"wed"}')
    await expect(preview).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Workshop 11:30–13:30, Wednesday, September 30' })).toBeVisible()
  })

  test('drags a dated event to another date', async ({ page, scenario }) => {
    await scenario('editable-dated')
    const box = (await page.getByRole('button', { name: /^Dentist/ }).boundingBox())!
    const friday = (await page.locator('c2-week-planner').getByRole('group', { name: 'Friday, October 2' }).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + 10)
    await page.mouse.down()
    await page.mouse.move(friday.x + friday.width / 2, box.y + 10 - 48, { steps: 6 })
    await page.mouse.up()
    await expect(page.getByRole('status')).toHaveText('change:dentist:{"start":"13:00","end":"14:00","date":"2026-10-02"}')
  })

  test('resizes an event from its bottom edge', async ({ page, scenario }) => {
    await scenario('editable-dated')
    const box = (await page.getByRole('button', { name: /^Workshop/ }).boundingBox())!
    // Left of Review, which overlaps Workshop's end and steps in by a quarter of the column.
    const edge = { x: box.x + 8, y: box.y + box.height - 2 }
    await page.mouse.move(edge.x, edge.y)
    await page.mouse.down()
    await page.mouse.move(edge.x + 120, edge.y + 48, { steps: 6 })
    await expect(page.locator('c2-week-planner').locator('.preview')).toContainText('10:00–13:00')
    await page.mouse.up()
    // The day stays: only the end moves.
    await expect(page.getByRole('status')).toHaveText('change:workshop:{"start":"10:00","end":"13:00","day":"tue"}')
  })

  test('cancels a drag with Escape, and a press that does not move is a click', async ({ page, scenario }) => {
    await scenario('editable-dated')
    const workshop = page.getByRole('button', { name: /^Workshop/ })
    const box = (await workshop.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + 10)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + 10 + 96, { steps: 4 })
    await expect(page.locator('c2-week-planner').locator('.preview')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(page.locator('c2-week-planner').locator('.preview')).toHaveCount(0)
    await page.mouse.up()
    await expect(page.getByRole('status')).toHaveText('')
    await expect(page.getByRole('button', { name: 'Workshop 10:00–12:00, Tuesday, September 29' })).toBeVisible()

    // Under the threshold: a click.
    await page.mouse.move(box.x + box.width / 2, box.y + 10)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 2, box.y + 11)
    await page.mouse.up()
    await expect(page.getByRole('status')).toHaveText('click:workshop')
  })

  test('moves and resizes the focused event from the keyboard', async ({ page, scenario }) => {
    await scenario('editable-dated')
    const status = page.getByRole('status')
    await page.getByRole('button', { name: /^Workshop/ }).focus()
    await page.keyboard.press('Alt+ArrowDown')
    await expect(status).toHaveText('change:workshop:{"start":"10:30","end":"12:30","day":"tue"}')
    // The block keeps focus once the page has applied the change.
    await expect(page.getByRole('button', { name: 'Workshop 10:30–12:30, Tuesday, September 29' })).toBeFocused()
    await page.keyboard.press('Alt+ArrowRight')
    await expect(status).toHaveText('change:workshop:{"start":"10:30","end":"12:30","day":"wed"}')
    await expect(page.getByRole('button', { name: /^Workshop \d\d:\d\d–\d\d:\d\d, Wednesday/ })).toBeFocused()
    await page.keyboard.press('Alt+Shift+ArrowUp')
    await expect(status).toHaveText('change:workshop:{"start":"10:30","end":"12:00","day":"wed"}')
    await page.keyboard.press('Alt+Shift+ArrowDown')
    await expect(status).toHaveText('change:workshop:{"start":"10:30","end":"12:30","day":"wed"}')

    await page.getByRole('button', { name: /^Dentist/ }).focus()
    await page.keyboard.press('Alt+ArrowLeft')
    await expect(status).toHaveText('change:dentist:{"start":"14:00","end":"15:00","date":"2026-09-30"}')
    await expect(page.getByRole('button', { name: /^Dentist \d\d:\d\d–\d\d:\d\d, Wednesday/ })).toBeFocused()
  })

  test('wraps a weekday event around the week from the keyboard', async ({ page, scenario }) => {
    await scenario('editable-dateless')
    await page.getByRole('button', { name: /^Stand-up/ }).focus()
    await page.keyboard.press('Alt+ArrowLeft')
    await expect(page.getByRole('status')).toHaveText('change:standup:{"start":"08:30","end":"09:00","day":"sun"}')
  })

  test('ignores the edit keys without editable', async ({ page, scenario }) => {
    await scenario('dated')
    await page.getByRole('button', { name: /^Workshop/ }).focus()
    await page.keyboard.press('Alt+ArrowDown')
    await expect(page.getByRole('status')).toHaveText('')
  })
})

test('without a locale it follows the nearest lang and redraws when it changes', async ({ page, scenario }) => {
  await scenario('lang')
  const lang = page.locator('main[lang]')
  const firstDay = page.locator('c2-week-planner').locator('.day-header').first()
  await expect(page.getByRole('region', { name: 'Planning de la semaine', exact: true })).toBeVisible()
  await expect(firstDay).toHaveText('lun.')
  await lang.evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(page.getByRole('region', { name: 'Kế hoạch tuần', exact: true })).toBeVisible()
  // A language the planner has no words for falls back to English; Intl still speaks it.
  await lang.evaluate((el) => el.setAttribute('lang', 'ja'))
  await expect(page.getByRole('region', { name: 'Week plan', exact: true })).toBeVisible()
  // An explicit locale wins over lang.
  await page.locator('c2-week-planner').evaluate((el) => el.setAttribute('locale', 'fr'))
  await expect(page.getByRole('region', { name: 'Planning de la semaine', exact: true })).toBeVisible()
  await lang.evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(page.getByRole('region', { name: 'Planning de la semaine', exact: true })).toBeVisible()
})

test('the day arrows hide through their parts, and the header with them when it holds nothing else', async ({ page, scenario }) => {
  await scenario('narrow')
  const planner = page.locator('c2-week-planner')
  const previous = planner.locator('[part="previous-button"]')
  const next = planner.locator('[part="next-button"]')
  await expect(previous).toBeVisible()
  await expect(next).toBeVisible()
  const frame = planner.locator('.frame')
  const top = (await frame.boundingBox())!.y
  const nextX = (await next.boundingBox())!.x

  await page.addStyleTag({ content: `c2-week-planner::part(previous-button) { display: none }` })
  await expect(previous).toBeHidden()
  // The remaining arrow stays at the end of the header.
  expect((await next.boundingBox())!.x).toBeCloseTo(nextX, 0)
  await page.addStyleTag({ content: `c2-week-planner::part(navigation), c2-week-planner::part(header) { display: none }` })
  await expect(next).toBeHidden()
  await expect(planner.locator('[part="header"]')).toBeHidden()
  // Neither the arrows' row nor its margin stays above the grid.
  const plannerBox = (await planner.locator('.body').boundingBox())!
  expect((await frame.boundingBox())!.y).toBeLessThan(top - 20)
  expect((await frame.boundingBox())!.y).toBeCloseTo(plannerBox.y, 0)
})

test('the week arrows and Today hide through their parts; the now line and its dot hide through a part and a variable', async ({ page, scenario }) => {
  await scenario('dated')
  const planner = page.locator('c2-week-planner')
  const navigation = planner.locator('[part="navigation"]')
  const today = planner.locator('[part="today-button"]')
  const now = planner.locator('[part="now"]')
  for (const name of ['previous-button', 'today-button', 'next-button']) await expect(planner.locator(`[part="${name}"]`)).toBeVisible()
  await expect(now).toHaveCount(1)
  const dot = () => now.evaluate((element) => getComputedStyle(element, '::before').display)
  expect(await dot()).toBe('block')
  const width = (await navigation.boundingBox())!.width
  const todayWidth = (await today.boundingBox())!.width
  const title = planner.locator('.week-title')
  const titleWidth = (await title.boundingBox())!.width

  await page.addStyleTag({ content: `c2-week-planner { --c2-week-planner__now-dot--display: none } c2-week-planner::part(today-button) { display: none }` })
  await expect(today).toBeHidden()
  expect(await dot()).toBe('none')
  await expect(now).toBeVisible()
  // The two arrows close up: the Today button and one 2px gap are gone.
  expect((await navigation.boundingBox())!.width).toBeCloseTo(width - todayWidth - 2, 0)

  await page.addStyleTag({ content: `c2-week-planner::part(navigation), c2-week-planner::part(now) { display: none }` })
  await expect(navigation).toBeHidden()
  await expect(now).toBeHidden()
  // The week title takes the arrows' place.
  expect((await title.boundingBox())!.width).toBeGreaterThan(titleWidth + width - 1)
})

test('renderEvent draws the content of each block; the planner keeps the block and its name', async ({ page, scenario }) => {
  await scenario('every-week')
  await page
    .locator('c2-week-planner')
    .evaluate((planner: HTMLElement & { renderEvent?: (context: { event: { title: string }; start: string; end: string }) => Node }) => {
      planner.renderEvent = ({ event, start, end }) => {
        const content = document.createElement('span')
        content.className = 'custom'
        content.textContent = `${event.title} ${start}–${end} · Frozen`
        return content
      }
    })
  const block = page.getByRole('button', { name: 'Workshop 10:00–12:00, Tuesday' })
  await expect(block.locator('.custom')).toHaveText('Workshop 10:00–12:00 · Frozen')
  await expect(block.locator('.event-title')).toHaveCount(0)
  await expect(block).toHaveAttribute('part', 'event')
})

test('a short event keeps a line of its own, beside the event right after it', async ({ page, scenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('scheduled an update')) warnings.push(message.text())
  })
  await scenario('every-week')
  const planner = page.locator('c2-week-planner')
  const show = (events: [title: string, day: string, start: string, end: string][]) =>
    planner.evaluate(
      (element, list) =>
        ((element as HTMLElement & { events: unknown[] }).events = list.map(([title, day, start, end], index) => ({
          id: String(index),
          title,
          day,
          start,
          end,
        }))),
      events,
    )
  const box = async (title: string) => (await planner.locator('.event', { hasText: title }).boundingBox())!
  /** Whether no event covers the first line of one drawn before it (named in the order they start). */
  const readable = async (...titles: string[]) => {
    const boxes = await Promise.all(titles.map(box))
    return boxes.every((a, index) => boxes.slice(index + 1).every((b) => b.x >= a.x + a.width || b.x + b.width <= a.x || b.y >= a.y + 14.9))
  }
  await show([
    ['Stand-up', 'mon', '09:00', '09:15'],
    ['Triage', 'mon', '09:15', '10:15'],
    ['Daily', 'tue', '09:00', '09:15'],
    ['Sync', 'tue', '09:15', '09:30'],
    ['Design', 'tue', '09:30', '11:00'],
    ['Half', 'wed', '09:00', '09:30'],
    ['After', 'wed', '09:30', '10:30'],
  ])
  await expect.poll(() => readable('Stand-up', 'Triage')).toBe(true)
  expect(await readable('Daily', 'Sync', 'Design')).toBe(true)
  expect((await box('Stand-up')).height).toBeCloseTo(17.6, 0)
  expect((await box('Triage')).width).toBeCloseTo((await box('Stand-up')).width, 0)
  // Half an hour is long enough at 48px an hour: the next event keeps the whole column...
  expect((await box('After')).x).toBe((await box('Half')).x)
  // ... and not at 28px, where the tails of its letters would be covered.
  await planner.evaluate((element) => element.style.setProperty('--c2-week-planner__hour--height', '28px'))
  await expect.poll(() => readable('Half', 'After')).toBe(true)
  await expect.poll(async () => (await box('After')).x > (await box('Half')).x).toBe(true)
  // Two that share the width leave the rest of the day as it is.
  await planner.evaluate((element) => element.style.setProperty('--c2-week-planner__hour--height', '48px'))
  await show([
    ['On call', 'mon', '08:00', '18:00'],
    ['Stand-up', 'mon', '09:00', '09:15'],
    ['Triage', 'mon', '09:15', '10:15'],
    ['Meeting', 'mon', '14:00', '15:00'],
  ])
  await expect.poll(() => readable('On call', 'Stand-up', 'Triage', 'Meeting')).toBe(true)
  const whole = (await box('On call')).width + 4
  await expect.poll(async () => (await box('Meeting')).width + 4).toBeCloseTo(whole * 0.75, 0)
  expect((await box('Stand-up')).width + 4).toBeCloseTo(whole * 0.375, 0)
  // A day of appointments of 20 minutes keeps the whole column, but for the two that are at the same time.
  await show([
    ['Ada', 'mon', '09:00', '09:20'],
    ['Ben', 'mon', '09:00', '09:20'],
    ['Cleo', 'mon', '09:20', '09:40'],
    ['Dan', 'mon', '09:40', '10:00'],
  ])
  await expect.poll(async () => (await box('Dan')).width + 4).toBeCloseTo(whole, 0)
  expect((await box('Cleo')).width + 4).toBeCloseTo(whole, 0)
  expect((await box('Ada')).width + 4).toBeCloseTo(whole / 2, 0)
  // Lessons whose titles fit at 24px an hour keep it too.
  await planner.evaluate((element) => element.style.setProperty('--c2-week-planner__hour--height', '24px'))
  await show([
    ['Maths', 'mon', '08:15', '09:00'],
    ['Biology', 'mon', '09:00', '09:45'],
    ['Music', 'mon', '09:45', '10:30'],
  ])
  await expect.poll(async () => new Set(await Promise.all(['Maths', 'Biology', 'Music'].map(async (title) => (await box(title)).width))).size).toBe(1)
  await expect.poll(async () => (await box('Biology')).x).toBe((await box('Maths')).x)
  // The hour height is measured after an update, not inside it.
  await planner.evaluate((element) => {
    element.style.setProperty('--c2-week-planner__hour--height', '40px')
    ;(element as HTMLElement & { events: unknown[] }).events = [{ id: 'a', title: 'Alone', day: 'mon', start: '09:00', end: '09:15' }]
  })
  await expect(planner.locator('.event')).toHaveCount(1)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(warnings).toEqual([])
})

test('a short event at the end of the day stays inside it', async ({ page, scenario }) => {
  await scenario('every-week')
  const planner = page.locator('c2-week-planner')
  await planner.evaluate((element) => {
    const last = (element as HTMLElement & { endHour: number }).endHour
    ;(element as HTMLElement & { events: unknown[] }).events = [{ id: 'last', title: 'Lock up', day: 'mon', start: `${last - 1}:50`, end: `${last}:00` }]
  })
  const fits = () =>
    planner.locator('.event').evaluate((event) => {
      const day = event.closest('.day')!.getBoundingClientRect()
      const box = event.getBoundingClientRect()
      return { height: Math.round(box.height), inside: box.bottom <= day.bottom + 0.5 }
    })
  await expect.poll(fits).toEqual({ height: 18, inside: true })
  // Nor does it cover the title of the one before, which it moves up to.
  await planner.evaluate((element) => {
    const last = (element as HTMLElement & { endHour: number }).endHour
    ;(element as HTMLElement & { events: unknown[] }).events = [
      { id: 'count', title: 'Count', day: 'mon', start: `${last - 1}:25`, end: `${last - 1}:40` },
      { id: 'last', title: 'Lock up', day: 'mon', start: `${last - 1}:50`, end: `${last}:00` },
    ]
  })
  await expect(planner.locator('.event')).toHaveCount(2)
  await expect
    .poll(async () => {
      const [count, last] = [(await planner.locator('.event').first().boundingBox())!, (await planner.locator('.event').last().boundingBox())!]
      return last.x >= count.x + count.width || last.y >= count.y + 13
    })
    .toBe(true)
})
