import { test, expect, props, accessible } from '../../../../tests/component-fixture'

test('initials use the first and last name and allow an explicit override', async ({ page, renderScenario }) => {
  await renderScenario('<c2-avatar name="Ada Byron Lovelace" initial-count="2"></c2-avatar>')
  const host = page.locator('c2-avatar')
  await expect(page.getByRole('img', { name: 'Ada Byron Lovelace' })).toHaveText('AL')
  await props(host, { initials: 'AB' })
  await expect(page.getByRole('img')).toHaveText('AB')
  await accessible(page)
})
test('broken images fall back to initials and a new source recovers', async ({ page, renderScenario }) => {
  await page.route('**/missing-avatar.png', (route) => route.fulfill({ status: 404, body: '' }))
  await renderScenario('<c2-avatar name="Ada Lovelace" initial-count="2" src="/missing-avatar.png"></c2-avatar>')
  await expect(page.locator('c2-avatar img')).toHaveCount(0)
  await expect(page.getByRole('img')).toHaveText('AL')
  await props(page.locator('c2-avatar'), {
    src: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="blue"/></svg>',
  })
  await expect(page.locator('c2-avatar img')).toBeVisible()
  await expect.poll(() => page.locator('c2-avatar img').evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(10)
})

test('avatar group hides only the avatars that do not fit and responds to width changes', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-avatar-group aria-label="Contributors" style="width:78px;--c2-avatar-group--max-width:78px">
      <c2-avatar name="Ada Lovelace"></c2-avatar>
      <c2-avatar name="Grace Hopper"></c2-avatar>
      <c2-avatar name="Alan Turing"></c2-avatar>
      <c2-avatar name="Katherine Johnson"></c2-avatar>
    </c2-avatar-group>
  `)
  const group = page.locator('c2-avatar-group')

  await expect.poll(() => group.evaluate((element) => (element as HTMLElement & { visible: number }).visible)).toBe(2)
  await expect(group.locator('[part="overflow"]')).toHaveText('+2')

  await group.evaluate((element) => {
    element.style.width = '120px'
    element.style.setProperty('--c2-avatar-group--max-width', '120px')
  })
  await expect.poll(() => group.evaluate((element) => (element as HTMLElement & { hiddenCount: number }).hiddenCount)).toBe(0)
})

test('avatar group supports a hard visible limit and total count mode', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-avatar-group count-mode="total" max-visible="2" aria-label="Design team" style="--c2-avatar-group--max-width:200px">
      <c2-avatar name="Dieter Rams"></c2-avatar>
      <c2-avatar name="Susan Kare"></c2-avatar>
      <c2-avatar name="Paula Scher"></c2-avatar>
      <c2-avatar name="Don Norman"></c2-avatar>
    </c2-avatar-group>
  `)
  const group = page.locator('c2-avatar-group')

  await expect.poll(() => group.evaluate((element) => (element as HTMLElement & { hiddenCount: number }).hiddenCount)).toBe(2)
  await expect(group.locator('[part="overflow"]')).toHaveText('4')
  await expect(group.locator('[part="overflow"]')).toHaveAttribute('aria-label', '4 avatars total')
  await accessible(page)
})

