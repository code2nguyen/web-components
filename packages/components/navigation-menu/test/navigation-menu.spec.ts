import { test, expect, watch, accessible, slotPresenceMatrix } from '../../../../tests/component-fixture'

test('panel presence reconciles initially and after later mutations', async ({ page, renderScenario }) => {
  const item = page.locator('c2-navigation-menu-item')
  await slotPresenceMatrix(page, renderScenario, {
    markup:
      '<c2-navigation-menu><c2-navigation-menu-item label="Products" value="products"><div slot="panel" data-slot-presence-probe>Panel</div></c2-navigation-menu-item></c2-navigation-menu>',
    host: 'c2-navigation-menu-item',
    slot: 'panel',
    assertPresent: async (present) => expect.poll(() => item.evaluate((element) => (element as unknown as { hasPanel: boolean }).hasPanel)).toBe(present),
  })
})

test('consumer-owned navigation labels and conditional panel remain directly styleable', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-navigation-menu><button class="slot-probe" slot="mobile-trigger">Menu</button><c2-navigation-menu-item><span class="slot-probe">Products</span><span class="slot-probe" slot="prefix-icon">P</span><span class="slot-probe" slot="suffix-icon">S</span><section class="slot-probe" slot="panel">Panel</section></c2-navigation-menu-item><c2-navigation-menu-link><span class="slot-probe">Docs</span><span class="slot-probe" slot="description">Guide</span><span class="slot-probe" slot="prefix-icon">P</span><span class="slot-probe" slot="suffix-icon">S</span></c2-navigation-menu-link></c2-navigation-menu>',
  )
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)')))
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(Array(9).fill('rgb(1, 2, 3)'))
})

/** Two panels and two plain links. The delays are zeroed so the assertions are about behaviour, not timing. */
const bar = (attributes = 'open-delay="0" close-delay="0"') => `<c2-navigation-menu aria-label="Main" ${attributes}>
  <c2-navigation-menu-item value="products">
    Products
    <div class="grid" slot="panel">
      <c2-navigation-menu-link href="#analytics">Analytics<span slot="description">Realtime dashboards</span></c2-navigation-menu-link>
      <c2-navigation-menu-link href="#warehouse">Warehouse<span slot="description">Columnar storage</span></c2-navigation-menu-link>
    </div>
  </c2-navigation-menu-item>
  <c2-navigation-menu-item value="solutions">
    Solutions
    <div class="grid" slot="panel">
      <c2-navigation-menu-link href="#startups">Startups</c2-navigation-menu-link>
      <c2-navigation-menu-link href="#enterprise">Enterprise</c2-navigation-menu-link>
    </div>
  </c2-navigation-menu-item>
  <c2-navigation-menu-item value="docs" href="#docs">Docs</c2-navigation-menu-item>
  <c2-navigation-menu-item value="pricing" href="#pricing" current>Pricing</c2-navigation-menu-item>
</c2-navigation-menu>`

test('renders a navigation landmark of links and triggers', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  await expect(page.getByRole('list')).toBeVisible()
  const items = page.locator('c2-navigation-menu-item')
  await expect(items).toHaveCount(4)
  for (const item of await items.all()) await expect(item).toHaveHostAria('role', 'listitem')
  await expect(page.getByRole('button', { name: 'Products' })).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '#docs')
  await expect(page.getByRole('link', { name: 'Pricing' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('group', { name: 'Products' })).not.toBeVisible()
  await accessible(page)
})

test('hovering a trigger opens its panel and moving to the next one switches', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const host = page.locator('c2-navigation-menu')
  await watch(host, 'value-change')

  await page.getByRole('button', { name: 'Products' }).hover()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Products' })).toHaveAttribute('aria-expanded', 'true')
  await accessible(page)

  await page.getByRole('button', { name: 'Solutions' }).hover()
  await expect(page.getByRole('group', { name: 'Solutions' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Products' })).not.toBeVisible()
  await expect(host).toHaveJSProperty('value', 'solutions')
  await expect(host).toHaveAttribute('data-events', '[{"value":"products"},{"value":"solutions"}]')
})

test('the panel stays open while the pointer is inside it', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  await page.getByRole('button', { name: 'Products' }).hover()
  const panel = page.getByRole('group', { name: 'Products' })
  await expect(panel).toBeVisible()

  await page.getByRole('link', { name: 'Analytics Realtime dashboards' }).hover()
  await expect(panel).toBeVisible()
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('value', 'products')
})

test('leaving the bar closes the open panel', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  await page.getByRole('button', { name: 'Products' }).hover()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()

  // Out of the bar and out of the panel: the pointer is over the page itself.
  await page.mouse.move(820, 520)
  await expect(page.getByRole('group', { name: 'Products' })).not.toBeVisible()
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('value', '')
})

