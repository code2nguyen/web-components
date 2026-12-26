import { test, expect } from './fixture'

for (const input of ['mouse', 'Enter', 'Space']) {
  test(`activates once with ${input}`, async ({ page, scenario, tab }) => {
    await scenario()
    const button = page.getByRole('button', { name: 'Save', exact: true })
    if (input === 'mouse') await button.click()
    else {
      await page.getByRole('button', { name: 'Before', exact: true }).focus()
      await tab()
      await expect(button).toBeFocused()
      await page.keyboard.press(input)
    }
    await expect(page.getByRole('status')).toHaveText('1')
    await expect(button).not.toHaveAttribute('aria-pressed')
  })
}

test('supports forward and backward keyboard focus with a visible outline', async ({ page, scenario, tab }) => {
  await scenario()
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await page.getByRole('button', { name: 'Before', exact: true }).focus()
  await tab()
  await expect(button).toBeFocused()
  await expect(button).toHaveCSS('outline-style', 'solid')
  await expect(button).toHaveCSS('outline-width', '2px')
  await tab()
  await expect(page.getByRole('button', { name: 'After', exact: true })).toBeFocused()
  await tab(true)
  await expect(button).toBeFocused()
})

test('delegates host focus to the native button', async ({ page, scenario }) => {
  await scenario()
  await page.locator('c2-button').evaluate((element) => (element as HTMLElement).focus())
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeFocused()
})

for (const state of ['disabled', 'running']) {
  test(`${state} blocks user activation and recovers`, async ({ page, scenario, tab }) => {
    await scenario(state)
    const button = page.getByRole('button', { name: 'Save', exact: true })
    await expect(button).toBeDisabled()
    // Actual pointer input: locator.click() would wait for a disabled button to enable.
    const bounds = await button.boundingBox()
    if (!bounds) throw new Error('Button has no bounds')
    await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    await page.getByRole('button', { name: 'Before', exact: true }).focus()
    await tab()
    // A running button stays in the Tab order, where its focus was when it was pressed; a disabled one leaves it.
    if (state === 'running') {
      await expect(button).toBeFocused()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
      await tab()
    }
    await expect(page.getByRole('button', { name: 'After', exact: true })).toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    await expect(page.getByRole('status')).toHaveText('0')
    await page.getByRole('button', { name: 'Complete operation' }).click()
    await expect(button).toBeEnabled()
    await expect(button).not.toHaveAttribute('aria-busy')
    await expect(button).not.toHaveAttribute('aria-disabled')
    await button.click()
    await expect(page.getByRole('status')).toHaveText('1')
  })
}

test('keeps the keyboard focus while running, and is pressed again from there', async ({ page, scenario }) => {
  await scenario('async')
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(button).toHaveAttribute('aria-busy', 'true')
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(button).toBeFocused()
  // The focus ring is not dimmed with the button.
  await expect(button).toHaveCSS('outline-style', 'solid')
  await expect(button).toHaveCSS('opacity', '1')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('1')
  await page.locator('c2-button').evaluate((element) => ((element as HTMLElement & { running: boolean }).running = false))
  await expect(button).toBeEnabled()
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('2')
})

for (const during of ['before the first repeat', 'between repeats']) {
  test(`one press of Enter runs a short action once, also when it ends ${during}`, async ({ page, scenario }) => {
    await scenario('async')
    const button = page.getByRole('button', { name: 'Save', exact: true })
    const count = page.getByRole('status')
    await button.focus()
    // A second `down` without an `up` is the key's auto-repeat.
    await page.keyboard.down('Enter')
    await expect(button).toHaveAttribute('aria-busy', 'true')
    if (during === 'between repeats') await page.keyboard.down('Enter')
    await page.locator('c2-button').evaluate((element) => ((element as HTMLElement & { running: boolean }).running = false))
    await expect(button).toBeEnabled()
    await page.keyboard.down('Enter')
    await page.keyboard.down('Enter')
    await expect(count).toHaveText('1')
    await page.keyboard.up('Enter')
    await page.keyboard.press('Enter')
    await expect(count).toHaveText('2')
  })
}

