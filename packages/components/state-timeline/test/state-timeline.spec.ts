import AxeBuilder from '@axe-core/playwright'
import type { Locator } from '@playwright/test'
import { expect as baseExpect } from '@playwright/test'
import { hostAria, leavesAfterPress } from '../../../../tests/component-fixture'
import { test, expect } from './fixture'

// Formatted times in names and the axis follow the browser's zone; pin it so they are the same on every machine.
test.use({ timezoneId: 'UTC' })

const segment = (subject: Locator, name: string | RegExp) => subject.getByRole('gridcell', { name })
const width = async (locator: Locator) => (await locator.boundingBox())!.width

test('draws one band per series, sized by time, with the baseline quiet and the exceptions labelled', async ({ page, scenario }) => {
  await scenario()
  const subject = page.locator('c2-state-timeline')
  baseExpect(await hostAria(subject, 'role')).toBe('grid')
  baseExpect(await hostAria(subject, 'aria-label')).toBe('Service status')
  await expect(subject.getByRole('row')).toHaveCount(3)
  await expect(subject.locator('.label-text')).toHaveText(['API', 'Database', 'Worker'])
  await expect(subject.getByRole('gridcell')).toHaveCount(8)

  // A segment without an end lasts until the next one starts; the last one runs to `end`.
  const degraded = segment(subject, 'API: Degraded, 8 Oct, 10:00 – 8 Oct, 10:30, 30 min')
  const recovered = segment(subject, 'API: Operational, 8 Oct, 10:30 – 8 Oct, 12:00, 1 h 30 min')
  await expect(degraded).toBeVisible()
  await expect(recovered).toBeVisible()
  baseExpect(Math.abs((await width(recovered)) / (await width(degraded)) - 3)).toBeLessThan(0.1)

  // Exceptions write their state; the baseline does not, and a null state is an empty "No data" stretch.
  await expect(degraded).toHaveText('Degraded')
  await expect(recovered).toHaveText('')
  await expect(segment(subject, /^Worker: No data, 8 Oct, 11:00/)).toBeVisible()
  await expect(subject.locator('[part="legend"] li')).toHaveText(['Operational', 'Degraded 30 min', 'Outage 30 min', 'No data 1 h'])
  await expect(subject.getByText('Service health')).toBeVisible()
  await expect(subject.locator('[part="tick"]').first()).toHaveText('09:00')
  await expect(subject.locator('[part="tick"]').last()).toHaveText('12:00')
  // Markers too close to share a line are stacked rather than overlapped.
  const markers = subject.locator('[part="marker"]')
  await expect(markers).toHaveText(['DB failover', 'Rollback'])
  const [failover, rollback] = [(await markers.nth(0).boundingBox())!, (await markers.nth(1).boundingBox())!]
  baseExpect(failover.x + failover.width <= rollback.x || failover.y + failover.height <= rollback.y || rollback.y + rollback.height <= failover.y).toBe(true)
})

test('its built-in text follows its language', async ({ page, scenario }) => {
  await scenario('lang')
  const subject = page.locator('c2-state-timeline')
  // Durations are written with the language's units too: "1 heure", a plural the translation picks.
  await expect(subject.getByRole('rowheader', { name: /^Worker\s*, actuellement Aucune donnée, 1 heure hors Operational$/ })).toBeVisible()
  await expect(subject.locator('[part="legend"] li').last()).toHaveText('Aucune donnée 1 heure')
  await expect(subject.locator('[role="gridcell"][aria-label^="Worker : Aucune donnée, "]').first()).toBeAttached()
})