test('hovering a plain link closes the open panel', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  await page.getByRole('button', { name: 'Products' }).hover()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  await page.getByRole('link', { name: 'Docs' }).hover()
  await expect(page.getByRole('group', { name: 'Products' })).not.toBeVisible()
})

test('clicking the open trigger closes its panel, and hover leaves it shut until the pointer moves on', async ({ page, renderScenario }) => {
  // The default delays: the grace for a click right after a hover-open is measured against them.
  await renderScenario(bar(''))
  const trigger = page.getByRole('button', { name: 'Products' })
  const panel = page.getByRole('group', { name: 'Products' })

  await trigger.click()
  await expect(panel).toBeVisible()
  await trigger.click()
  await expect(panel).not.toBeVisible()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')

  // Off the trigger into the gap before the next item and back: hover does not reopen what the click closed. With the
  // delay zeroed, a reopen would land within a frame, so two frames later the panel must still be shut.
  const host = page.locator('c2-navigation-menu')
  await host.evaluate((element) => ((element as unknown as { openDelay: number }).openDelay = 0))
  const item = (await page.locator('c2-navigation-menu-item[value="products"]').boundingBox())!
  const middle = item.y + item.height / 2
  await page.mouse.move(item.x + item.width + 2, middle)
  await page.mouse.move(item.x + item.width / 2, middle)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(host).toHaveJSProperty('value', '')
  await expect(panel).not.toBeVisible()

  // Another item resets that: coming back opens the panel on hover again.
  await page.getByRole('button', { name: 'Solutions' }).hover()
  await expect(page.getByRole('group', { name: 'Solutions' })).toBeVisible()
  await trigger.hover()
  await expect(panel).toBeVisible()
})

test('a click that lands just after hover opened the panel keeps it open', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const trigger = page.getByRole('button', { name: 'Products' })
  const panel = page.getByRole('group', { name: 'Products' })

  // With no open delay the move opens the panel, and the click in the same motion must not close it.
  await trigger.click()
  await expect(panel).toBeVisible()
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('value', 'products')
  // The next deliberate click does.
  await trigger.click()
  await expect(panel).not.toBeVisible()
})

test('open-on="click" ignores hover and toggles on click', async ({ page, renderScenario }) => {
  await renderScenario(bar('open-on="click"'))
  const trigger = page.getByRole('button', { name: 'Products' })
  const panel = page.getByRole('group', { name: 'Products' })

  await trigger.hover()
  await expect(panel).not.toBeVisible()

  await trigger.click()
  await expect(panel).toBeVisible()
  await trigger.click()
  await expect(panel).not.toBeVisible()
})

test('clicking a link inside a panel closes the bar', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  await page.getByRole('button', { name: 'Products' }).click()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()

  await page.getByRole('link', { name: 'Warehouse Columnar storage' }).click()
  await expect(page).toHaveURL(/#warehouse$/)
  await expect(page.getByRole('group', { name: 'Products' })).not.toBeVisible()
})

test('a click outside dismisses the panel', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  await page.getByRole('button', { name: 'Products' }).click()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(page.getByRole('group', { name: 'Products' })).not.toBeVisible()
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('value', '')
})

