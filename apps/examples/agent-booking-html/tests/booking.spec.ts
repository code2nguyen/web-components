import { expect, test, type Page } from '@playwright/test'
import { accessible } from '../../../../tests/component-fixture'

const url = '/web-components/demo/agent-booking-html/?seed=2026-12-21'

type BookingTool = 'booking_get' | 'booking_select_session' | 'booking_set_contact' | 'booking_confirm'
interface BookingStatus {
  step: number
  service: string
  start: string
  services: { id: string }[]
  appointments: { start: string; available: boolean }[]
}

function call<T>(page: Page, native: boolean, name: BookingTool, input: object = {}): Promise<T> {
  return page.evaluate(
    async ({ native, name, input }) => {
      if (native) {
        const context = (
          document as Document & {
            modelContext: {
              getTools(): Promise<{ name: string }[]>
              executeTool(tool: { name: string }, input: unknown): Promise<unknown>
            }
          }
        ).modelContext
        const tool = (await context.getTools()).find((candidate) => candidate.name === name)
        if (!tool) throw new Error('Booking tool was not registered')
        const result = await context.executeTool(tool, input)
        return typeof result === 'string' ? JSON.parse(result) : result
      }
      return (window as Window & { bookingTools: Record<BookingTool, { execute(input: unknown): unknown }> }).bookingTools[name].execute(input)
    },
    { native, name, input },
  )
}

test('complete booking using application tools with validation and explicit approval', async ({ page }, testInfo) => {
  const native = testInfo.project.name === 'chrome-webmcp'
  await page.goto(url)
  await expect(page.locator('#agent-status')).toContainText('Agent access is off')
  expect(await page.evaluate(() => 'bookingTools' in window)).toBe(false)
  await page.getByText('Enable agent tools', { exact: true }).click()
  await expect(page.locator('#agent-status')).toContainText(native ? 'Browser tools: booking_get' : 'Direct agent access enabled')

  const status = () => call<BookingStatus>(page, native, 'booking_get')
  const initial = await status()
  expect(initial.step).toBe(0)
  expect(initial.services.map(({ id }) => id)).toEqual(['clarity', 'deep-dive', 'workshop'])
  const unavailable = initial.appointments.find((slot) => !slot.available)!
  const available = initial.appointments.find((slot) => slot.available && slot.start.startsWith('2026-12-22'))!
  expect(available).toBeTruthy()
  expect(await call(page, native, 'booking_select_session', { service: 'deep-dive', start: unavailable.start })).toMatchObject({
    ok: false,
    error: 'unavailable',
  })
  expect(await status()).toMatchObject({ step: 0, service: 'clarity', start: '' })
  expect(await call(page, native, 'booking_select_session', { service: 'deep-dive', start: available.start })).toMatchObject({ ok: true })
  await expect(page.locator('#summary-service')).toContainText('Design deep dive')
  await expect(page.locator('#summary-date')).toContainText('22 Dec')
  expect(await status()).toMatchObject({ step: 1, start: available.start })

  expect(await call(page, native, 'booking_confirm')).toMatchObject({ ok: false, error: 'invalid-contact' })
  await expect(page.locator('#step-confirmed')).toBeHidden()
  await expect(page.locator('#step-details')).toBeVisible()
  expect(await page.locator('#contact-form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(false)
  await expect(page.getByText('There are 2 problems with this form', { exact: true })).toBeVisible()
  expect(await call(page, native, 'booking_set_contact', { name: 'Alex Morgan', email: 'alex@example.test', project: 'A design review' })).toMatchObject({
    ok: true,
  })
  expect(await page.locator('#contact-form').evaluate((form: HTMLFormElement) => Object.fromEntries(new FormData(form)))).toEqual({
    name: 'Alex Morgan',
    email: 'alex@example.test',
    project: 'A design review',
  })
  await expect(page.getByText('There are 2 problems with this form', { exact: true })).toBeHidden()
  await expect(page.getByText('Fill in this field.', { exact: true })).toHaveCount(0)
  // Contact data belongs to the form. It is intentionally absent from the model-facing status tool.
  expect(JSON.stringify(await status())).not.toContain('alex@example.test')

  const denied = call(page, native, 'booking_confirm')
  await expect(page.getByText('Approve demo booking?')).toBeVisible()
  await page.locator('#agent-deny').click()
  expect(await denied).toMatchObject({ ok: false, error: 'denied' })
  await expect(page.locator('#step-confirmed')).toBeHidden()

  const approved = call(page, native, 'booking_confirm')
  await expect(page.getByText('Approve demo booking?')).toBeVisible()
  await page.locator('#agent-approve').click()
  expect(await approved).toMatchObject({ ok: true })
  await expect(page.locator('#step-confirmed')).toBeVisible()
  await expect(page.locator('#guest-name')).toHaveText('Alex')
  await expect(page.locator('#confirmed-service')).toHaveText('Design deep dive')
  await expect(page.locator('#confirmed-time')).toContainText('22 Dec')
  await page.getByText('Disable agent tools', { exact: true }).click()
  expect(await page.evaluate(() => 'bookingTools' in window)).toBe(false)
  if (native) {
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const context = (document as Document & { modelContext: { getTools(): Promise<{ name: string }[]> } }).modelContext
          return (await context.getTools()).filter((tool) => tool.name.startsWith('booking_')).length
        }),
      )
      .toBe(0)
  }
})