test('formatDuration rounds before choosing its unit and writes digits in the language', async ({ page, scenario }) => {
  await scenario()
  // The module path goes in as an argument: the page's Vite server resolves it, not the spec's type-check.
  const written = await page.evaluate(async (module) => {
    const { formatDuration, englishDurationUnits } = await import(/* @vite-ignore */ module)
    return [
      formatDuration(999.6),
      formatDuration(5_400_000),
      // The unit below the largest is zero: what lies further down is too fine to write.
      formatDuration(3_630_000),
      formatDuration(3_600_000, 1000, englishDurationUnits, 'ar-EG'),
      // The two units are joined by the `pair` message, so a language can join them without a space.
      formatDuration(5_400_000, 1000, { ...englishDurationUnits, pair: (larger: string, smaller: string) => `${larger}${smaller}` }),
    ]
  }, '/packages/components/state-timeline/src/state-timeline.ts')
  baseExpect(written).toEqual(['1 s', '1 h 30 min', '1 h', '١ h', '1 h30 min'])
})

test('its accessible name follows a language change', async ({ page, scenario }) => {
  await scenario()
  const subject = page.locator('c2-state-timeline')
  await subject.evaluate((element) => element.removeAttribute('aria-label'))
  await expect.poll(() => hostAria(subject, 'aria-label')).toBe('State timeline')
  await subject.evaluate((element) => ((element as HTMLElement & { locale: string }).locale = 'fr'))
  await expect.poll(() => hostAria(subject, 'aria-label')).toBe("Chronologie d'états")
})

test('each band says what it is doing now and how long it spent outside the baseline', async ({ page, scenario }) => {
  await scenario()
  const subject = page.locator('c2-state-timeline')
  await expect(subject.locator('[part="summary"]')).toHaveText(['30 min', '30 min', '1 h'])
  await expect(subject.getByRole('rowheader', { name: /^API\s*, now Operational, 30 min outside Operational$/ })).toBeVisible()
  await expect(subject.getByRole('rowheader', { name: /^Worker\s*, now No data, 1 h outside Operational$/ })).toBeVisible()
})