test('the arrow keys walk the bar and open the panel on the focused trigger', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const products = page.getByRole('button', { name: 'Products' })
  await products.focus()

  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Solutions' })).toBeFocused()
  await page.keyboard.press('End')
  await expect(page.getByRole('link', { name: 'Pricing' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(products).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('link', { name: 'Pricing' })).toBeFocused()
  await page.keyboard.press('Home')
  await expect(products).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Analytics Realtime dashboards' })).toBeFocused()
})

test('arrowing along the bar while a panel is open keeps browsing panels', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  await page.getByRole('button', { name: 'Products' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()

  await page.getByRole('button', { name: 'Products' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('group', { name: 'Solutions' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Products' })).not.toBeVisible()

  // Moving on to a plain link closes the last panel instead of opening one.
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('link', { name: 'Docs' })).toBeFocused()
  await expect(page.getByRole('group', { name: 'Solutions' })).not.toBeVisible()
})

test('Escape closes the panel and returns focus to its trigger', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const trigger = page.getByRole('button', { name: 'Products' })
  await trigger.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('link', { name: 'Analytics Realtime dashboards' })).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('group', { name: 'Products' })).not.toBeVisible()
  await expect(trigger).toBeFocused()
})

test('Tab from an open trigger walks into the panel', async ({ page, renderScenario, tab }) => {
  await renderScenario(bar())
  const trigger = page.getByRole('button', { name: 'Products' })
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  await trigger.focus()

  await tab()
  await expect(page.getByRole('link', { name: 'Analytics Realtime dashboards' })).toBeFocused()
})

test('value opens a panel from code and reports every change', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const host = page.locator('c2-navigation-menu')
  await watch(host, 'value-change')

  await host.evaluate(async (element) => {
    const menu = element as unknown as { open: (value: string) => void; updateComplete: Promise<boolean> }
    menu.open('solutions')
    await menu.updateComplete
  })
  await expect(page.getByRole('group', { name: 'Solutions' })).toBeVisible()

  await host.evaluate(async (element) => {
    const menu = element as unknown as { close: () => void; updateComplete: Promise<boolean> }
    menu.close()
    await menu.updateComplete
  })
  await expect(page.getByRole('group', { name: 'Solutions' })).not.toBeVisible()
  await expect(host).toHaveAttribute('data-events', '[{"value":"solutions"},{"value":""}]')
})

test('an open trigger squares off against its panel and its indicator spans the full width', async ({ page, renderScenario }) => {
  await renderScenario(bar('open-on="click"'))
  const trigger = page.locator('c2-navigation-menu-item[value="products"]')
  const geometry = () =>
    trigger.evaluate((item) => {
      const control = item.shadowRoot!.querySelector('.trigger') as HTMLElement
      const indicator = item.shadowRoot!.querySelector('.indicator') as HTMLElement
      const style = getComputedStyle(control)
      return {
        sameWidth: Math.round(indicator.getBoundingClientRect().width) === Math.round(control.getBoundingClientRect().width),
        bottomLeft: style.borderBottomLeftRadius,
        bottomRight: style.borderBottomRightRadius,
        topLeft: style.borderTopLeftRadius,
      }
    })

  expect(await geometry()).toEqual({ sameWidth: true, bottomLeft: '6px', bottomRight: '6px', topLeft: '6px' })

  await page.getByRole('button', { name: 'Products' }).click()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  // Open: the bottom corners meet the panel, the top ones keep their radius.
  expect(await geometry()).toEqual({ sameWidth: true, bottomLeft: '0px', bottomRight: '0px', topLeft: '6px' })
})

test('a trigger marks itself while the current page is one of its panel rows', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main">
    <c2-navigation-menu-item value="products">
      Products
      <div class="grid" slot="panel">
        <c2-navigation-menu-link href="#analytics" current>Analytics</c2-navigation-menu-link>
        <c2-navigation-menu-link href="#warehouse">Warehouse</c2-navigation-menu-link>
      </div>
    </c2-navigation-menu-item>
    <c2-navigation-menu-item value="solutions">
      Solutions
      <div class="grid" slot="panel"><c2-navigation-menu-link href="#startups">Startups</c2-navigation-menu-link></div>
    </c2-navigation-menu-item>
    <c2-navigation-menu-item value="docs" href="#docs">Docs</c2-navigation-menu-item>
  </c2-navigation-menu>`)

  const products = page.locator('c2-navigation-menu-item[value="products"]')
  const solutions = page.locator('c2-navigation-menu-item[value="solutions"]')
  await expect(products).toHaveAttribute('current-group', '')
  await expect(solutions).not.toHaveAttribute('current-group', '')
  // The group is not the page: only the row keeps aria-current.
  await expect(page.getByRole('button', { name: 'Products' })).not.toHaveAttribute('aria-current', 'page')
  await accessible(page)

  // A route change moves `current` to a row of the other panel.
  await page.locator('c2-navigation-menu-link[href="#analytics"]').evaluate((link) => link.removeAttribute('current'))
  await page.locator('c2-navigation-menu-link[href="#startups"]').evaluate((link) => link.setAttribute('current', ''))
  await expect(products).not.toHaveAttribute('current-group', '')
  await expect(solutions).toHaveAttribute('current-group', '')
})

test('a plain aria-current row in a panel marks its trigger too', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main">
    <c2-navigation-menu-item value="products">
      Products
      <div class="grid" slot="panel"><a href="#analytics" aria-current="page">Analytics</a></div>
    </c2-navigation-menu-item>
  </c2-navigation-menu>`)
  await expect(page.locator('c2-navigation-menu-item[value="products"]')).toHaveAttribute('current-group', '')
})

test('a bar with nothing current marks no trigger', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  await expect(page.locator('c2-navigation-menu-item[current-group]')).toHaveCount(0)
})

