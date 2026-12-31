import { test, expect, props, watch, accessible } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

const events = async (page: Page, index = 0) => JSON.parse((await page.locator('c2-search-field').nth(index).getAttribute('data-events')) ?? '[]')

test('typing fires one debounced search, and Enter fires at once', async ({ page, renderScenario }) => {
  await renderScenario('<c2-search-field placeholder="Search issues" debounce="200"></c2-search-field>')
  const host = page.locator('c2-search-field')
  await watch(host, 'search')
  const input = page.getByRole('searchbox', { name: 'Search issues' })
  await input.click()
  await page.keyboard.type('bug')
  await expect.poll(() => events(page)).toEqual([{ value: 'bug', trigger: 'input' }])
  await page.keyboard.type('s')
  await page.keyboard.press('Enter')
  // Enter cancels the pending debounce, so "bugs" is searched once.
  await expect
    .poll(() => events(page))
    .toEqual([
      { value: 'bug', trigger: 'input' },
      { value: 'bugs', trigger: 'submit' },
    ])
  await page.waitForTimeout(300)
  expect(await events(page)).toHaveLength(2)
  await expect(host).toHaveJSProperty('value', 'bugs')
})

test('debounce="0" searches on every keystroke and re-dispatches input', async ({ page, renderScenario }) => {
  await renderScenario('<c2-search-field debounce="0"></c2-search-field>')
  const host = page.locator('c2-search-field')
  await watch(host, 'search')
  await page.locator('main').evaluate((main) => {
    main.dataset.log = ''
    main.addEventListener('input', () => (main.dataset.log += 'input;'))
  })
  await page.getByRole('searchbox', { name: 'Search' }).click()
  await page.keyboard.type('ab')
  expect((await events(page)).map((event: { value: string }) => event.value)).toEqual(['a', 'ab'])
  await expect(page.locator('main')).toHaveAttribute('data-log', 'input;input;')
})

test('the clear button and Escape empty the field and search for nothing', async ({ page, renderScenario }) => {
  await renderScenario('<c2-search-field value="draft" aria-label="Find"></c2-search-field>')
  const host = page.locator('c2-search-field')
  await watch(host, 'search')
  await page.locator('main').evaluate((main) => {
    main.dataset.log = ''
    for (const type of ['clear', 'input', 'change']) main.addEventListener(type, () => (main.dataset.log += `${type};`))
  })
  const input = page.getByRole('searchbox', { name: 'Find' })
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(page.getByRole('button', { name: 'Clear search' })).toHaveCount(0)
  await expect(page.locator('main')).toHaveAttribute('data-log', 'clear;input;change;')
  expect(await events(page)).toEqual([{ value: '', trigger: 'clear' }])

  // Escape clears a query that was searched.
  await page.keyboard.type('x')
  await expect
    .poll(() => events(page))
    .toEqual([
      { value: '', trigger: 'clear' },
      { value: 'x', trigger: 'input' },
    ])
  await page.keyboard.press('Escape')
  await expect(input).toHaveValue('')
  await expect
    .poll(() => events(page))
    .toEqual([
      { value: '', trigger: 'clear' },
      { value: 'x', trigger: 'input' },
      { value: '', trigger: 'clear' },
    ])

  // Clearing a query whose search never ran leaves the last search (empty) standing: no duplicate event.
  await page.keyboard.type('y')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  expect(await events(page)).toHaveLength(3)
})

test('escape="none" keeps the query and leaves Escape to the container', async ({ page, renderScenario }) => {
  await renderScenario('<div class="find-bar"><c2-search-field value="draft" escape="none" aria-label="Find"></c2-search-field></div>')
  await page.locator('.find-bar').evaluate((bar) => {
    bar.addEventListener('keydown', (event) => {
      if ((event as KeyboardEvent).key === 'Escape') bar.dataset.escape = 'reached'
    })
  })
  const input = page.getByRole('searchbox', { name: 'Find' })
  await input.focus()
  await page.keyboard.press('Escape')
  await expect(input).toHaveValue('draft')
  // The key bubbled on to the container, so a find bar can close on it without a capture listener.
  await expect(page.locator('.find-bar')).toHaveAttribute('data-escape', 'reached')
})

test('a shortcut focuses the field and shows a hint while it is empty and unfocused', async ({ page, renderScenario }) => {
  await renderScenario('<input aria-label="Other"><c2-search-field shortcut="/, mod+k"></c2-search-field>')
  const input = page.getByRole('searchbox', { name: 'Search' })
  const hint = page.locator('c2-search-field kbd')
  await expect(hint).toHaveText('/')
  await expect(input).toHaveAttribute('aria-keyshortcuts', /\//)

  await page.locator('body').click()
  await page.keyboard.press('/')
  await expect(input).toBeFocused()
  await expect(hint).toBeHidden()
  await expect(input).toHaveValue('')

  // A bare key is typing inside another field.
  await page.getByRole('textbox', { name: 'Other' }).click()
  await page.keyboard.press('/')
  await expect(page.getByRole('textbox', { name: 'Other' })).toHaveValue('/')
  // A chord works from anywhere.
  await page.keyboard.press('ControlOrMeta+k')
  await expect(input).toBeFocused()
})

test('form reset lets the same query be searched again', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-search-field name="q" debounce="0"></c2-search-field></form>')
  const host = page.locator('c2-search-field')
  await watch(host, 'search')
  const input = page.getByRole('searchbox', { name: 'Search' })
  await input.click()
  await page.keyboard.type('a')
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(input).toHaveValue('')
  await page.keyboard.type('a')
  expect(await events(page)).toEqual([
    { value: 'a', trigger: 'input' },
    { value: 'a', trigger: 'input' },
  ])
})

