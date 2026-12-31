import { test, expect, props, watch, accessible, slotPresenceMatrix } from '../../../../tests/component-fixture'

test('description presence follows assignment, insertion, removal and reassignment', async ({ page, renderScenario }) => {
  const description = page.locator('c2-radio').locator('[part="description"]')
  await slotPresenceMatrix(page, renderScenario, {
    markup: '<c2-radio label="Choice"><span slot="description" data-slot-presence-probe>Details</span></c2-radio>',
    host: 'c2-radio',
    slot: 'description',
    assertPresent: async (present) => (present ? expect(description).toBeVisible() : expect(description).toBeHidden()),
  })
})

const choices =
  '<c2-radio-group aria-label="Plan"><c2-radio value="a">Basic</c2-radio><c2-radio value="b" disabled>Unavailable</c2-radio><c2-radio value="c">Pro</c2-radio></c2-radio-group>'
test('initial group labels and options do not schedule a second Lit update', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('c2-radio-group scheduled an update')) warnings.push(message.text())
  })
  await renderScenario(
    `<c2-radio-group><span slot="label">Plan</span><span slot="description">Choose one</span><c2-radio value="a">A</c2-radio></c2-radio-group>`,
  )
  await expect(page.getByRole('radiogroup')).toHaveAttribute('aria-labelledby', 'label')
  expect(warnings).toEqual([])
})
test('group selection is exclusive and changes are emitted once', async ({ page, renderScenario }) => {
  await renderScenario(choices)
  const group = page.locator('c2-radio-group')
  await watch(group, 'change')
  await page.getByRole('radio', { name: 'Basic' }).check()
  await page.getByRole('radio', { name: 'Pro' }).check()
  await expect(page.getByRole('radio', { name: 'Basic' })).not.toBeChecked()
  await expect(group).toHaveJSProperty('value', 'c')
  await expect(group).toHaveAttribute('data-events', '[{"value":"a"},{"value":"c"}]')
  await accessible(page)
})
test('arrow navigation skips disabled choices and wraps', async ({ page, renderScenario }) => {
  await renderScenario(choices)
  const first = page.getByRole('radio', { name: 'Basic' })
  const last = page.getByRole('radio', { name: 'Pro' })
  await first.focus()
  await page.keyboard.press('ArrowDown')
  await expect(last).toBeFocused()
  await expect(last).toBeChecked()
  await page.keyboard.press('ArrowDown')
  await expect(first).toBeChecked()
})
test('group disabling preserves individually disabled options', async ({ page, renderScenario }) => {
  await renderScenario(choices)
  await props(page.locator('c2-radio-group'), { disabled: true })
  for (const radio of await page.getByRole('radio').all()) await expect(radio).toBeDisabled()
  await props(page.locator('c2-radio-group'), { disabled: false, value: 'c' })
  await expect(page.getByRole('radio', { name: 'Unavailable' })).toBeDisabled()
  await expect(page.getByRole('radio', { name: 'Pro' })).toBeChecked()
})
test('standalone radios with a shared name remain exclusive', async ({ page, renderScenario }) => {
  await renderScenario('<c2-radio name="plan" value="a">Basic</c2-radio><c2-radio name="plan" value="b">Pro</c2-radio>')
  await page.getByRole('radio', { name: 'Basic' }).check()
  await page.getByRole('radio', { name: 'Pro' }).check()
  await expect(page.getByRole('radio', { name: 'Basic' })).not.toBeChecked()
})
test('radio group submits one value, validates required and resets', async ({ page, renderScenario }) => {
  await renderScenario(
    '<form><c2-radio-group name="plan" value="pro" required aria-label="Plan"><c2-radio value="basic">Basic</c2-radio><c2-radio value="pro">Pro</c2-radio></c2-radio-group></form>',
  )
  const group = page.locator('c2-radio-group')
  const form = page.locator('form')
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).getAll('plan'))).toEqual(['pro'])
  await page.getByRole('radio', { name: 'Basic' }).check()
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).getAll('plan'))).toEqual(['basic'])
  await props(group, { value: '' })
  await expect.poll(() => group.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)
  await form.evaluate((element) => (element as HTMLFormElement).reset())
  await expect(page.getByRole('radio', { name: 'Pro' })).toBeChecked()
  await expect.poll(() => group.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
})
test('standalone radios submit only the checked value and restore markup state', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-radio name="size" value="small" required>Small</c2-radio><c2-radio name="size" value="large" checked>Large</c2-radio></form>')
  const form = page.locator('form')
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).getAll('size'))).toEqual(['large'])
  await page.getByRole('radio', { name: 'Small' }).check()
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).getAll('size'))).toEqual(['small'])
  await form.evaluate((element) => (element as HTMLFormElement).reset())
  await expect(page.getByRole('radio', { name: 'Large' })).toBeChecked()
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).getAll('size'))).toEqual(['large'])
})
test('standalone radio groups with the same name remain independent across forms', async ({ page, renderScenario }) => {
  await renderScenario(
    '<form id="first"><c2-radio name="plan" value="basic" checked>First basic</c2-radio><c2-radio name="plan" value="pro">First pro</c2-radio></form><form id="second"><c2-radio name="plan" value="basic" checked>Second basic</c2-radio><c2-radio name="plan" value="pro">Second pro</c2-radio></form>',
  )
  await page.getByRole('radio', { name: 'First pro' }).check()
  await expect(page.getByRole('radio', { name: 'Second basic' })).toBeChecked()
  await expect.poll(() => page.locator('#first').evaluate((element) => new FormData(element as HTMLFormElement).get('plan'))).toBe('pro')
  await expect.poll(() => page.locator('#second').evaluate((element) => new FormData(element as HTMLFormElement).get('plan'))).toBe('basic')
})
test('fieldset disabled state disables a group and removes its value from FormData', async ({ page, renderScenario }) => {
  await renderScenario(
    '<form><fieldset disabled><c2-radio-group name="plan" value="pro" aria-label="Plan"><c2-radio value="basic">Basic</c2-radio><c2-radio value="pro">Pro</c2-radio></c2-radio-group></fieldset></form>',
  )
  for (const radio of await page.getByRole('radio').all()) await expect(radio).toBeDisabled()
  await expect.poll(() => page.locator('form').evaluate((element) => new FormData(element as HTMLFormElement).has('plan'))).toBe(false)
})