test('auto-current follows the URL hash and marks the containing group', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" auto-current>
    <c2-navigation-menu-item value="products">
      Products
      <div class="grid" slot="panel">
        <c2-navigation-menu-link href="#analytics">Analytics</c2-navigation-menu-link>
        <c2-navigation-menu-link href="#warehouse">Warehouse</c2-navigation-menu-link>
      </div>
    </c2-navigation-menu-item>
    <c2-navigation-menu-item value="pricing" href="#pricing">Pricing</c2-navigation-menu-item>
  </c2-navigation-menu>`)

  // A page made only of section links starts on its first row.
  await expect(page.locator('c2-navigation-menu-link[href="#analytics"]')).toHaveAttribute('current', '')
  await expect(page.locator('c2-navigation-menu-item[value="products"]')).toHaveAttribute('current-group', '')

  await page.evaluate(() => {
    window.location.hash = '#warehouse'
  })
  await expect(page.locator('c2-navigation-menu-link[href="#analytics"]')).not.toHaveAttribute('current', '')
  await expect(page.locator('c2-navigation-menu-link[href="#warehouse"]')).toHaveAttribute('current', '')

  await page.evaluate(() => {
    window.location.hash = '#pricing'
  })
  await expect(page.locator('c2-navigation-menu-item[value="pricing"]')).toHaveAttribute('current', '')
  await expect(page.locator('c2-navigation-menu-item[value="products"]')).not.toHaveAttribute('current-group', '')
})

test('current-url supports router-controlled navigation and disabling auto-current restores authored state', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" auto-current current-url="#warehouse">
    <c2-navigation-menu-item value="products">
      Products
      <div class="grid" slot="panel">
        <c2-navigation-menu-link href="#analytics">Analytics</c2-navigation-menu-link>
        <c2-navigation-menu-link href="#warehouse">Warehouse</c2-navigation-menu-link>
      </div>
    </c2-navigation-menu-item>
    <c2-navigation-menu-item value="pricing" href="#pricing" current>Pricing</c2-navigation-menu-item>
  </c2-navigation-menu>`)

  const host = page.locator('c2-navigation-menu')
  const warehouse = page.locator('c2-navigation-menu-link[href="#warehouse"]')
  const pricing = page.locator('c2-navigation-menu-item[value="pricing"]')
  await expect(warehouse).toHaveAttribute('current', '')
  await expect(pricing).not.toHaveAttribute('current', '')

  await host.evaluate(async (element) => {
    const menu = element as unknown as { currentUrl: string; updateComplete: Promise<boolean> }
    menu.currentUrl = '#analytics'
    await menu.updateComplete
  })
  await expect(page.locator('c2-navigation-menu-link[href="#analytics"]')).toHaveAttribute('current', '')
  await expect(warehouse).not.toHaveAttribute('current', '')

  await host.evaluate(async (element) => {
    const menu = element as unknown as { autoCurrent: boolean; updateComplete: Promise<boolean> }
    menu.autoCurrent = false
    await menu.updateComplete
  })
  await expect(pricing).toHaveAttribute('current', '')
  await expect(page.locator('c2-navigation-menu-link[current]')).toHaveCount(0)
})

test('syncCurrent updates a menu after a history-based route change', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" auto-current>
    <c2-navigation-menu-item value="docs" href="#docs">Docs</c2-navigation-menu-item>
    <c2-navigation-menu-item value="pricing" href="#pricing">Pricing</c2-navigation-menu-item>
  </c2-navigation-menu>`)

  const host = page.locator('c2-navigation-menu')
  await host.evaluate((element) => {
    history.pushState({}, '', '#pricing')
    ;(element as unknown as { syncCurrent: () => HTMLElement | null }).syncCurrent()
  })
  await expect(page.locator('c2-navigation-menu-item[value="pricing"]')).toHaveAttribute('current', '')
  await expect(page.getByRole('link', { name: 'Pricing' })).toHaveAttribute('aria-current', 'page')
})

test('syncCurrent reads href values assigned as element properties', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" auto-current>
    <c2-navigation-menu-item value="docs">Docs</c2-navigation-menu-item>
    <c2-navigation-menu-item value="pricing">Pricing</c2-navigation-menu-item>
  </c2-navigation-menu>`)

  const host = page.locator('c2-navigation-menu')
  const matched = await host.evaluate(async (element) => {
    const items = element.querySelectorAll('c2-navigation-menu-item') as NodeListOf<HTMLElement & { href?: string; updateComplete: Promise<boolean> }>
    items[0].href = '#docs'
    items[1].href = '#pricing'
    await Promise.all(Array.from(items, (item) => item.updateComplete))
    return (element as unknown as { syncCurrent: (url: string) => HTMLElement | null }).syncCurrent('#pricing') === items[1]
  })

  expect(matched).toBe(true)
  await expect(page.locator('c2-navigation-menu-item[value="pricing"]')).toHaveAttribute('current', '')
  await expect(page.getByRole('link', { name: 'Pricing' })).toHaveAttribute('aria-current', 'page')
})

