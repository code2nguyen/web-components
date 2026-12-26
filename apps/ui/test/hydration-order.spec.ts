import { expect, test } from '@playwright/test'

// Lit asks for its hydration support once, when the first element of the page loads. Without it, an element that the server
// drew does not take over that drawing: it draws itself a second time below it.
for (const { path, element, once } of [
  { path: './blocks/notification-settings/', element: 'app-notification-settings', once: 'h2' },
  { path: './blocks/validated-signup/', element: 'app-validated-signup', once: '.signup-login' },
  { path: './components/switch/', element: 'astro-island > c2-switch', once: 'label' },
  { path: './', element: 'astro-island > c2-header', once: 'header' },
])
  test(`${path} shows what the server drew once when the hydration support arrives late`, async ({ page }) => {
    // The script that the islands wait for, and the file with the support itself.
    await page.route(/\/(before-hydration|hydration-support)[^/]*\.js/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await route.continue()
    })
    await page.addInitScript(() => {
      const asked: boolean[] = []
      let support: unknown
      Object.assign(window, { asked })
      Object.defineProperty(window, 'litElementHydrateSupport', {
        get: () => (asked.push(Boolean(support)), support),
        set: (value) => (support = value),
      })
    })
    await page.goto(path)
    const first = page.locator(element).first()
    await expect(page.locator('astro-island[ssr][client="load"]')).toHaveCount(0)
    await expect.poll(() => first.evaluate((node, once) => node.shadowRoot?.querySelectorAll(once).length, once)).toBeGreaterThan(0)
    expect(await first.evaluate((node, once) => node.shadowRoot!.querySelectorAll(once).length, once)).toBe(1)
    expect(await page.evaluate(() => (window as Window & { asked?: boolean[] }).asked)).toEqual([true])
  })
