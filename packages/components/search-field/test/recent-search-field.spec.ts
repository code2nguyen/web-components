import { test, expect, props, watch, accessible } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

const events = async (page: Page, index = 0) => JSON.parse((await page.locator('c2-recent-search-field').nth(index).getAttribute('data-events')) ?? '[]')

test('Escape that closes the recent searches stops there, and the next one reaches the container', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div class="bar"><c2-recent-search-field value="draft" escape="none" recent="draft one;draft two" aria-label="Find"></c2-recent-search-field></div>',
  )
  await page.locator('.bar').evaluate((bar) => {
    bar.dataset.escapes = '0'
    bar.addEventListener('keydown', (event) => {
      if ((event as KeyboardEvent).key === 'Escape') bar.dataset.escapes = String(Number(bar.dataset.escapes) + 1)
    })
  })
  const input = page.getByRole('combobox', { name: 'Find' })
  await input.click()
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  // A find bar or dialog around the field must not close with the panel.
  await page.keyboard.press('Escape')
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.bar')).toHaveAttribute('data-escapes', '0')
  await page.keyboard.press('Escape')
  await expect(page.locator('.bar')).toHaveAttribute('data-escapes', '1')
  await expect(input).toHaveValue('draft')
})

test('recent searches open on focus, follow the arrow keys and run on Enter', async ({ page, renderScenario }) => {
  await renderScenario('<c2-recent-search-field recent="label:bug;assignee:me;is:open"></c2-recent-search-field>')
  const host = page.locator('c2-recent-search-field')
  await watch(host, 'search')
  const input = page.getByRole('combobox', { name: 'Search' })
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await input.click()
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  await expect(host).toHaveState('expanded')
  const options = page.getByRole('option')
  await expect(options).toHaveText(['label:bug', 'assignee:me', 'is:open'])

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')
  await expect(input).toHaveAttribute('aria-activedescendant', 'recent-1')
  await page.keyboard.press('Enter')
  await expect(input).toHaveValue('assignee:me')
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  expect(await events(page)).toEqual([{ value: 'assignee:me', trigger: 'recent' }])

  // Escape closes the panel before it clears anything.
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(input).toHaveAttribute('aria-expanded', 'false')
})

test('typing narrows the recent searches and a click runs one', async ({ page, renderScenario }) => {
  await renderScenario('<c2-recent-search-field recent="label:bug;assignee:me;label:docs"></c2-recent-search-field>')
  const host = page.locator('c2-recent-search-field')
  await watch(host, 'search')
  await page.getByRole('combobox', { name: 'Search' }).click()
  await page.keyboard.type('label')
  await expect(page.getByRole('option')).toHaveText(['label:bug', 'label:docs'])
  await expect(page.getByRole('option').first().locator('mark')).toHaveText('label')
  await page.getByRole('option', { name: 'label:docs' }).click()
  await expect(page.getByRole('combobox', { name: 'Search' })).toHaveValue('label:docs')
  await expect(page.getByRole('combobox', { name: 'Search' })).toBeFocused()
  await expect.poll(() => events(page)).toContainEqual({ value: 'label:docs', trigger: 'recent' })
})

test('history-key records committed searches, persists them and clears them', async ({ page, renderScenario }) => {
  await page.goto('/packages/components/search-field/test/scenarios.html')
  await page.evaluate(() => localStorage.removeItem('c2n-search-history:issues'))
  await renderScenario('<c2-recent-search-field history-key="issues" recent-limit="2"></c2-recent-search-field>')
  const host = page.locator('c2-recent-search-field')
  await watch(host, 'recent-change')
  const input = page.getByRole('combobox', { name: 'Search' })
  await input.click()
  for (const query of ['one', 'two', 'three']) {
    await page.keyboard.type(query)
    await page.keyboard.press('Enter')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('Backspace')
  }
  await expect(page.getByRole('option')).toHaveText(['three', 'two'])
  expect(await page.evaluate(() => localStorage.getItem('c2n-search-history:issues'))).toBe('["three","two"]')
  expect((await events(page)).at(-1)).toEqual({ recent: ['three', 'two'] })

  // A new field with the same key starts from the stored list.
  await renderScenario('<c2-recent-search-field history-key="issues"></c2-recent-search-field>')
  await page.getByRole('combobox', { name: 'Search' }).click()
  await expect(page.getByRole('option')).toHaveText(['three', 'two'])
  await page.getByRole('button', { name: 'Clear recent searches' }).click()
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Search' })).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => localStorage.getItem('c2n-search-history:issues'))).toBeNull()
})

test('the recent-searches Clear button is reachable from the keyboard', async ({ page, renderScenario }) => {
  await renderScenario('<c2-recent-search-field recent="label:bug;is:open"></c2-recent-search-field>')
  const input = page.getByRole('combobox', { name: 'Search' })
  await input.click()
  await page.keyboard.press('Tab')
  const clear = page.getByRole('button', { name: 'Clear recent searches' })
  await expect(clear).toBeFocused()
  // Focus on the button keeps the panel open.
  await expect(page.getByRole('option')).toHaveCount(2)
  // Escape there closes the panel and returns to the field.
  await page.keyboard.press('Escape')
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('ArrowDown')
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Tab')
  await expect(clear).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('option')).toHaveCount(0)
  // With no recent searches left the field is a plain searchbox again.
  await expect(page.getByRole('searchbox', { name: 'Search' })).toBeFocused()
})