test('a disabled item never opens and the arrows skip it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" open-delay="0" close-delay="0">
    <c2-navigation-menu-item value="products">
      Products
      <div class="grid" slot="panel"><c2-navigation-menu-link href="#a">Analytics</c2-navigation-menu-link></div>
    </c2-navigation-menu-item>
    <c2-navigation-menu-item value="soon" disabled>
      Coming soon
      <div class="grid" slot="panel"><c2-navigation-menu-link href="#b">Later</c2-navigation-menu-link></div>
    </c2-navigation-menu-item>
    <c2-navigation-menu-item value="docs" href="#docs">Docs</c2-navigation-menu-item>
  </c2-navigation-menu>`)

  await page.getByRole('button', { name: 'Coming soon' }).click({ force: true })
  await expect(page.getByRole('group', { name: 'Coming soon' })).not.toBeVisible()
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('value', '')

  await page.getByRole('button', { name: 'Products' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('link', { name: 'Docs' })).toBeFocused()
})

test('clicking the icon of a trigger opens its panel like the label does', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" open-on="click">
    <c2-navigation-menu-item value="products">
      <svg slot="prefix-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"></circle></svg>
      Products
      <div class="grid" slot="panel"><c2-navigation-menu-link href="#a">Analytics</c2-navigation-menu-link></div>
    </c2-navigation-menu-item>
  </c2-navigation-menu>`)

  await page.locator('svg[slot="prefix-icon"]').click()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('value', 'products')
})

/** The same navigation the bar mode uses, in whichever mode the test asks for. */
const modes = (attributes = '') => `<c2-navigation-menu aria-label="Main" ${attributes}>
  <c2-navigation-menu-item value="fixed-income">
    Fixed Income Products
    <div class="grid" slot="panel">
      <c2-navigation-menu-link href="#reference">Reference Data</c2-navigation-menu-link>
      <c2-navigation-menu-link href="#actions">Corporate Actions</c2-navigation-menu-link>
    </div>
  </c2-navigation-menu-item>
  <c2-navigation-menu-item value="regulatory">
    Regulatory Products
    <div class="grid" slot="panel">
      <c2-navigation-menu-link href="#erisa" current>ERISA Portfolio Analytics</c2-navigation-menu-link>
    </div>
  </c2-navigation-menu-item>
  <c2-navigation-menu-item value="home" href="#home">Home</c2-navigation-menu-item>
  <c2-navigation-menu-item value="about" href="#about">About</c2-navigation-menu-item>
</c2-navigation-menu>`

test('the bar keeps its items on one row', async ({ page, renderScenario }) => {
  await renderScenario(modes())
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('mobile', false)
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
  const tops = await page.locator('c2-navigation-menu-item').evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)))
  expect(new Set(tops).size).toBe(1)
})

