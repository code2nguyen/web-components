import { test, expect, accessible, props, watch } from '../../../../tests/component-fixture'
import type { Locator, Page } from '@playwright/test'

type Rule = Record<string, unknown>
type Api = {
  parseRRule(text: string): Rule | null
  formatRRule(rule: Rule): string
  parseCron(text: string): Rule | null
  formatCron(rule: Rule): string | null
}

const editor = (page: Page) => page.locator('c2-cron-editor')
const value = (locator: Locator) => locator.evaluate((element) => (element as HTMLElement & { value: string }).value)
const summary = (locator: Locator) => locator.locator('.summary')
const weekday = (locator: Locator, day: string) => locator.locator(`.weekday[data-day="${day}"]`)
const numberInput = (locator: Locator, part: string) => locator.locator(`c2-number-input[data-part="${part}"] input`)
const events = async (locator: Locator) => JSON.parse((await locator.getAttribute('data-events')) ?? '[]') as unknown[]

/** Opens one of the editor's selects and picks an option. */
async function choose(locator: Locator, part: string, option: string) {
  await locator.locator(`c2-select[data-part="${part}"]`).click()
  await locator.locator(`c2-select[data-part="${part}"] c2-list-item[value="${option}"]`).click()
}

test('parseCron and formatCron agree on the expressions the editor shows', async ({ page, renderScenario }) => {
  await renderScenario('')
  const results = await page.evaluate(() => {
    const api = (window as unknown as { recurrenceApi: Api }).recurrenceApi
    const expressions = ['*/15 * * * *', '30 9 * * 1-5', '0 9 1 */3 *', '0 0 25 12 *', '@weekly', '0 9 * * MON,FRI', '5 */4 * * *', '1 2 3 4 5', '0 */5 * * *']
    return {
      crons: expressions.map((text) => {
        const rule = api.parseCron(text)
        return rule ? [api.formatRRule(rule), api.formatCron(rule)] : null
      }),
      unreadable: api.parseCron('* * *'),
      rrules: [
        'FREQ=HOURLY;INTERVAL=6;BYMINUTE=15',
        'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE',
        'FREQ=WEEKLY;BYDAY=MO;COUNT=5',
        'FREQ=MONTHLY;BYDAY=3TU',
        'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1',
        'FREQ=DAILY;BYYEARDAY=4',
        'FREQ=HOURLY;BYHOUR=9;BYMINUTE=0',
      ].map((text) => api.formatCron(api.parseRRule(text)!)),
    }
  })
  expect(results.crons).toEqual([
    ['FREQ=MINUTELY;INTERVAL=15', '*/15 * * * *'],
    ['FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=9;BYMINUTE=30', '30 9 * * 1-5'],
    ['FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=1;BYHOUR=9;BYMINUTE=0', '0 9 1 */3 *'],
    ['FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=25;BYHOUR=0;BYMINUTE=0', '0 0 25 12 *'],
    ['FREQ=WEEKLY;BYDAY=SU;BYHOUR=0;BYMINUTE=0', '0 0 * * 0'],
    ['FREQ=WEEKLY;BYDAY=MO,FR;BYHOUR=9;BYMINUTE=0', '0 9 * * 1,5'],
    ['FREQ=HOURLY;INTERVAL=4;BYMINUTE=5', '5 */4 * * *'],
    null,
    // Every 5 hours does not divide the day: cron would restart at midnight.
    null,
  ])
  expect(results.unreadable).toBeNull()
  // An end, every 2 weeks, an nth weekday, the last day, a kept part and an hourly step narrowed to one hour.
  expect(results.rrules).toEqual(['15 */6 * * *', null, null, null, null, null, null])
})

test('reads and writes cron, offers only what cron can say, and shows the time row', async ({ page, renderScenario }) => {
  await renderScenario('<c2-cron-editor start="2026-11-11" value="30 9 * * 1-5"></c2-cron-editor>')
  await watch(editor(page), 'change')
  await expect(summary(editor(page))).toHaveText('Every weekday at 9:30 AM')
  await expect(editor(page).locator('c2-time-input')).toHaveJSProperty('value', '09:30')
  await expect(editor(page).locator('c2-select[data-part="end"]')).toHaveCount(0)
  await expect(editor(page).locator('c2-select[data-part="interval"]')).toHaveCount(0)
  await accessible(page)
  await weekday(editor(page), 'FR').click()
  expect(await value(editor(page))).toBe('30 9 * * 1-4')
  expect(await events(editor(page))).toHaveLength(1)
  expect(await editor(page).evaluate((element) => (element as HTMLElement & { toRRule(): string }).toRRule())).toBe(
    'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH;BYHOUR=9;BYMINUTE=30',
  )

  await choose(editor(page), 'frequency', 'minutely')
  expect(await value(editor(page))).toBe('* * * * *')
  await choose(editor(page), 'interval', '15')
  expect(await value(editor(page))).toBe('*/15 * * * *')
  await expect(editor(page).locator('c2-time-input')).toHaveCount(0)

  // A cron step counts from minute 0, not from the start's minute.
  await expect(editor(page).locator('.occurrence').first()).toHaveText('Wed, Nov 11, 2026, 12:00 AM')

  await choose(editor(page), 'frequency', 'hourly')
  await expect(numberInput(editor(page), 'minute')).toHaveValue('0')
  await numberInput(editor(page), 'minute').fill('45')
  expect(await value(editor(page))).toBe('45 * * * *')
  await expect(summary(editor(page))).toHaveText('Every hour at 45 minutes past the hour')

  await choose(editor(page), 'frequency', 'monthly')
  await expect(editor(page).locator('c2-select[data-part="mode"]')).toHaveCount(0)
  expect(await value(editor(page))).toMatch(/^\d+ \d+ 11 \* \*$/)
})

