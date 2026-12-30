import type { Page } from '@playwright/test'
import type { Flow } from '@c2n/flow'
import type { FlowPlayer } from '../src/flow-player'
import { test, expect, accessible } from '../../../../tests/component-fixture'

const NODES = [
  { id: 'web', label: 'Web' },
  { id: 'api', label: 'API' },
  { id: 'db', label: 'Database' },
]
const EDGES = [
  { source: 'web', target: 'api' },
  { source: 'api', target: 'db' },
]
const RUN = [
  { source: 'web', target: 'api', at: 0, duration: 1000, label: 'POST /orders', note: 'The customer pays.' },
  { source: 'api', target: 'db', at: 2000, duration: 1000, label: 'INSERT' },
  { source: 'db', target: 'api', at: 4000, duration: 1000, label: '1 row' },
]
const flow = (id = 'shop', recording: unknown = RUN) =>
  `<c2-flow id="${id}" aria-label="Shop" nodes='${JSON.stringify(NODES)}' edges='${JSON.stringify(EDGES)}' recording='${JSON.stringify(recording)}'></c2-flow>`
const PLAYER = '<c2-flow-player for="shop"></c2-flow-player>'

const button = (page: Page, name: string) => page.locator('c2-flow-player').getByRole('button', { name, exact: true })
const bar = (page: Page) => page.locator('c2-flow-player').getByRole('slider')
const time = (page: Page) =>
  page
    .locator('c2-flow')
    .first()
    .evaluate((element: Flow) => element.playback.time)
const step = (page: Page) => page.locator('c2-flow-player [part="step"]')

test('shows the first step at rest and passes an accessibility check', async ({ page, renderScenario }) => {
  await renderScenario(flow() + PLAYER)
  await expect(step(page)).toContainText('POST /orders')
  await expect(step(page)).toContainText('The customer pays.')
  await expect(page.locator('c2-flow-player [part="count"]')).toHaveText('1 / 3')
  await expect(page.locator('c2-flow-player')).toHaveHostAria('role', 'group')
  await expect(page.locator('c2-flow-player')).toHaveHostAria('aria-label', 'Playback')
  await expect(button(page, 'Previous step')).toHaveAttribute('aria-disabled', 'true')
  await accessible(page)
})

test('plays, pauses and follows the flow when the app drives it', async ({ page, renderScenario }) => {
  await renderScenario(flow() + PLAYER)
  await button(page, 'Play').click()
  await expect.poll(() => time(page)).toBeGreaterThan(100)
  await expect.poll(async () => Number(await bar(page).inputValue())).toBeGreaterThan(100)
  await button(page, 'Pause').click()
  await expect(button(page, 'Play')).toBeVisible()
  await page.locator('c2-flow').evaluate((element: Flow) => element.play())
  await expect(button(page, 'Pause')).toBeVisible()
  await page.locator('c2-flow').evaluate((element: Flow) => element.seek(4900))
  await expect(button(page, 'Play again')).toBeVisible()
  await expect(button(page, 'Next step')).toHaveAttribute('aria-disabled', 'true')
  await button(page, 'Play again').click()
  expect(await time(page)).toBeLessThan(2000)
})

test('goes step by step, to the middle of each message, and says where it is', async ({ page, renderScenario }) => {
  await renderScenario(flow() + PLAYER)
  await button(page, 'Next step').click()
  expect(await time(page)).toBe(2500)
  await expect(step(page)).toContainText('INSERT')
  await expect(page.locator('c2-flow .message-label')).toHaveText('INSERT')
  await expect(page.locator('[data-c2-live-region]')).toContainText('Step 2 of 3. INSERT. API to Database')
  await button(page, 'Next step').click()
  expect(await time(page)).toBe(4500)
  await button(page, 'Next step').click()
  expect(await time(page)).toBe(5000)
  await button(page, 'Previous step').click()
  expect(await time(page)).toBe(4500)
  await button(page, 'Previous step').click()
  expect(await time(page)).toBe(2500)
})

test('steps through messages that overlap, and shows those that leave together as one', async ({ page, renderScenario }) => {
  const run = [
    { source: 'web', target: 'api', at: 0, duration: 1000, label: 'one' },
    { source: 'api', target: 'db', at: 200, duration: 1000, label: 'two' },
    { source: 'web', target: 'api', at: 1500, duration: 1500, label: 'three' },
    { source: 'api', target: 'db', at: 1500, duration: 900, label: 'four' },
  ]
  await renderScenario(flow('shop', run) + PLAYER)
  const count = page.locator('c2-flow-player [part="count"]')
  await button(page, 'Next step').click()
  await expect(step(page)).toContainText('two')
  await button(page, 'Next step').click()
  await expect(count).toHaveText('3 / 3')
  await expect(step(page)).toContainText('three')
  await expect(step(page)).toContainText('four')
  await expect(page.locator('[data-c2-live-region]')).toContainText('Step 3 of 3. three. Web to API. four. API to Database')
  await button(page, 'Previous step').click()
  await expect(step(page)).toContainText('two')
  await button(page, 'Previous step').click()
  await expect(step(page)).toContainText('one')
  await button(page, 'Previous step').click()
  expect(await time(page)).toBe(0)
})

test('steps back from a last message that takes no time', async ({ page, renderScenario }) => {
  await renderScenario(flow('shop', [RUN[0], { source: 'api', target: 'db', at: 2000, duration: 0, label: 'instant' }]) + PLAYER)
  await bar(page).press('End')
  await button(page, 'Previous step').click()
  await expect(step(page)).toContainText('POST /orders')
})