test('the default name of the mobile button follows the language of the page', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${modes('mode="mobile"')}</div>`)
  await expect(page.getByRole('button', { name: 'Menu principal' })).toBeVisible()
})

test('mobile mode shows one button that opens the whole navigation as a hierarchy', async ({ page, renderScenario }) => {
  await renderScenario(modes('mode="mobile"'))
  const host = page.locator('c2-navigation-menu')
  await expect(host).toHaveJSProperty('mobile', true)

  const trigger = page.getByRole('button', { name: 'Menu' })
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('link', { name: 'Reference Data' })).not.toBeVisible()

  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  // Every group heading, every group row and every plain link, all at once.
  await expect(page.getByText('Fixed Income Products')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Reference Data' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Corporate Actions' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'ERISA Portfolio Analytics' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Home' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'About' })).toBeVisible()
  // A group's rows are indented under its heading.
  const heading = await page
    .locator('c2-navigation-menu-item[value="fixed-income"]')
    .evaluate((item) => item.shadowRoot!.querySelector('.heading')!.getBoundingClientRect().left)
  const row = await page.getByRole('link', { name: 'Reference Data' }).evaluate((link) => link.getBoundingClientRect().left)
  expect(row).toBeGreaterThan(heading)
  await accessible(page)

  await trigger.click()
  await expect(page.getByRole('link', { name: 'Reference Data' })).not.toBeVisible()
})

test('mobile rows stay plain until they are hovered', async ({ page, renderScenario }) => {
  await renderScenario(modes('mode="mobile"'))
  await page.getByRole('button', { name: 'Menu' }).click()

  // A flat list has no open item: nothing wears the open-panel background, so hover is what marks a row.
  await expect(page.locator('c2-navigation-menu-item[expanded]')).toHaveCount(0)
  const home = page.locator('c2-navigation-menu-item[value="home"]')
  const background = () => home.evaluate((item) => getComputedStyle(item.shadowRoot!.querySelector('.trigger')!).backgroundColor)
  expect(await background()).toBe('rgba(0, 0, 0, 0)')

  await page.getByRole('link', { name: 'Home' }).hover()
  await expect.poll(background).toBe('rgb(244, 244, 245)')
})

test('collapsible groups open one at a time, starting on the current section', async ({ page, renderScenario }) => {
  await renderScenario(modes('mode="mobile" collapsible'))
  const host = page.locator('c2-navigation-menu')
  await page.getByRole('button', { name: 'Menu' }).click()
  // The list opens on the group holding the current page.
  await expect(host).toHaveJSProperty('value', 'regulatory')

  const fixedIncome = page.getByRole('button', { name: 'Fixed Income Products' })
  const regulatory = page.getByRole('button', { name: 'Regulatory Products' })
  await expect(regulatory).toHaveAttribute('aria-expanded', 'true')
  await expect(fixedIncome).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('link', { name: 'ERISA Portfolio Analytics' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Reference Data' })).not.toBeVisible()
  await accessible(page)

  await fixedIncome.click()
  await expect(fixedIncome).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('link', { name: 'Reference Data' })).toBeVisible()
  // Opening one closes the other, the same single `value` the bar uses.
  await expect(regulatory).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('link', { name: 'ERISA Portfolio Analytics' })).not.toBeVisible()
  await expect(host).toHaveJSProperty('value', 'fixed-income')

  await fixedIncome.click()
  await expect(fixedIncome).toHaveAttribute('aria-expanded', 'false')
  await expect(host).toHaveJSProperty('value', '')
  // The list itself stays open while its groups are toggled.
  await expect(page.getByRole('link', { name: 'Home' })).toBeVisible()
})

test('a row of the mobile list navigates and closes the list', async ({ page, renderScenario }) => {
  await renderScenario(modes('mode="mobile"'))
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('link', { name: 'Corporate Actions' }).click()
  await expect(page).toHaveURL(/#actions$/)
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('mobileOpen', false)
})

test('Escape and an outside press close the mobile list', async ({ page, renderScenario }) => {
  await renderScenario(modes('mode="mobile"'))
  const trigger = page.getByRole('button', { name: 'Menu' })
  await trigger.click()
  await expect(page.getByRole('link', { name: 'Home' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('link', { name: 'Home' })).not.toBeVisible()
  await expect(trigger).toBeFocused()

  await trigger.click()
  await expect(page.getByRole('link', { name: 'Home' })).toBeVisible()
  await page.mouse.click(5, 400)
  await expect(page.getByRole('link', { name: 'Home' })).not.toBeVisible()
})

test('switching modes at runtime rebuilds the navigation from the same markup', async ({ page, renderScenario }) => {
  await renderScenario(modes())
  const host = page.locator('c2-navigation-menu')
  await host.evaluate(async (element) => {
    const nav = element as unknown as { mode: string; updateComplete: Promise<boolean> }
    nav.mode = 'mobile'
    await nav.updateComplete
  })
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Fixed Income Products' })).toHaveCount(0)

  await host.evaluate(async (element) => {
    const nav = element as unknown as { mode: string; updateComplete: Promise<boolean> }
    nav.mode = 'bar'
    await nav.updateComplete
  })
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Fixed Income Products' })).toBeVisible()
  await page.getByRole('button', { name: 'Fixed Income Products' }).click()
  await expect(page.getByRole('group', { name: 'Fixed Income Products' })).toBeVisible()
})

test('mobile-breakpoint switches the layout with the viewport', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 1200, height: 720 })
  await renderScenario(modes('mobile-breakpoint="800"'))
  const host = page.locator('c2-navigation-menu')

  // The default `bar` is not reflected until the mode has changed once, so the first check reads the property.
  await expect(host).toHaveJSProperty('mode', 'bar')
  await expect(host).not.toHaveAttribute('mode')
  await expect(page.getByRole('button', { name: 'Fixed Income Products' })).toBeVisible()

  await page.setViewportSize({ width: 600, height: 720 })
  await expect(host).toHaveAttribute('mode', 'mobile')
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible()
  await page.getByRole('button', { name: 'Menu' }).click()
  await expect(page.getByRole('link', { name: 'Reference Data' })).toBeVisible()

  await page.setViewportSize({ width: 1200, height: 720 })
  await expect(host).toHaveAttribute('mode', 'bar')
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Fixed Income Products' })).toBeVisible()
})

test('a page under the breakpoint starts in mobile mode', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 500, height: 720 })
  await renderScenario(modes('mobile-breakpoint="800"'))
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('mobile', true)
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible()
})

test('the mobile-trigger slot replaces the default button', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" mode="mobile" mobile-label="Navigation">
    <button slot="mobile-trigger">Browse</button>
    <c2-navigation-menu-item value="home" href="#home">Home</c2-navigation-menu-item>
  </c2-navigation-menu>`)
  await expect(page.getByRole('button', { name: 'Navigation' })).toHaveCount(0)
  const trigger = page.getByRole('button', { name: 'Browse' })
  await trigger.click()
  await expect(page.getByRole('link', { name: 'Home' })).toBeVisible()
  // The list hangs from whatever opened it.
  const button = await trigger.boundingBox()
  const list = await page.getByRole('link', { name: 'Home' }).boundingBox()
  if (!button || !list) throw new Error('Expected the trigger and the list to be laid out')
  expect(list.y).toBeGreaterThan(button.y)

  await trigger.click()
  await expect(page.getByRole('link', { name: 'Home' })).not.toBeVisible()
})