test('an app setting value lets the same query be searched again', async ({ page, renderScenario }) => {
  await renderScenario('<c2-search-field debounce="0"></c2-search-field>')
  const host = page.locator('c2-search-field')
  await watch(host, 'search')
  const input = page.getByRole('searchbox', { name: 'Search' })
  await input.click()
  await page.keyboard.type('a')
  // A "Clear filters" button in the app empties the field from code.
  await host.evaluate((el) => ((el as HTMLElement & { value: string }).value = ''))
  await expect(input).toHaveValue('')
  await page.keyboard.type('a')
  expect(await events(page)).toEqual([
    { value: 'a', trigger: 'input' },
    { value: 'a', trigger: 'input' },
  ])
})

test('submits the query with its form and resets to the authored value', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-search-field name="q" value="open"></c2-search-field><button type="reset">Reset</button></form>')
  const read = () => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('q'))
  expect(await read()).toBe('open')
  await page.getByRole('searchbox', { name: 'Search' }).fill('closed')
  expect(await read()).toBe('closed')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveValue('open')
})

test('disabled ignores the shortcut and leaves the query out of the form', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-search-field name="q" value="x" shortcut="mod+k" disabled></c2-search-field></form>')
  const input = page.getByRole('searchbox', { name: 'Search' })
  await expect(input).toBeDisabled()
  await expect(page.locator('c2-search-field')).toHaveState('disabled')
  await page.keyboard.press('ControlOrMeta+k')
  await expect(input).not.toBeFocused()
  expect(await page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).has('q'))).toBe(false)
})

test('the search icon, the spinner and the clear button are hidden through their parts, with their gaps', async ({ page, renderScenario }) => {
  await renderScenario(
    `<style>
      .bare::part(search-icon), .bare::part(spinner), .bare::part(clear-button) { display: none }
    </style><c2-search-field aria-label="Issues" value="label"></c2-search-field>`,
  )
  const host = page.locator('c2-search-field')
  const field = host.locator('.field')
  const input = host.locator('input')
  const icon = host.locator('.icon')
  const spinner = host.locator('.spinner')
  const clear = page.getByRole('button', { name: 'Clear search' })
  // The space between the content box of `outer` and `inner`, at the start and at the end.
  const insets = async (outer: typeof field, inner: typeof field) =>
    outer.evaluate(
      (box, content) => {
        const [a, b, style] = [box.getBoundingClientRect(), content!.getBoundingClientRect(), getComputedStyle(box)]
        const start = b.left - a.left - parseFloat(style.paddingLeft) - parseFloat(style.borderLeftWidth)
        const end = a.right - b.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth)
        // Subpixel rounding can produce -0, which describes the same zero-width gap.
        return [Math.round(start) + 0, Math.round(end) + 0]
      },
      await inner.elementHandle(),
    )

  await input.focus()
  for (const part of [icon, clear]) await expect(part).toBeVisible()
  const [start, end] = await insets(field, input)
  expect(start).toBeGreaterThan(0)
  expect(end).toBeGreaterThan(0)

  await host.evaluate((element) => element.classList.add('bare'))
  for (const part of [icon, clear]) await expect(part).toBeHidden()
  // The input fills the field from padding to padding.
  expect(await insets(field, input)).toEqual([0, 0])

  // The spinner that replaces the icon while loading goes the same way.
  await props(host, { loading: true })
  await expect(host).toHaveState('loading')
  await expect(spinner).toBeHidden()
  expect(await insets(field, input)).toEqual([0, 0])
  await host.evaluate((element) => element.classList.remove('bare'))
  await expect(spinner).toBeVisible()
})

test('loading swaps the icon for a spinner and marks the field busy', async ({ page, renderScenario }) => {
  await renderScenario('<c2-search-field></c2-search-field>')
  const host = page.locator('c2-search-field')
  await props(host, { loading: true })
  await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('aria-busy', 'true')
  await expect(host).toHaveState('loading')
  await expect(host.locator('.spinner')).toBeVisible()
})

test('has no axe violations', async ({ page, renderScenario }) => {
  await renderScenario('<c2-search-field placeholder="Search" shortcut="mod+k" value="label"></c2-search-field>')
  await accessible(page)
})

test('the built-in labels follow the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-search-field value="label"></c2-search-field></div>')
  await expect(page.getByRole('searchbox', { name: 'Rechercher', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Effacer la recherche', exact: true })).toBeVisible()
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(page.getByRole('searchbox', { name: 'Tìm kiếm', exact: true })).toBeVisible()
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'de'))
  await expect(page.getByRole('button', { name: 'Clear search', exact: true })).toBeVisible()
})
