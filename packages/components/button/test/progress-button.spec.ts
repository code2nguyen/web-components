import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixture'

const render = (page: Page, html: string) =>
  page.locator('main').evaluate(async (main, markup) => {
    main.innerHTML = markup
    await (main.querySelector('c2-progress-button') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete
  }, html)

/** The share of the button that a part covers, once it stands still. */
const share = (button: Locator) =>
  button.evaluate(async (element) => {
    const fill = element.shadowRoot!.querySelector('[part=progress]')!
    await Promise.all(fill.getAnimations().map(({ finished }) => finished))
    const { width, height } = fill.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    return { width: Math.round((width / box.width) * 100), height, full: box.height }
  })

test('progress is a ring in place of the spinner, and only while running', async ({ page, scenario }) => {
  await scenario()
  await render(page, '<c2-progress-button progress="40">Upload</c2-progress-button>')
  const button = page.locator('c2-progress-button')
  await expect(button.locator('.arc')).toHaveCount(0)

  await button.evaluate((element: HTMLElement & { running: boolean }) => (element.running = true))
  await expect(button.locator('.arc')).toHaveAttribute('stroke-dashoffset', '60')
  // It says how far, so it does not turn.
  await expect(button.locator('.running-icon')).toHaveCSS('animation-name', 'none')

  await button.evaluate((element: HTMLElement & { progress?: number }) => (element.progress = 250))
  await expect(button.locator('.arc')).toHaveAttribute('stroke-dashoffset', '0')
  await button.evaluate((element) => element.removeAttribute('progress'))
  await button.evaluate((element: HTMLElement & { progress?: number }) => (element.progress = undefined))
  await expect(button.locator('.arc')).toHaveCount(0)
  await expect(button.locator('.running-icon')).toHaveCSS('animation-name', 'c2-button-spin')
})

test('the bar takes its height from a variable, and grows from the start of the line', async ({ page, scenario }) => {
  await scenario()
  await render(page, '<c2-progress-button running progress="25" style="--c2-button__container--width: 200px">Upload</c2-progress-button>')
  const button = page.locator('c2-progress-button')
  expect((await share(button)).height).toBe(0)

  await button.evaluate((element) => element.style.setProperty('--c2-button__progress--height', '100%'))
  const { width, height, full } = await share(button)
  expect(width).toBe(25)
  // Inside the border.
  expect(height).toBe(full - 2)

  await page.evaluate(() => (document.documentElement.dir = 'rtl'))
  const right = await button.evaluate(
    (element) => element.getBoundingClientRect().right - element.shadowRoot!.querySelector('[part=progress]')!.getBoundingClientRect().right,
  )
  expect(Math.round(right)).toBe(1)
})

for (const result of ['success', 'error'] as const)
  test(`the result ${result} has an icon and a colour of its own, and the button can be pressed again`, async ({ page, scenario }) => {
    await scenario()
    await render(
      page,
      `<c2-progress-button result="${result}" style="--c2-button__container__${result}--background-color: rgb(1, 2, 3); --c2-button__container__${result}--color: rgb(4, 5, 6)"><i slot="prefix-icon">p</i>Label</c2-progress-button>`,
    )
    const button = page.locator('c2-progress-button')
    const inner = button.getByRole('button', { name: 'Label', exact: true })
    await expect(button.locator('.result-icon svg')).toBeVisible()
    await expect(button.locator('i')).toBeHidden()
    await expect(inner).toHaveCSS('background-color', 'rgb(1, 2, 3)')
    await expect(inner).toHaveCSS('color', 'rgb(4, 5, 6)')

    await button.evaluate((element) => element.addEventListener('click', () => element.setAttribute('running', '')))
    await inner.click()
    // Running wins over the last result.
    await expect(button.locator('.running-icon')).toBeVisible()
    await expect(button.locator('.result-icon')).toHaveCount(0)
    await expect(inner).not.toHaveCSS('background-color', 'rgb(1, 2, 3)')
  })

test('a result without colours keeps those of the button, and takes an icon of the app', async ({ page, scenario }) => {
  await scenario()
  await render(
    page,
    '<c2-progress-button result="success" style="--c2-button__container--background-color: rgb(9, 9, 9)"><b slot="success-icon">ok</b><b slot="error-icon">no</b>Saved</c2-progress-button>',
  )
  await expect(page.locator('c2-progress-button button')).toHaveCSS('background-color', 'rgb(9, 9, 9)')
  await expect(page.getByText('ok')).toBeVisible()
  await expect(page.getByText('no', { exact: true })).toBeHidden()
})

test('has no accessibility violation with a progress and with a result', async ({ page, scenario }) => {
  await scenario()
  await render(
    page,
    '<c2-progress-button running progress="40">Uploading 40%</c2-progress-button><c2-progress-button result="success">Saved</c2-progress-button><c2-progress-button result="error">Try again</c2-progress-button>',
  )
  const { violations } = await new AxeBuilder({ page }).include('main').analyze()
  expect(violations).toEqual([])
})

test('a result without colours of its own keeps the hover and the pressed look', async ({ page, scenario }) => {
  await scenario()
  await render(
    page,
    `<c2-progress-button result="success" style="--c2-button__container__hover--background-color: rgb(1, 2, 3); --c2-button__container__hover--color: rgb(250, 251, 252);
      --c2-button__container__selected--background-color: rgb(4, 5, 6); --c2-button__container__selected--color: rgb(240, 241, 242)">Saved</c2-progress-button>`,
  )
  const button = page.getByRole('button', { name: 'Saved' })
  await button.hover()
  await expect(button).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await expect(button).toHaveCSS('color', 'rgb(250, 251, 252)')
  await page.locator('c2-progress-button').evaluate((element) => element.toggleAttribute('selected', true))
  await expect(button).toHaveCSS('background-color', 'rgb(4, 5, 6)')
  await expect(button).toHaveCSS('color', 'rgb(240, 241, 242)')
})

test('progress is not dimmed like a disabled button, so it can be read', async ({ page, scenario }) => {
  await scenario()
  await render(page, '<c2-progress-button running progress="40">Uploading 40%</c2-progress-button>')
  const button = page.getByRole('button', { name: 'Uploading 40%' })
  await expect(button).toHaveCSS('opacity', '1')
  await page.locator('c2-progress-button').evaluate((element) => element.removeAttribute('progress'))
  await expect(button).toHaveCSS('opacity', '0.38')
})

for (const [scheme, background, color] of [
  ['light', 'rgb(37, 99, 235)', 'rgb(255, 255, 255)'],
  ['dark', 'rgb(96, 165, 250)', 'rgb(23, 37, 84)'],
])
  test(`the label stays readable over the filled part, in ${scheme} colors`, async ({ page, scenario }) => {
    await scenario()
    await render(
      page,
      `<c2-progress-button running progress="100" style="--c2-button__progress--height: 100%; --c2-button__container--background-color: ${background}; --c2-button__container--color: ${color}">Upload</c2-progress-button>`,
    )
    const contrast = await page.locator('c2-progress-button').evaluate(
      (element, colors) => {
        const pixel = document.createElement('canvas').getContext('2d')!
        const luminance = () => {
          const [r, g, b] = [...pixel.getImageData(0, 0, 1, 1).data]
            .slice(0, 3)
            .map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4))
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const paint = (...layers: string[]) => {
          for (const layer of layers) {
            pixel.fillStyle = layer
            pixel.fillRect(0, 0, 1, 1)
          }
          return luminance()
        }
        const fill = getComputedStyle(element.shadowRoot!.querySelector('[part=progress]')!).backgroundColor
        const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
        const filled = paint(colors[0], fill)
        return { label: ratio(filled, paint(colors[1])), edge: ratio(filled, paint(colors[0])) }
      },
      [background, color] as const,
    )
    expect(contrast.label).toBeGreaterThan(4.5)
    // The end of the fill shows on the button.
    expect(contrast.edge).toBeGreaterThan(1.2)
  })

test('the fill is behind the label and the icons', async ({ page, scenario }) => {
  await scenario()
  await render(
    page,
    `<c2-progress-button running progress="100" style="--c2-button__progress--height: 100%; --c2-button__progress--background-color: rgb(0, 0, 255); --c2-button__container--background-color: rgb(255, 255, 255)">
      Upload<i slot="suffix-icon" style="display: block; width: 18px; height: 18px; background: rgb(255, 0, 0)"></i>
    </c2-progress-button>`,
  )
  const shot = await page.locator('c2-progress-button').screenshot()
  const seen = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, image.width, image.height).data
    const count = { red: 0, blue: 0 }
    for (let at = 0; at < pixels.length; at += 4) {
      if (pixels[at] > 250 && pixels[at + 1] < 5 && pixels[at + 2] < 5) count.red += 1
      if (pixels[at] < 5 && pixels[at + 1] < 5 && pixels[at + 2] > 250) count.blue += 1
    }
    return count
  }, shot.toString('base64'))
  expect(seen.red).toBeGreaterThan(200)
  expect(seen.blue).toBeGreaterThan(200)
})
