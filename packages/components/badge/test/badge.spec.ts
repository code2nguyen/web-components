import { test, expect, props, accessible } from '../../../../tests/component-fixture'

test('count caps at max and zero visibility follows show-zero', async ({ page, renderScenario }) => {
  await renderScenario('<c2-badge count="125" max="99"></c2-badge>')
  const host = page.locator('c2-badge')
  await expect(host.locator('[part="badge"]')).toHaveText('99+')
  await props(host, { count: 0 })
  await expect(host.locator('[part="badge"]')).toHaveCount(0)
  await props(host, { showZero: true })
  await expect(host.locator('[part="badge"]')).toHaveText('0')
  await accessible(page)
})
test('dot mode keeps the anchor visible without count text', async ({ page, renderScenario }) => {
  await renderScenario('<c2-badge dot count="0"><button slot="anchor">Inbox</button></c2-badge>')
  await expect(page.getByRole('button', { name: 'Inbox' })).toBeVisible()
  await expect(page.locator('[part="badge"]')).toBeVisible()
  await expect(page.locator('[part="badge"]')).toHaveText('')
})

test('anchor offsets move an anchored badge, and a circular anchor keeps its inset default until set', async ({ page, renderScenario }) => {
  await renderScenario('<c2-badge count="3"><span slot="anchor" style="display: inline-block; width: 80px; height: 80px">Avatar</span></c2-badge>')
  const host = page.locator('c2-badge')
  const anchor = page.locator('c2-badge [slot="anchor"]')
  const badge = page.locator('c2-badge .c2-badge')
  // The badge is centred on the corner: its centre sits at the anchor's top-right corner, moved inwards by the offsets.
  const centre = async () => {
    const [a, b] = [(await anchor.boundingBox())!, (await badge.boundingBox())!]
    return { x: Math.round(a.x + a.width - (b.x + b.width / 2)), y: Math.round(b.y + b.height / 2 - a.y) }
  }
  await expect.poll(centre).toEqual({ x: 0, y: 0 })
  await host.evaluate((element) => {
    element.style.setProperty('--c2-badge__anchor--offset-x', '10px')
    element.style.setProperty('--c2-badge__anchor--offset-y', '6px')
  })
  await expect.poll(centre).toEqual({ x: 10, y: 6 })

  await host.evaluate((element) => {
    element.style.removeProperty('--c2-badge__anchor--offset-x')
    element.style.removeProperty('--c2-badge__anchor--offset-y')
    element.setAttribute('overlap', 'circular')
  })
  // 14.6% of the 80px anchor.
  await expect.poll(centre).toEqual({ x: 12, y: 12 })
  await host.evaluate((element) => element.style.setProperty('--c2-badge__anchor--offset-x', '2px'))
  await expect.poll(centre).toEqual({ x: 2, y: 12 })
})

test('a dot has the text colour of its tone, and --c2-badge--background recolours one with a tone', async ({ page, renderScenario }) => {
  const tones = ['neutral', 'primary', 'success', 'warning', 'danger', 'info']
  await renderScenario(tones.map((tone) => `<c2-badge tone="${tone}">Text</c2-badge><c2-badge dot tone="${tone}"></c2-badge>`).join(''))
  for (const tone of tones) {
    const [label, dot] = [0, 1].map((at) => page.locator(`c2-badge[tone="${tone}"]`).nth(at).locator('[part="badge"]'))
    const colour = await label.evaluate((element) => getComputedStyle(element).color)
    await expect(dot).toHaveCSS('background-color', colour)
  }
  const success = page.locator('c2-badge[dot][tone="success"]')
  await success.evaluate((element: HTMLElement) => element.style.setProperty('--c2-badge--background', 'rgb(1, 2, 3)'))
  await expect(success.locator('[part="badge"]')).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  // A neutral dot has always kept its text colour, so an outlined look (`--c2-badge--background: transparent`) does not empty it.
  const neutral = page.locator('c2-badge[dot][tone="neutral"]')
  const before = await neutral.locator('[part="badge"]').evaluate((element) => getComputedStyle(element).backgroundColor)
  await neutral.evaluate((element: HTMLElement) => element.style.setProperty('--c2-badge--background', 'transparent'))
  await expect(neutral.locator('[part="badge"]')).toHaveCSS('background-color', before)
})