test('switching history-key loads that key and never carries over the previous list', async ({ page, renderScenario }) => {
  await page.goto('/packages/components/search-field/test/scenarios.html')
  await page.evaluate(() => {
    localStorage.setItem('c2n-search-history:a', '["from a"]')
    localStorage.removeItem('c2n-search-history:b')
  })
  await renderScenario('<c2-recent-search-field history-key="a" recent="seed"></c2-recent-search-field>')
  const host = page.locator('c2-recent-search-field')
  await expect(host).toHaveJSProperty('recent', ['from a'])
  await props(host, { historyKey: 'b' })
  await expect(host).toHaveJSProperty('recent', [])
  await props(host, { historyKey: 'a' })
  await expect(host).toHaveJSProperty('recent', ['from a'])
})

test('a slotted recent-icon is drawn in every recent search, not only the first', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-recent-search-field recent="label:bug;assignee:me;is:open"><svg slot="recent-icon" class="star" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"></circle></svg></c2-recent-search-field>',
  )
  await page.getByRole('combobox', { name: 'Search' }).click()
  const options = page.getByRole('option')
  await expect(options).toHaveCount(3)
  for (let index = 0; index < 3; index++) {
    const icon = options.nth(index).locator('.option-icon > svg.star')
    await expect(icon).toBeVisible()
    // Sized like the built-in clock, whatever the row (polled: the panel scales in as it opens).
    await expect.poll(async () => Math.round((await icon.boundingBox())?.width ?? 0)).toBe(16)
  }
})

test('it is a search field: typing searches after a pause, a shortcut focuses it, and the clear button empties it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-recent-search-field shortcut="mod+k" debounce="500" recent="is:open"></c2-recent-search-field>')
  const host = page.locator('c2-recent-search-field')
  await watch(host, 'search')
  const input = page.getByRole('combobox', { name: 'Search' })
  await page.keyboard.press('ControlOrMeta+k')
  await expect(input).toBeFocused()
  // The pause is long enough for a busy machine, which can take a while between two letters.
  await page.keyboard.type('bug')
  await expect.poll(() => events(page)).toEqual([{ value: 'bug', trigger: 'input' }])
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(input).toHaveValue('')
  await expect.poll(() => events(page)).toContainEqual({ value: '', trigger: 'clear' })
  // An empty focused field offers the recent searches again.
  await expect(page.getByRole('option')).toHaveText(['is:open'])
})

test('the recent icons and the Clear button are hidden through their parts, with their gaps', async ({ page, renderScenario }) => {
  await renderScenario(
    `<style>
      .bare::part(recent-icon), .bare::part(clear-recent-button) { display: none }
    </style><c2-recent-search-field aria-label="Issues" recent="label:bug;label:docs"></c2-recent-search-field>`,
  )
  const host = page.locator('c2-recent-search-field')
  await page.getByRole('combobox', { name: 'Issues' }).focus()
  const option = host.locator('.option').first()
  const icon = option.locator('.option-icon')
  const clearRecent = page.getByRole('button', { name: 'Clear recent searches' })
  await expect(icon).toBeVisible()
  await expect(clearRecent).toBeVisible()
  const inset = () =>
    option.evaluate((row) => {
      const text = row.querySelector('.option-text')!.getBoundingClientRect()
      return Math.round(text.left - row.getBoundingClientRect().left - parseFloat(getComputedStyle(row).paddingLeft)) + 0
    })
  expect(await inset()).toBeGreaterThan(0)
  await host.evaluate((element) => element.classList.add('bare'))
  await expect(icon).toBeHidden()
  await expect(clearRecent).toBeHidden()
  // A recent search now starts at its row's padding.
  expect(await inset()).toBe(0)
})

test('has no axe violations closed and open', async ({ page, renderScenario }) => {
  await renderScenario('<c2-recent-search-field recent="label:bug;is:open" aria-label="Issues"></c2-recent-search-field>')
  await accessible(page)
  await page.getByRole('combobox', { name: 'Issues' }).click()
  await expect(page.getByRole('listbox')).toBeVisible()
  await accessible(page)
})

test('the built-in labels follow the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-recent-search-field recent="label:bug;is:open"></c2-recent-search-field></div>')
  // The name of the field is the search field's own message.
  const input = page.getByRole('combobox', { name: 'Rechercher', exact: true })
  await input.click()
  await expect(page.getByRole('listbox', { name: 'Recherches récentes', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Effacer les recherches récentes', exact: true })).toHaveText('Effacer')
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(page.getByRole('listbox', { name: 'Tìm kiếm gần đây', exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Tìm kiếm', exact: true })).toBeAttached()
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'de'))
  await expect(page.getByRole('listbox', { name: 'Recent searches', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Clear recent searches', exact: true })).toHaveText('Clear')
})

test('its form submits the query, and it still searches and opens after it is moved in the page', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-recent-search-field name="q" recent="label:bug;is:open" shortcut="mod+k"></c2-recent-search-field></form>')
  const host = page.locator('c2-recent-search-field')
  await host.evaluate((element) => {
    const form = element.parentElement!
    element.remove()
    form.append(element)
  })
  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('option', { name: 'is:open' }).click()
  await expect(page.getByRole('combobox', { name: 'Search' })).toHaveValue('is:open')
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('q'))).toBe('is:open')
})