test("the group fires its own input with its new value, and keeps its options' input inside", async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-radio-group name="plan" aria-label="Plan" value="a">
      <c2-radio value="a">A</c2-radio>
      <c2-radio value="b">B</c2-radio>
    </c2-radio-group>
  `)
  const group = page.locator('c2-radio-group')
  await group.evaluate((element) => {
    const heard: string[] = []
    ;(window as unknown as { heard: string[] }).heard = heard
    for (const type of ['input', 'change'])
      element.addEventListener(type, (event) =>
        heard.push(`${type}:${(event.target as Element).localName}:${(element as HTMLElement & { value: string }).value}`),
      )
  })
  await page.locator('c2-radio[value="b"]').click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual(['input:c2-radio-group:b', 'change:c2-radio-group:b'])
})
test('radios created from script: the first click on another option schedules no update after an update', async ({ page, renderScenario }) => {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('scheduled an update')) warnings.push(message.text())
  })
  await renderScenario(`<c2-radio-group aria-label="Service"></c2-radio-group>`)
  await page.locator('c2-radio-group').evaluate(async (group) => {
    for (const [value, text] of [
      ['cut', 'Cut'],
      ['colour', 'Colour'],
    ]) {
      const radio = document.createElement('c2-radio') as HTMLElement & { value: string }
      radio.value = value
      radio.textContent = text
      group.append(radio)
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  })
  await page.getByRole('radio', { name: 'Colour' }).click()
  await expect(page.locator('c2-radio-group')).toHaveJSProperty('value', 'colour')
  await expect(page.getByRole('radio', { name: 'Cut' })).not.toBeChecked()
  expect(warnings).toEqual([])
})

test('the required message follows the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div lang="fr"><c2-radio required name="solo" value="a">Alone</c2-radio><c2-radio-group required aria-label="Plan"><c2-radio value="b">Basic</c2-radio></c2-radio-group></div>',
  )
  const radio = page.locator('c2-radio[name="solo"]')
  const group = page.locator('c2-radio-group')
  for (const [lang, message] of [
    ['fr', 'Veuillez sélectionner une option.'],
    ['vi', 'Vui lòng chọn một mục.'],
    ['de', 'Please select an option.'],
    ['fr', 'Veuillez sélectionner une option.'],
    // An empty translation shows the English message: the browser refuses an invalid state without one.
    ['es', 'Please select an option.'],
  ]) {
    await page.locator('div[lang]').evaluate((el, value) => el.setAttribute('lang', value), lang)
    await expect(radio).toHaveJSProperty('validationMessage', message)
    await expect(group).toHaveJSProperty('validationMessage', message)
  }
})

test('a label forwarded from another component shows when it comes late', async ({ page, renderScenario }) => {
  await renderScenario('<div id="around"></div>')
  await page.locator('#around').evaluate((around) => {
    around.attachShadow({ mode: 'open' }).innerHTML = `<c2-radio-group><slot name="outer" slot="label"></slot><c2-radio value="a">A</c2-radio></c2-radio-group>`
  })
  await page.locator('#around').evaluate((around) => around.insertAdjacentHTML('beforeend', '<span slot="outer">Shipping</span>'))
  await expect(page.locator('#around > span')).toBeVisible()
})