test('the ordinary booking UI works without enabling agent tools', async ({ page }) => {
  await page.goto(url)
  await expect(page.locator('#agent-status')).toContainText('Agent access is off')
  await page.locator('#slots').getByRole('option', { name: /11:00/ }).click()
  await page.locator('#continue').click()
  await expect(page.locator('#step-details')).toBeVisible()
  await page.locator('#full-name input').fill('Alex Morgan')
  await page.locator('#email input').fill('alex@example.test')
  await page.locator('#confirm-booking').click()
  await expect(page.locator('#step-confirmed')).toBeVisible()
  expect(await page.evaluate(() => 'bookingTools' in window)).toBe(false)
})

for (const theme of ['light', 'dark']) {
  test(`${theme} booking form and agent approval are accessible`, async ({ page }, testInfo) => {
    const native = testInfo.project.name === 'chrome-webmcp'
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(theme === 'dark' ? { width: 390, height: 844 } : { width: 1280, height: 900 })
    await page.goto(url + `&theme=${theme}`)
    await expect(page.locator('#slots').getByRole('option', { name: /11:00/ })).toBeVisible()
    await accessible(page)
    if (testInfo.project.name === 'chromium') await page.screenshot({ path: testInfo.outputPath('booking.png'), fullPage: true })
    await page.getByText('Enable agent tools', { exact: true }).click()
    await expect(page.locator('#agent-status')).toContainText(native ? 'Browser tools: booking_get' : 'Direct agent access enabled')
    const initial = await call<BookingStatus>(page, native, 'booking_get')
    const start = initial.appointments.find((slot) => slot.available)!.start
    await call(page, native, 'booking_select_session', { service: 'clarity', start })
    await call(page, native, 'booking_confirm')
    await expect(page.locator('#step-details')).toBeVisible()
    await accessible(page)
    await call(page, native, 'booking_set_contact', { name: 'Alex Morgan', email: 'alex@example.test', project: '' })
    const pending = call(page, native, 'booking_confirm')
    await expect(page.getByText('Approve demo booking?')).toBeVisible()
    await accessible(page)
    if (testInfo.project.name === 'chromium') await page.screenshot({ path: testInfo.outputPath('approval.png'), fullPage: true })
    await page.getByRole('button', { name: 'Cancel', exact: true }).press('Enter')
    expect(await pending).toMatchObject({ ok: false, error: 'denied' })
    await expect(page.locator('#step-details')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