test('avatar group hides an avatar through a custom state, never an attribute on it or on itself', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-avatar-group aria-label="Contributors" style="width:78px;--c2-avatar-group--max-width:78px">
      <c2-avatar name="Ada Lovelace"></c2-avatar>
      <c2-avatar name="Grace Hopper"></c2-avatar>
      <c2-avatar name="Alan Turing"></c2-avatar>
      <c2-avatar name="Katherine Johnson"></c2-avatar>
    </c2-avatar-group>
  `)
  const group = page.locator('c2-avatar-group')
  const attributes = () =>
    page.evaluate(() => [...document.querySelectorAll('c2-avatar-group, c2-avatar')].map((element) => element.getAttributeNames().sort().join(' ')))
  const authored = ['aria-label style', 'name', 'name', 'name', 'name']
  const hidden = () => page.locator('c2-avatar').evaluateAll((avatars) => avatars.map((avatar) => avatar.matches(':state(group-hidden)')))

  await expect.poll(() => group.evaluate((element) => (element as HTMLElement & { visible: number }).visible)).toBe(2)
  expect(await hidden()).toEqual([false, false, true, true])
  await expect(page.locator('c2-avatar').nth(2)).toBeHidden()
  await expect(page.locator('c2-avatar').nth(1)).toBeVisible()
  expect(await attributes()).toEqual(authored)

  await group.evaluate((element) => {
    element.style.width = '200px'
    element.style.setProperty('--c2-avatar-group--max-width', '200px')
  })
  await expect.poll(hidden).toEqual([false, false, false, false])
  await expect(page.locator('c2-avatar').nth(2)).toBeVisible()
  expect(await attributes()).toEqual(authored)
})

test('its built-in text follows the language of the page', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">
    <c2-avatar name="Ada Lovelace" status="busy"></c2-avatar>
    <c2-avatar-group max-visible="2" style="width: 300px; height: 48px">
      <c2-avatar name="Susan Kare"></c2-avatar>
      <c2-avatar name="Paula Scher"></c2-avatar>
      <c2-avatar name="Don Norman"></c2-avatar>
    </c2-avatar-group>
    <c2-avatar-group max-visible="1" count-mode="total">
      <c2-avatar name="Susan Kare"></c2-avatar>
      <c2-avatar name="Paula Scher"></c2-avatar>
    </c2-avatar-group>
  </div>`)
  await expect(page.locator('c2-avatar[status="busy"]').locator('.c2-avatar-status')).toHaveAttribute('aria-label', 'Occupé')
  const groups = page.locator('c2-avatar-group')
  await expect(groups.first().getByRole('group', { name: "Groupe d'avatars" })).toBeVisible()
  await expect(groups.first().locator('[part="overflow"]')).toHaveAttribute('aria-label', /^\d+ autres? avatars?$/)
  await expect(groups.nth(1).locator('[part="overflow"]')).toHaveAttribute('aria-label', '2 avatars au total')
})

test('a status outside the documented ones is read out as written instead of breaking the render', async ({ page, renderScenario }) => {
  await renderScenario('<c2-avatar name="Ada Lovelace" status="dnd"></c2-avatar>')
  await expect(page.locator('c2-avatar').locator('.c2-avatar-status')).toHaveAttribute('aria-label', 'dnd')
})

test('an avatar holds no button and no file input', async ({ page, renderScenario }) => {
  await renderScenario('<c2-avatar name="Ada Lovelace"></c2-avatar>')
  await expect(page.locator('c2-avatar').locator('button, input')).toHaveCount(0)
})

test('counts editable avatars whose import comes after the group', async ({ page, renderScenario }) => {
  let arrive = () => {}
  const arrived = new Promise<void>((resolve) => (arrive = resolve))
  await page.route('**/src/editable-avatar.ts*', async (route) => {
    await arrived
    await route.continue()
  })
  await page.goto('/packages/components/avatar/test/hydration.html')
  await page.evaluate(async () => {
    await import('/packages/components/avatar/src/avatar-group.ts' as string)
    void import('/packages/components/avatar/src/editable-avatar.ts' as string)
    document.body.innerHTML = `<c2-avatar-group max-visible="2" style="width: 300px; height: 48px">${'<c2-editable-avatar name="Ada Diaz"></c2-editable-avatar>'.repeat(4)}</c2-avatar-group>`
  })
  const group = page.locator('c2-avatar-group')
  await expect(group).toHaveJSProperty('total', 4)
  arrive()
  await expect(group.locator('c2-editable-avatar').first()).toBeVisible()
  await expect(group.locator('c2-editable-avatar').last()).toBeHidden()
  await expect(group.locator('[part="overflow"]')).toHaveText('+2')
})