test('an empty value takes a weekly schedule at the start’s time; every frequency of cron is offered', async ({ page, renderScenario }) => {
  await renderScenario('<c2-cron-editor start="2026-11-11T08:15"></c2-cron-editor><c2-cron-editor id="fast" frequencies="minutely"></c2-cron-editor>')
  const first = editor(page).first()
  expect(await value(first)).toBe('15 8 * * 3')
  expect(await first.locator('c2-select[data-part="frequency"] c2-list-item').evaluateAll((items) => items.map((item) => item.getAttribute('value')))).toEqual([
    'minutely',
    'hourly',
    'daily',
    'weekly',
    'monthly',
    'yearly',
  ])
  expect(await value(page.locator('#fast'))).toBe('* * * * *')
})

test('clearing the time keeps it: cron always has one', async ({ page, renderScenario }) => {
  await renderScenario('<c2-cron-editor value="30 9 * * *"></c2-cron-editor>')
  await editor(page)
    .locator('c2-time-input')
    .evaluate((element: HTMLElement & { value: string }) => {
      element.value = ''
      element.dispatchEvent(new Event('change', { bubbles: true }))
    })
  expect(await value(editor(page))).toBe('30 9 * * *')
})

test('rule takes a rule cron can say, and ignores another; an outside value is read again', async ({ page, renderScenario }) => {
  await renderScenario('<c2-cron-editor value="30 9 * * *"></c2-cron-editor>')
  const set = (rule: Rule) => editor(page).evaluate((element, rule) => ((element as HTMLElement & { rule: Rule }).rule = rule), rule)
  await set({ freq: 'monthly', interval: 3, byMonthDay: 1, hour: 6, minute: 0 })
  expect(await value(editor(page))).toBe('0 6 1 */3 *')
  await set({ freq: 'weekly', interval: 2, byDay: ['MO'], hour: 6, minute: 0 })
  expect(await value(editor(page))).toBe('0 6 1 */3 *')
  await props(editor(page), { value: '@daily' })
  await expect(summary(editor(page))).toHaveText('Every day at 12:00 AM')
  // An expression it cannot show stays in `value` until the user edits the schedule.
  await props(editor(page), { value: '0 9 1,15 * *' })
  expect(await value(editor(page))).toBe('0 9 1,15 * *')
})

test('is a form field: value, required, reset, disabled and a name from its c2-form-field', async ({ page, renderScenario }) => {
  await renderScenario(
    '<form><c2-cron-editor name="schedule" required frequencies="none daily weekly" start="2026-11-11T07:00"></c2-cron-editor></form><button>After</button>',
  )
  const form = page.locator('form')
  const valid = () => form.evaluate((element) => (element as HTMLFormElement).checkValidity())
  const sent = () => form.evaluate((element) => new FormData(element as HTMLFormElement).get('schedule'))
  expect(await value(editor(page))).toBe('')
  expect(await valid()).toBe(false)
  await choose(editor(page), 'frequency', 'daily')
  expect(await valid()).toBe(true)
  expect(await sent()).toBe('0 7 * * *')
  await editor(page).evaluate((element) => element.setAttribute('disabled', ''))
  expect(await sent()).toBeNull()
  await editor(page).evaluate((element) => element.removeAttribute('disabled'))
  await form.evaluate((element) => (element as HTMLFormElement).reset())
  expect(await value(editor(page))).toBe('')
})

test('keeps its value when it is removed and put back', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-cron-editor name="schedule" value="30 9 * * 1-5" start="2026-11-11"></c2-cron-editor></form>')
  await weekday(editor(page), 'FR').click()
  await editor(page).evaluate((element) => {
    const parent = element.parentElement!
    element.remove()
    parent.append(element)
  })
  await weekday(editor(page), 'TH').click()
  expect(await page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('schedule'))).toBe('30 9 * * 1-3')
})

test('speaks the language of the nearest lang, from the messages of the recurrence editor', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-cron-editor value="0 9 * * 1,3"></c2-cron-editor></div>')
  await expect(editor(page).getByRole('group', { name: 'Récurrence' })).toBeVisible()
  await expect(weekday(editor(page), 'MO')).toHaveAccessibleName('lundi')
})