test('moves between segments and bands with the arrow keys behind a single tab stop', async ({ page, scenario, tab }) => {
  await scenario()
  const subject = page.locator('c2-state-timeline')
  await page.locator('#before').focus()
  await tab()
  const first = segment(subject, /^API: Operational, 8 Oct, 09:00/)
  await expect(first).toBeFocused()
  await expect(first).toHaveCSS('outline-style', 'solid')

  await page.keyboard.press('ArrowRight')
  await expect(segment(subject, /^API: Degraded/)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(subject.getByRole('gridcell', { name: /^Database: / }).and(page.locator(':focus'))).toHaveCount(1)
  await page.keyboard.press('End')
  await expect(segment(subject, /^Database: Operational, 8 Oct, 10:45/)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(segment(subject, /^Worker: No data/)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(segment(subject, /^Worker: Operational/)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(segment(subject, /^API: Operational, 8 Oct, 09:00/)).toBeFocused()

  // The keyboard shows the tooltip of the focused segment.
  await expect(subject.locator('[part="tooltip"]')).toContainText('1 h')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('click:API:ok:0')
  await tab()
  await expect(page.locator('#after')).toBeFocused()
  await tab(true)
  await expect(segment(subject, /^API: Operational, 8 Oct, 09:00/)).toBeFocused()
})

test('hovering draws a time line and the tooltip lists every band at that moment', async ({ page, scenario }) => {
  await scenario()
  const subject = page.locator('c2-state-timeline')
  const tooltip = subject.locator('[part="tooltip"]')
  await expect(tooltip).toHaveCount(0)
  // 10:20, a third of the way into the outage, while the API is still degraded.
  const outage = segment(subject, /^Database: Outage/)
  const box = (await outage.boundingBox())!
  await outage.hover({ position: { x: box.width / 6, y: box.height / 2 } })
  await expect(subject.locator('[part="crosshair"]')).toBeVisible()
  await expect(tooltip).toBeVisible()
  await expect(tooltip.locator('.tooltip-name')).toHaveText(['API · Degraded', 'Database · Outage', 'Worker · Operational'])
  await expect(tooltip).toContainText('Database · Outage: 8 Oct, 10:15 – 8 Oct, 10:45, 30 min')
  await page.mouse.move(5, 5)
  await expect(tooltip).toHaveCount(0)
  await expect(subject.locator('[part="crosshair"]')).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('hover:Outage hover:none')
})

test('clicking a segment fires segment-click with the segment as given', async ({ page, scenario }) => {
  await scenario()
  await segment(page.locator('c2-state-timeline'), /^Database: Outage/).click()
  await expect(page.getByRole('status')).toContainText('click:Database:down:1')
})

test('without states or a range, it spans the data and colours each value on its own', async ({ page, scenario }) => {
  await scenario('auto')
  const subject = page.locator('c2-state-timeline')
  await expect(subject.getByRole('gridcell')).toHaveCount(3)
  await expect(subject.locator('[part="legend"] li')).toHaveText(['passed 13 min', 'failed 4 min'])
  // No baseline state, so no summary column.
  await expect(subject.locator('[part="summary"]')).toHaveCount(0)
  const [passed, failed] = await subject
    .locator('[part="legend"] .swatch')
    .evaluateAll((swatches) => swatches.map((swatch) => getComputedStyle(swatch).backgroundColor))
  baseExpect(passed).not.toBe(failed)
  const track = (await subject.locator('[part="track"]').boundingBox())!
  const first = (await segment(subject, /^Build: passed, 8 Oct, 09:00:00/).boundingBox())!
  const last = (await segment(subject, /^Build: passed, 8 Oct, 09:20:00/).boundingBox())!
  baseExpect(Math.abs(first.x - track.x)).toBeLessThan(2)
  baseExpect(Math.abs(last.x + last.width - (track.x + track.width))).toBeLessThan(2)
})

test('reads series and states from JSON attributes', async ({ page, scenario }) => {
  await scenario('attribute')
  const subject = page.locator('c2-state-timeline')
  await expect(segment(subject, /^Build: Failed/)).toBeVisible()
  await expect(subject.locator('[part="legend"] li')).toHaveText(['Failed 4 min', 'passed 13 min'])
})

test('shows the empty slot when there is no series', async ({ page, scenario }) => {
  await scenario('empty')
  const subject = page.locator('c2-state-timeline')
  await expect(subject.getByRole('gridcell')).toHaveCount(0)
  await expect(subject.getByText('Nothing reported yet')).toBeVisible()
})

test('renderTooltip replaces the tooltip contents', async ({ page, scenario }) => {
  await scenario('tooltip')
  const subject = page.locator('c2-state-timeline')
  await segment(subject, /^API: Degraded/).hover()
  await expect(subject.locator('[part="tooltip"] .custom')).toHaveText('API is Degraded; 3 rows')
})

test('has no detectable accessibility violations', async ({ page, scenario }) => {
  await scenario()
  const results = await new AxeBuilder({ page }).include('c2-state-timeline').analyze()
  baseExpect(results.violations).toEqual([])
})

test('each tone writes its label in its own colour, so a dark theme can flip some and keep the others', async ({ page, scenario }) => {
  await scenario()
  const subject = page.locator('c2-state-timeline')
  // A dark theme sets a dark segment colour for the fills that lighten; the warning fill stays deep, its label white.
  await subject.evaluate((el) => el.style.setProperty('--c2-state-timeline__segment--color', 'rgb(11, 26, 58)'))
  const degraded = segment(subject, /^API: Degraded/)
  await expect(degraded).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(segment(subject, /^Database: Outage/)).toHaveCSS('color', 'rgb(11, 26, 58)')
  await subject.evaluate((el) => el.style.setProperty('--c2-state-timeline__tone-warning__label--color', 'rgb(1, 2, 3)'))
  await expect(degraded).toHaveCSS('color', 'rgb(1, 2, 3)')
})

test('Tab and Shift+Tab leave a segment after a click on it', async ({ page, scenario, tab }) => {
  await scenario()
  const degraded = segment(page.locator('c2-state-timeline'), /API: Degraded/)
  await leavesAfterPress(degraded, degraded.locator('.segment-label'), tab)
})