test('the default button is named and themed through its own variables', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" mode="mobile" mobile-label="Open navigation"
    style="--c2-navigation-menu__mobile-trigger--size:52px;--c2-navigation-menu__mobile-trigger--background:#18181b;--c2-navigation-menu__mobile-trigger--color:#ffffff">
    <c2-navigation-menu-item value="home" href="#home">Home</c2-navigation-menu-item>
  </c2-navigation-menu>`)
  const trigger = page.getByRole('button', { name: 'Open navigation' })
  await expect(trigger).toBeVisible()
  const style = await trigger.evaluate((button) => {
    const computed = getComputedStyle(button)
    return { width: computed.width, background: computed.backgroundColor, color: computed.color }
  })
  expect(style).toEqual({ width: '52px', background: 'rgb(24, 24, 27)', color: 'rgb(255, 255, 255)' })
})

test('panel-anchor="menu" lines every panel up with the bar', async ({ page, renderScenario }) => {
  await renderScenario(bar('open-delay="0" close-delay="0" panel-anchor="menu"'))
  const barBox = await page.getByRole('list').boundingBox()

  await page.getByRole('button', { name: 'Products' }).click()
  const first = await page.getByRole('group', { name: 'Products' }).boundingBox()
  await page.getByRole('button', { name: 'Solutions' }).click()
  const second = await page.getByRole('group', { name: 'Solutions' }).boundingBox()

  if (!barBox || !first || !second) throw new Error('Expected the bar and both panels to be laid out')
  expect(Math.round(first.x)).toBe(Math.round(second.x))
  expect(Math.round(first.x)).toBe(Math.round(barBox.x))
})

test('a panel item without a value is still addressable', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-navigation-menu aria-label="Main" open-delay="0" close-delay="0">
    <c2-navigation-menu-item>
      Products
      <div class="grid" slot="panel"><c2-navigation-menu-link href="#a">Analytics</c2-navigation-menu-link></div>
    </c2-navigation-menu-item>
  </c2-navigation-menu>`)
  await page.getByRole('button', { name: 'Products' }).click()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  await expect(page.locator('c2-navigation-menu')).toHaveJSProperty('value', 'item-1')
})

// React hydrates server markup against what the element looks like after it upgrades, and reports every attribute
// the element wrote on itself as a mismatch. Each item's listitem role therefore lives on ElementInternals.
test('states its semantics without writing host attributes, so server-rendered markup hydrates unchanged', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const hostSemantics = () =>
    page.locator('c2-navigation-menu, c2-navigation-menu-item, c2-navigation-menu-link').evaluateAll((elements) =>
      elements.flatMap((element) =>
        element
          .getAttributeNames()
          .filter((name) => name === 'role' || name.startsWith('aria-'))
          .map((name) => `${element.localName}[${name}]`),
      ),
    )
  const products = page.locator('c2-navigation-menu-item[value="products"]')

  await expect(products).toHaveHostAria('role', 'listitem')
  // The one host attribute left is the author's own label.
  expect(await hostSemantics()).toEqual(['c2-navigation-menu[aria-label]'])

  await page.getByRole('button', { name: 'Products' }).click()
  await expect(page.getByRole('group', { name: 'Products' })).toBeVisible()
  await expect(products).toHaveHostAria('role', 'listitem')
  expect(await hostSemantics()).toEqual(['c2-navigation-menu[aria-label]'])
})

