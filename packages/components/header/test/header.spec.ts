import { test, expect } from './fixture'

// Cover the states and transitions that matter, with real pointer and keyboard input and observable results.
// See tests/README.md; `pnpm test` runs the suites of changed packages.
test('the default name of the landmark follows the language of the page', async ({ page, scenario }) => {
  await scenario('lang')
  await expect(page.getByRole('navigation', { name: 'Principale' })).toBeVisible()
})

test('renders a named navigation landmark and every shell slot', async ({ page, scenario }) => {
  await scenario()
  await expect(page.getByRole('navigation', { name: 'Product' })).toBeVisible()
  await expect(page.getByText('Northstar')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible()
})

test('supports sticky and blurred surface treatments', async ({ page, scenario }) => {
  await scenario('glass')
  await expect(page.locator('c2-header')).toHaveCSS('position', 'sticky')
  await expect(page.locator('[part="header"]')).toHaveCSS('backdrop-filter', 'blur(16px)')
  await expect(page.locator('[part="content"]')).toHaveCSS('max-width', '640px')
})

test('a sticky header reports when content scrolls beneath it and takes the stuck shadow', async ({ page, scenario }) => {
  await scenario('scroll')
  const header = page.locator('c2-header')
  const hasState = (state: string) => header.evaluate((el, name) => el.matches(`:state(${name})`), state)
  expect(await hasState('stuck')).toBe(false)

  await page.mouse.move(200, 300)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => hasState('stuck')).toBe(true)
  await expect(page.locator('#log')).toHaveAttribute('data-stuck', 'true')
  await expect(page.locator('[part="header"]')).toHaveCSS('box-shadow', 'rgba(0, 0, 0, 0.18) 0px 1px 3px 0px')
  expect(await hasState('retracted')).toBe(false)

  await page.mouse.wheel(0, -5000)
  await expect.poll(() => hasState('stuck')).toBe(false)
  await expect(page.locator('#log')).toHaveAttribute('data-stuck', 'false')
})

test('hide-on-scroll slides a sticky header away while scrolling down and back on the way up', async ({ page, scenario }) => {
  await scenario('hide')
  const header = page.locator('c2-header')
  const hasState = (state: string) => header.evaluate((el, name) => el.matches(`:state(${name})`), state)

  await page.mouse.move(200, 300)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => hasState('stuck')).toBe(true)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => hasState('retracted')).toBe(true)
  await expect(page.locator('#log')).toHaveAttribute('data-retracted', 'true')
  await expect(page.getByRole('button', { name: 'Sign in' })).not.toBeInViewport()

  await page.mouse.wheel(0, -60)
  await expect.poll(() => hasState('retracted')).toBe(false)
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeInViewport()
})

test('an empty slot leaves no gap beside the others', async ({ page, scenario }) => {
  await scenario()
  const room = () =>
    page.locator('c2-header').evaluate((header) => {
      const last = header.querySelector('[slot="actions"]')!.getBoundingClientRect()
      return header.getBoundingClientRect().right - last.right
    })
  expect(await room()).toBeGreaterThan(48)
  await page.locator('c2-header [slot="mobile-trigger"]').evaluate((trigger) => trigger.remove())
  // The padding of the header, and nothing else.
  await expect.poll(room).toBeCloseTo(24, 0)
  await page.locator('c2-header').evaluate((header) => header.insertAdjacentHTML('beforeend', '<button slot="mobile-trigger">Menu</button>'))
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible()
})

test('actions forwarded from the slot of another component show when they come late', async ({ page, scenario }) => {
  await scenario()
  await page.locator('main').evaluate((main) => {
    const around = document.createElement('div')
    around.id = 'around'
    around.attachShadow({ mode: 'open' }).innerHTML = '<c2-header><slot name="tools" slot="actions"></slot></c2-header>'
    main.append(around)
  })
  const actions = page.locator('#around c2-header [part="actions"]')
  await expect(actions).toBeHidden()
  await page.locator('#around').evaluate((around) => around.insertAdjacentHTML('beforeend', '<button slot="tools">Export</button>'))
  await expect(page.getByRole('button', { name: 'Export' })).toBeVisible()
  await page.locator('#around button').evaluate((button) => button.remove())
  await expect(actions).toBeHidden()
})

test('a navigation the application hides on a phone takes no room', async ({ page, scenario }) => {
  await scenario()
  const width = await page.locator('c2-header').evaluate((header: HTMLElement) => {
    header.style.width = '260px'
    header.innerHTML =
      '<b slot="brand" style="width: 90px">Northstar</b><a href="#a" style="display: none">Markets</a><button slot="actions" style="width: 70px">Sign in</button>'
    return header.offsetWidth
  })
  const right = () =>
    page.locator('c2-header').evaluate((header) => header.querySelector('button')!.getBoundingClientRect().right - header.getBoundingClientRect().left)
  await expect.poll(right).toBeLessThanOrEqual(width - 24)
})

test('without actions the menu button still sits at the end when the application hides the navigation', async ({ page, scenario }) => {
  await scenario()
  await page.locator('c2-header').evaluate((header: HTMLElement) => {
    header.style.width = '360px'
    header.innerHTML = '<b slot="brand">Acme</b><a href="#a">Docs</a><button slot="mobile-trigger">Menu</button>'
    const style = document.createElement('style')
    style.textContent = 'c2-header::part(navigation) { display: none }'
    document.head.append(style)
  })
  await expect(page.locator('c2-header [part="actions"]')).toBeHidden()
  const gap = () =>
    page.locator('c2-header').evaluate((header) => header.getBoundingClientRect().right - header.querySelector('button')!.getBoundingClientRect().right)
  await expect.poll(gap).toBeLessThanOrEqual(24)
  // Moved before the brand, both stay at the start.
  await page
    .locator('style')
    .last()
    .evaluate((style) => (style.textContent += 'c2-header::part(mobile-trigger) { order: -1 }'))
  const start = () =>
    page.locator('c2-header').evaluate((header) => header.querySelector('button')!.getBoundingClientRect().left - header.getBoundingClientRect().left)
  await expect.poll(start).toBeLessThanOrEqual(24)
})

test('without actions a navigation as wide as its links stays beside the brand', async ({ page, scenario }) => {
  await scenario()
  await page.locator('c2-header').evaluate((header: HTMLElement) => {
    header.style.width = '600px'
    header.innerHTML = '<b slot="brand">Acme</b><a href="#a">Docs</a>'
    const style = document.createElement('style')
    style.textContent = 'c2-header::part(navigation) { flex: none }'
    document.head.append(style)
  })
  const apart = () =>
    page
      .locator('c2-header')
      .evaluate((header) => header.querySelector('a')!.getBoundingClientRect().left - header.querySelector('b')!.getBoundingClientRect().right)
  await expect.poll(apart).toBeLessThanOrEqual(40)
})