test('an element from renderStep stays in place while its step plays', async ({ page, renderScenario }) => {
  await renderScenario(flow('shop', [{ ...RUN[0], duration: 60_000 }]) + PLAYER)
  await page.locator('c2-flow-player').evaluate((element: FlowPlayer) => {
    element.renderStep = () => Object.assign(document.createElement('button'), { textContent: 'Payload' })
  })
  const payload = await button(page, 'Payload').elementHandle()
  await button(page, 'Play').click()
  await expect.poll(() => time(page)).toBeGreaterThan(200)
  expect(await payload!.evaluate((element) => element.isConnected)).toBe(true)
})

test('the step button keeps the focus at the end of the run', async ({ page, renderScenario }) => {
  await renderScenario(flow('shop', RUN.slice(0, 1)) + PLAYER)
  await button(page, 'Next step').press('Enter')
  await expect(button(page, 'Play again')).toBeVisible()
  await expect(button(page, 'Next step')).toBeFocused()
})

test('speaks the language of the page', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${flow() + PLAYER}</div>`)
  await expect(page.locator('c2-flow-player')).toHaveHostAria('aria-label', 'Lecture')
  await button(page, 'Étape suivante').click()
  await expect(page.locator('c2-flow-player').getByRole('slider', { name: 'Position dans le parcours' })).toHaveAttribute('aria-valuetext', 'Étape 2 sur 3')
  await expect(page.locator('[data-c2-live-region]')).toContainText('Étape 2 sur 3. INSERT. API vers Database')
})

test('the seek bar takes the pointer and the keyboard', async ({ page, renderScenario }) => {
  await renderScenario(flow() + PLAYER)
  const box = (await bar(page).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  expect(Math.abs((await time(page)) - 2500)).toBeLessThan(60)
  await expect(bar(page)).toHaveAttribute('aria-valuetext', 'Step 2 of 3')
  await bar(page).focus()
  await page.keyboard.press('ArrowRight')
  expect(await time(page)).toBe(4500)
  await page.keyboard.press('ArrowLeft')
  expect(await time(page)).toBe(2500)
  await page.keyboard.press('End')
  expect(await time(page)).toBe(5000)
  await page.keyboard.press('Home')
  expect(await time(page)).toBe(0)
  await page.keyboard.press('Space')
  await expect(button(page, 'Pause')).toBeVisible()
})

test('the speed button goes through the speeds', async ({ page, renderScenario }) => {
  await renderScenario(flow() + PLAYER)
  await button(page, 'Speed 1×').click()
  await expect(button(page, 'Speed 2×')).toBeVisible()
  expect(await page.locator('c2-flow').evaluate((element: Flow) => element.playback.playbackRate)).toBe(2)
  await button(page, 'Speed 2×').click()
  await expect(button(page, 'Speed 0.5×')).toBeVisible()
})

test('waits for its flow, and lets go of one that leaves', async ({ page, renderScenario }) => {
  await renderScenario(PLAYER + flow('other'))
  await expect(button(page, 'Play')).toBeDisabled()
  await page.locator('c2-flow').evaluate((element) => (element.id = 'shop'))
  await expect(button(page, 'Play')).toBeEnabled()
  await page.locator('c2-flow').evaluate((element) => element.remove())
  await expect(button(page, 'Play')).toBeDisabled()
  await expect(step(page)).toHaveText('')
})

test('a new recording starts over', async ({ page, renderScenario }) => {
  await renderScenario(flow() + PLAYER)
  await button(page, 'Next step').click()
  await page.locator('c2-flow').evaluate((element: Flow) => (element.recording = [{ source: 'web', target: 'api', label: 'ping' }]))
  await expect(page.locator('c2-flow-player [part="count"]')).toHaveText('1 / 1')
  await expect(step(page)).toContainText('ping')
})

test('renderStep draws the text, and the actions zone takes the app’s own controls', async ({ page, renderScenario }) => {
  await renderScenario(flow() + '<c2-flow-player for="shop"><button slot="actions">Other run</button></c2-flow-player>')
  await page.locator('c2-flow-player').evaluate((element: FlowPlayer) => {
    element.renderStep = ({ step: { message }, source, total }) => `${source}: ${message.label} of ${total}`
  })
  await expect(step(page)).toHaveText('Web: POST /orders of 3')
  await expect(page.getByRole('button', { name: 'Other run' })).toBeVisible()
})

test('fills a flex row it is put in', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="display: flex; width: 600px">${PLAYER}</div>`)
  expect((await page.locator('c2-flow-player').boundingBox())!.width).toBe(600)
})

test('in a narrow place the seek bar has a row of its own', async ({ page, renderScenario }) => {
  await renderScenario(`${flow()}<div style="width: 300px">${PLAYER}</div>`)
  const play = (await button(page, 'Play').boundingBox())!
  const seek = (await bar(page).boundingBox())!
  expect(seek.y).toBeGreaterThanOrEqual(play.y + play.height)
  expect(seek.width).toBeGreaterThan(240)
})

test('plays the recording of an editor', async ({ page, renderScenario }) => {
  await renderScenario(flow().replaceAll('c2-flow', 'c2-flow-editor') + PLAYER)
  await expect(step(page)).toContainText('POST /orders')
  await button(page, 'Next step').click()
  await expect(step(page)).toContainText('INSERT')
  await expect.poll(() => page.locator('c2-flow-editor').evaluate((element: Flow) => element.playback.step)).toBe(1)
})