test('hovering the open item again does not restart the grace that keeps a click from closing it', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const trigger = page.getByRole('button', { name: 'Products' })
  const panel = page.getByRole('group', { name: 'Products' })

  await trigger.click()
  await expect(panel).toBeVisible()
  // Well past the grace of that first click: the panel is simply open now.
  await page.waitForTimeout(300)
  // The pointer crossing into the trigger's own content fires `pointerover` again on the open item.
  await trigger.dispatchEvent('pointerover', { pointerType: 'mouse', bubbles: true, composed: true })
  await trigger.click()
  await expect(panel).not.toBeVisible()
})

test('a click that opens the panel after a hover-open has closed is not taken for that hover', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const trigger = page.getByRole('button', { name: 'Products' })
  const panel = page.getByRole('group', { name: 'Products' })
  const host = page.locator('c2-navigation-menu')

  // Hover opens the panel, and leaving the bar closes it again, all within the click grace.
  await trigger.hover()
  await expect(panel).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(host).toHaveJSProperty('value', '')
  // The click opens it, and the next one, still within the grace of that old hover, closes it.
  await trigger.click()
  await expect(panel).toBeVisible()
  await trigger.click()
  await expect(panel).not.toBeVisible()
})

test('a click in the first moments of the page is not taken for the second half of a hover-open', async ({ page, renderScenario }) => {
  // `performance.now()` starts at 0 with the page: frozen at 100 ms, every click lands inside the hover grace of a
  // panel that hover never opened (the open delay is far away).
  await page.addInitScript(() => (performance.now = () => 100))
  await renderScenario(bar('open-delay="100000" close-delay="0"'))
  const trigger = page.getByRole('button', { name: 'Products' })
  const panel = page.getByRole('group', { name: 'Products' })

  await trigger.click()
  await expect(panel).toBeVisible()
  await trigger.click()
  await expect(panel).not.toBeVisible()
})

test('the chevron of a bar item and of a collapsible mobile heading is a part an app can hide, with no space left', async ({ page, renderScenario }) => {
  await renderScenario(bar())
  const item = page.locator('c2-navigation-menu-item[value="products"]')
  const trigger = item.locator('#trigger')
  const chevron = item.locator('[part="chevron"]')
  await expect(chevron).toBeVisible()
  const before = (await trigger.boundingBox())!.width
  const chevronWidth = (await chevron.boundingBox())!.width
  const gap = await trigger.evaluate((element) => parseFloat(getComputedStyle(element).columnGap) || 0)
  await page.addStyleTag({ content: 'c2-navigation-menu-item::part(chevron) { display: none }' })
  await expect(chevron).toBeHidden()
  expect(before - (await trigger.boundingBox())!.width).toBeCloseTo(chevronWidth + gap, 0)

  // The same rule takes the chevron, and its box, off a collapsible group heading.
  await renderScenario(modes('mode="mobile" collapsible'))
  await page.getByRole('button', { name: 'Menu' }).click()
  const heading = page.locator('c2-navigation-menu-item[value="fixed-income"]')
  await expect(heading.locator('#trigger')).toBeVisible()
  await expect(heading.locator('[part="chevron"]')).toBeVisible()
  await page.addStyleTag({ content: 'c2-navigation-menu-item::part(chevron) { display: none }' })
  await expect(heading.locator('[part="chevron"]')).toBeHidden()
  await expect(heading.locator('.heading-chevron')).toBeHidden()
})

test('the icon of the mobile button is a part an app can hide', async ({ page, renderScenario }) => {
  await renderScenario(modes('mode="mobile"'))
  const icon = page.locator('c2-navigation-menu [part="mobile-icon"]')
  await expect(icon).toBeVisible()
  await page.addStyleTag({ content: 'c2-navigation-menu::part(mobile-icon) { display: none }' })
  await expect(icon).toBeHidden()
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible()
})

test('the mobile button keeps its room in a row that is too narrow', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="display: flex; width: 120px">${modes('mode="mobile"')}<span id="after" style="flex: none; width: 110px">Docs</span></div>`)
  const edge = (selector: string, side: 'left' | 'right') => page.locator(selector).evaluate((element, name) => element.getBoundingClientRect()[name], side)
  await expect.poll(async () => (await edge('#after', 'left')) >= (await edge('c2-navigation-menu .mobile-trigger', 'right'))).toBe(true)
})