test('a key already held when the focus arrives runs a short action once', async ({ page, scenario }) => {
  await scenario('async')
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await page.getByRole('button', { name: 'Before', exact: true }).focus()
  await page.keyboard.down('Enter')
  await button.focus()
  for (let repeat = 0; repeat < 3; repeat++) {
    await page.keyboard.down('Enter')
    await page.locator('c2-button').evaluate((element) => ((element as HTMLElement & { running: boolean }).running = false))
    await expect(button).toBeEnabled()
  }
  await page.keyboard.up('Enter')
  await expect(page.getByRole('status')).toHaveText('1')
})

test('a Space pressed while running and released after it does not press the button', async ({ page, scenario }) => {
  await scenario('running')
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await button.focus()
  await page.keyboard.down('Space')
  await page.locator('c2-button').evaluate((element) => ((element as HTMLElement & { running: boolean }).running = false))
  await expect(button).toBeEnabled()
  await page.keyboard.up('Space')
  await expect(page.getByRole('status')).toHaveText('0')
  await page.keyboard.press('Space')
  await expect(page.getByRole('status')).toHaveText('1')
})

test('a running button leaves key presses to the shortcuts of the page', async ({ page, scenario }) => {
  await scenario('running')
  await page.evaluate(() =>
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') document.body.dataset.shortcut = `${event.ctrlKey}:${event.defaultPrevented}`
    }),
  )
  await page.getByRole('button', { name: 'Save', exact: true }).focus()
  await page.keyboard.press('Control+Enter')
  await expect(page.locator('body')).toHaveAttribute('data-shortcut', 'true:false')
  await expect(page.getByRole('status')).toHaveText('0')
})

test('a held Enter still repeats a button that does not run', async ({ page, scenario }) => {
  await scenario()
  await page.getByRole('button', { name: 'Save', exact: true }).focus()
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(page.getByRole('status')).toHaveText('2')
})

test('disabled wins over running: the button is natively disabled', async ({ page, scenario }) => {
  await scenario('running')
  await page.locator('c2-button').evaluate((element) => ((element as HTMLElement & { disabled: boolean }).disabled = true))
  const inner = page.locator('c2-button button')
  await expect(inner).toHaveAttribute('disabled', '')
  await expect(inner).not.toHaveAttribute('aria-disabled')
  await expect(inner).toHaveAttribute('aria-busy', 'true')
})

test('a click on the content of a running button reaches no listener, and the hover look stays off', async ({ page, scenario }) => {
  await scenario('themed')
  await page.locator('c2-button').evaluate((element) => {
    element.innerHTML = '<span id="label">Save</span>'
    ;(element as HTMLElement & { running: boolean }).running = true
    for (const target of [element, element.firstElementChild!]) target.addEventListener('click', () => element.setAttribute('data-clicked', ''))
  })
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await page.locator('#label').click({ force: true })
  await expect(page.locator('c2-button')).not.toHaveAttribute('data-clicked')
  await expect(button).toHaveCSS('background-color', 'rgb(20, 30, 40)')
  await expect(page.getByRole('status')).toHaveText('0')
})

test('prevents duplicate saves while an operation is pending', async ({ page, scenario }) => {
  await scenario('async')
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await button.click()
  await expect(button).toBeDisabled()
  await expect(button).toHaveAttribute('aria-busy', 'true')
  await expect(page.locator('[part="running-icon"] svg')).toBeVisible()
  const bounds = await button.boundingBox()
  if (!bounds) throw new Error('Button has no bounds')
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await expect(page.getByRole('status')).toHaveText('1')
  await page.getByRole('button', { name: 'Complete operation' }).click()
  await expect(button).toBeEnabled()
  await expect(page.locator('[part="running-icon"]')).toHaveCount(0)
  await button.click()
  await expect(page.getByRole('status')).toHaveText('2')
})

test('reflects application-controlled toggle selection', async ({ page, scenario }) => {
  await scenario('toggle')
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('c2-button')).toHaveAttribute('selected', '')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('c2-button')).not.toHaveAttribute('selected')
})

test('selected alone announces pressed and does not change itself on click', async ({ page, scenario }) => {
  await scenario('selected')
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
})

test('renders decorative prefix and suffix without changing the accessible name', async ({ page, scenario }) => {
  await scenario('icons')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
  await expect(page.getByTestId('prefix-icon')).toBeVisible()
  await expect(page.getByTestId('suffix-icon')).toBeVisible()
})

test('replaces prefix with the custom running icon and restores it', async ({ page, scenario }) => {
  await scenario('custom-running')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('prefix-icon')).not.toBeVisible()
  await expect(page.getByTestId('running-icon')).toBeVisible()
  await expect(page.getByTestId('suffix-icon')).toBeVisible()
  await page.getByRole('button', { name: 'Complete operation' }).click()
  await expect(page.getByTestId('prefix-icon')).toBeVisible()
  await expect(page.getByTestId('running-icon')).not.toBeVisible()
})

test('applies consumer theme variables to size, shadow, hover, focus and selected state', async ({ page, scenario, tab }) => {
  await scenario('themed')
  const button = page.getByRole('button', { name: 'Save', exact: true })
  await expect(button).toHaveCSS('height', '48px')
  await expect(button).toHaveCSS('border-radius', '24px')
  await expect(button).toHaveCSS('background-color', 'rgb(20, 30, 40)')
  await expect(button).toHaveCSS('box-shadow', 'rgb(1, 2, 3) 0px 2px 4px 0px')
  await button.hover()
  await expect(button).toHaveCSS('background-color', 'rgb(40, 50, 60)')
  await expect(button).toHaveCSS('box-shadow', 'rgb(4, 5, 6) 0px 6px 12px 0px')
  await page.getByRole('button', { name: 'Before', exact: true }).focus()
  await tab()
  await expect(button).toHaveCSS('outline-width', '3px')
  await expect(button).toHaveCSS('outline-color', 'rgb(100, 20, 150)')
  await page.locator('c2-button').evaluate((element) => element.setAttribute('selected', ''))
  await expect(button).toHaveCSS('background-color', 'rgb(60, 70, 80)')
  await button.hover()
  await expect(button).toHaveCSS('box-shadow', 'rgb(7, 8, 9) 0px 1px 2px 0px')
  await page.locator('c2-button').evaluate((element) => {
    element.removeAttribute('selected')
    element.setAttribute('disabled', '')
  })
  await button.hover()
  await expect(button).toHaveCSS('box-shadow', 'rgb(1, 2, 3) 0px 2px 4px 0px')
})

test('submits and resets its associated form with native button types', async ({ page, scenario }) => {
  await scenario('form')
  const input = page.getByRole('textbox')
  await input.fill('Updated rule')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status')).toHaveText('Updated rule:save')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(input).toHaveValue('Alert rule')
  await expect(page.getByRole('status')).toHaveText('Alert rule')
  await expect
    .poll(() => page.locator('c2-button#subject').evaluate((element) => (element as HTMLElement & { form: HTMLFormElement | null }).form?.id))
    .toBe('test-form')
})

test('click() activates the button as a native button: it submits its form, and does nothing while running', async ({ page, scenario }) => {
  await scenario('form')
  const save = page.locator('c2-button', { hasText: 'Save' })
  await page.getByRole('textbox').fill('Updated rule')
  await save.evaluate((element) => (element as HTMLElement).click())
  await expect(page.getByRole('status')).toHaveText('Updated rule:save')
  await page.getByRole('textbox').fill('Busy')
  await save.evaluate(async (element) => {
    element.toggleAttribute('running', true)
    await (element as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete
    ;(element as HTMLElement).click()
  })
  await expect(page.getByRole('status')).toHaveText('Updated rule:save')
})
