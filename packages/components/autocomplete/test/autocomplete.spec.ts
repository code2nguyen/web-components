import { checkDataRequests } from '../../../../tests/data-requests'
import type { Page } from '@playwright/test'
import { accessible, expect, slotPresenceMatrix } from '../../../../tests/component-fixture'
import type { Autocomplete } from '../src/autocomplete'
import { test } from './fixture'

const options = (page: Page) => page.locator('c2-autocomplete c2-list-item')

test('header presence reconciles initially and after later mutations', async ({ page, renderScenario }) => {
  const header = page.locator('c2-autocomplete').locator('.panel-header')
  await slotPresenceMatrix(page, renderScenario, {
    markup: '<c2-autocomplete><span slot="header" data-slot-presence-probe>Suggestions</span></c2-autocomplete>',
    host: 'c2-autocomplete',
    slot: 'header',
    assertPresent: async (present) => (present ? expect(header).not.toHaveAttribute('hidden', '') : expect(header).toHaveAttribute('hidden', '')),
  })
})

test('filters label and description fields, then selects with the keyboard', async ({ page, scenario }) => {
  await scenario('local')
  const host = page.locator('c2-autocomplete')
  const input = page.getByRole('combobox', { name: 'Search destinations' })

  await input.fill('par')
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  await expect(options(page)).toHaveCount(4)
  await expect(options(page).first()).toHaveHostAria('role', 'option')

  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(host).toHaveJSProperty('value', 'paris-texas')
  await expect(host).toHaveAttribute('data-selected', /"value":"paris-texas"/)
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await accessible(page)
})

test('keeps suggestions open when the input is clicked with an existing query', async ({ page, scenario }) => {
  await scenario('local')
  const input = page.getByRole('combobox', { name: 'Search destinations' })

  await input.fill('par')
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  await input.click()
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  await expect(options(page)).toHaveCount(4)

  await page.mouse.click(5, 5)
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await input.click()
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  await input.press('Escape')
  await expect(input).toHaveAttribute('aria-expanded', 'false')
})

test('replaces the input with the label of an object row that has no item key', async ({ page, scenario }) => {
  await scenario('local')
  const host = page.locator('c2-autocomplete')
  await host.evaluate((element) => {
    const autocomplete = element as Autocomplete
    autocomplete.itemKey = ''
    autocomplete.labelField = ''
    autocomplete.descriptionField = ''
    autocomplete.suggestions = [{ label: 'Paris' }, { label: 'Parma' }]
  })

  await page.getByRole('combobox').fill('par')
  await options(page).filter({ hasText: 'Parma' }).click()
  await expect(host).toHaveJSProperty('value', 'Parma')
  await expect(host).toHaveAttribute('data-selected', /"value":"Parma","item":\{"label":"Parma"\},"index":1/)
})

test('preserves the query and reuses its results when selection behavior is preserve', async ({ page, scenario }) => {
  await scenario('preserve')
  const host = page.locator('c2-autocomplete')
  const input = page.getByRole('combobox', { name: 'Search destinations' })

  await input.fill('airport')
  await options(page)
    .filter({ hasText: /Charles de Gaulle Airport/ })
    .click()
  await expect(host).toHaveJSProperty('value', 'airport')
  await expect(host).toHaveAttribute('data-selected', /"value":"cdg"/)
  await expect(input).toHaveAttribute('aria-expanded', 'false')

  await input.click()
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  await expect(options(page).filter({ hasText: /Charles de Gaulle Airport/ })).toBeVisible()
})

test('loads remote suggestions and aborts a stale request', async ({ page, scenario }) => {
  await scenario('remote')
  const host = page.locator('c2-autocomplete')
  const input = page.getByRole('combobox')

  await input.fill('paris')
  await expect(input).toHaveAttribute('aria-activedescendant', /option-0$/)
  await input.fill('p')
  await expect(page.getByRole('status')).toHaveText('Loading suggestions…')
  await expect(input).not.toHaveAttribute('aria-activedescendant')
  await input.fill('par')
  await expect(host).toHaveAttribute('data-aborted', 'p')
  await expect(options(page)).toHaveCount(3)
  await expect(host).toHaveAttribute('data-request', 'par')
})

test('reuses the last successful remote results when reopening an unchanged query', async ({ page, scenario }) => {
  await scenario('remote')
  const host = page.locator('c2-autocomplete')
  const input = page.getByRole('combobox')

  await input.fill('par')
  await expect(options(page)).toHaveCount(3)
  await expect(host).toHaveAttribute('data-request-count', '1')

  await page.mouse.click(5, 5)
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await input.click()

  await expect(host).toHaveAttribute('data-request-count', '1')
  await expect(options(page)).toHaveCount(3)
  await expect(page.getByRole('status')).toHaveCount(0)

  await host.evaluate((element) => (element as Autocomplete).load())
  await expect(host).toHaveAttribute('data-request-count', '2')
})

test('the clear button is hidden through its part, with its gap', async ({ page, scenario }) => {
  await scenario('local')
  const host = page.locator('c2-autocomplete')
  const input = page.getByRole('combobox', { name: 'Search destinations' })
  const clear = page.getByRole('button', { name: 'Clear' })
  await input.fill('par')
  await expect(clear).toBeVisible()
  const field = host.locator('.field')
  // What is left between the end of the input and the end of the field.
  const trailing = async () => {
    const [outer, text] = [await field.boundingBox(), await input.boundingBox()]
    return outer!.x + outer!.width - (text!.x + text!.width)
  }
  const padding = await field.evaluate((element) => parseFloat(getComputedStyle(element).paddingRight) + parseFloat(getComputedStyle(element).borderRightWidth))
  const buttonWidth = (await clear.boundingBox())!.width
  expect(await trailing()).toBeGreaterThan(padding + buttonWidth)

  await page.addStyleTag({ content: 'c2-autocomplete::part(clear-button) { display: none }' })
  await expect(clear).toBeHidden()
  // Neither the button's width nor its gap stays: the input ends at the field's padding.
  expect(await trailing()).toBeCloseTo(padding, 0)
})

test('supports pointer selection, clear, query events and form submission', async ({ page, scenario }) => {
  await scenario('form')
  const host = page.locator('c2-autocomplete')
  const input = page.getByRole('combobox')

  await input.fill('airport')
  await options(page)
    .filter({ hasText: /Charles de Gaulle Airport/ })
    .click()
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('destination'))).toBe('cdg')

  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(host).toHaveJSProperty('value', '')
  await expect(host).toHaveAttribute('data-query', '')
})

test('shows the empty state and disabled state', async ({ page, scenario }) => {
  await scenario('empty')
  await page.getByRole('combobox').fill('nowhere')
  await expect(page.getByRole('status')).toHaveText('No suggestions found.')

  await scenario('disabled')
  await expect(page.getByRole('combobox')).toBeDisabled()
  await expect(page.getByRole('combobox')).toHaveAttribute('aria-expanded', 'false')
})

test('composes list items around renderItem content between header and footer slots', async ({ page, scenario }) => {
  await scenario('custom')
  const host = page.locator('c2-autocomplete')
  await page.getByRole('combobox').fill('platform')

  await expect(host.locator('c2-list')).toBeVisible()
  await expect(host.locator('c2-list-item')).toHaveCount(1)
  await expect(page.getByText('People directory')).toBeVisible()
  await expect(page.getByText('View all people')).toBeVisible()
  await expect(options(page).filter({ hasText: /Ada Lovelace\s*Platform/ })).toBeVisible()

  await options(page)
    .filter({ hasText: /Ada Lovelace\s*Platform/ })
    .click()
  await expect(host).toHaveJSProperty('value', '7')
  await expect(host).toHaveAttribute('data-selected', /"id":7/)
})

test('consumer-owned slot content remains directly styleable', async ({ page, scenario }) => {
  await scenario('local')
  const slots = ['clear-icon', 'empty', 'error', 'footer', 'header', 'loading', 'prefix-icon', 'suffix-icon']
  await page.locator('c2-autocomplete').evaluate((host, names) => {
    for (const name of names) host.insertAdjacentHTML('beforeend', `<span class="slot-probe" slot="${name}">${name}</span>`)
  }, slots)
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)')))
  await expect(page.locator('.slot-probe')).toHaveCount(slots.length)
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(slots.map(() => 'rgb(1, 2, 3)'))
})

test('the option, description and list variables reach the composed c2-list and its rows', async ({ page, scenario }) => {
  await scenario('local')
  await page.locator('c2-autocomplete').evaluate((element: Autocomplete) => {
    element.style.setProperty('--c2-autocomplete__list--padding', '13px')
    element.style.setProperty('--c2-autocomplete__option--min-height', '57px')
    element.style.setProperty('--c2-autocomplete__option--padding-left', '21px')
    element.style.setProperty('--c2-autocomplete__option--gap', '17px')
    element.style.setProperty('--c2-autocomplete__option--border-radius', '9px')
    element.style.setProperty('--c2-autocomplete__option__active--background', 'rgb(1, 2, 3)')
    element.style.setProperty('--c2-autocomplete__option__active--color', 'rgb(250, 251, 252)')
    element.style.setProperty('--c2-autocomplete__description--color', 'rgb(40, 50, 60)')
    element.style.setProperty('--c2-autocomplete__description--font-size', '15px')
  })
  await page.getByRole('combobox', { name: 'Search destinations' }).fill('par')
  await expect(page.locator('c2-autocomplete c2-list')).toHaveCSS('padding-top', '13px')
  const row = options(page).nth(1)
  await row.hover()
  const box = row.locator('.c2-list-item')
  await expect(box).toHaveCSS('min-height', '57px')
  await expect(box).toHaveCSS('padding-left', '21px')
  await expect(box).toHaveCSS('gap', '17px')
  await expect(box).toHaveCSS('border-top-left-radius', '9px')
  // The pointer makes the row active: it is the list's selected row, hovered.
  await expect(box).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await expect(box).toHaveCSS('color', 'rgb(250, 251, 252)')
  const description = options(page).first().locator('.c2-list-item__description')
  await expect(description).toHaveCSS('font-size', '15px')
  await expect(description).toHaveCSS('color', 'rgb(40, 50, 60)')
})

test('hides the header and footer when the panel has little room, and shows them again when it has enough', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 400, height: 200 })
  await renderScenario(`<c2-autocomplete aria-label="People" suggestions='["Ada","Alan","Grace"]'>
    <span slot="header">People</span>
    <span slot="footer">Invite</span>
  </c2-autocomplete>`)
  const host = page.locator('c2-autocomplete')
  const header = host.locator('.panel-header')
  const footer = host.locator('.panel-footer')

  await page.getByRole('combobox', { name: 'People' }).fill('a')
  await expect(options(page).first()).toBeVisible()
  await expect(header).toBeHidden()
  await expect(footer).toBeHidden()

  await page.setViewportSize({ width: 400, height: 700 })
  await expect(header).toBeVisible()
  await expect(footer).toBeVisible()
})

test('a long empty message scrolls inside a short panel instead of being cut off', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 400, height: 260 })
  await renderScenario(`<c2-autocomplete aria-label="People" show-empty suggestions='["Ada","Alan","Grace"]'>
    <div slot="empty">${Array.from({ length: 12 }, (_, i) => `<p>Help line ${i + 1}</p>`).join('')}</div>
  </c2-autocomplete>`)
  await page.getByRole('combobox', { name: 'People' }).fill('nowhere')
  const status = page.locator('c2-autocomplete').locator('.status')
  await expect(status).toBeVisible()
  await expect.poll(() => status.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
  // The user's wheel, not a script: a clipped (`overflow: hidden`) message would not move under it.
  const box = (await status.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(async () => {
    await page.mouse.wheel(0, 400)
    await expect(page.getByText('Help line 12')).toBeInViewport({ timeout: 500 })
  }).toPass()
  expect(await status.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
})

test('Tab from the input leaves the autocomplete even while a long message scrolls in the panel', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 400, height: 260 })
  await renderScenario(`<c2-autocomplete aria-label="People" show-empty suggestions='["Ada","Alan","Grace"]'>
    <div slot="empty">${Array.from({ length: 12 }, (_, i) => `<p>Help line ${i + 1}</p>`).join('')}</div>
  </c2-autocomplete><button>After</button>`)
  await page.getByRole('combobox', { name: 'People' }).fill('nowhere')
  await expect(page.locator('c2-autocomplete').locator('.status')).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'After' })).toBeFocused()
})

test('ArrowUp on a closed panel opens it on the last option, scrolled into view', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 400, height: 400 })
  const names = Array.from({ length: 40 }, (_, i) => `Name ${String(i + 1).padStart(2, '0')}`)
  await renderScenario(`<c2-autocomplete aria-label="People" min-query-length="0" suggestions='${JSON.stringify(names)}'></c2-autocomplete>`)
  const input = page.getByRole('combobox', { name: 'People' })
  await input.focus()
  await input.press('Escape')
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await input.press('ArrowUp')
  await expect(input).toHaveAttribute('aria-expanded', 'true')
  const last = options(page).last()
  await expect(input).toHaveAttribute('aria-activedescendant', (await last.getAttribute('id'))!)
  await expect(last).toBeInViewport()
})

test('a short list keeps the header and footer in a space a full list would not', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 400, height: 240 })
  await renderScenario(`<c2-autocomplete aria-label="People" suggestions='["Ada","Alan","Grace"]'>
    <span slot="header">People</span>
    <span slot="footer">Invite</span>
  </c2-autocomplete>`)
  const host = page.locator('c2-autocomplete')
  const input = page.getByRole('combobox', { name: 'People' })

  await input.fill('a')
  await expect(options(page)).toHaveCount(3)
  await expect(host.locator('.panel-header')).toBeHidden()

  await input.fill('gr')
  await expect(options(page)).toHaveCount(1)
  await expect(host.locator('.panel-header')).toBeVisible()
  await expect(host.locator('.panel-footer')).toBeVisible()
})

test('the built-in text follows the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-autocomplete aria-label="Ville" show-empty required></c2-autocomplete></div>')
  const host = page.locator('c2-autocomplete')
  await host.evaluate((el) => ((el as Autocomplete).suggestions = [{ label: 'Paris' }]))
  await expect(host).toHaveJSProperty('validationMessage', 'Veuillez renseigner ce champ.')
  await page.getByRole('combobox').fill('nulle part')
  await expect(page.getByRole('status')).toHaveText('Aucune suggestion trouvée.')
  const list = host.locator('c2-list')
  await expect(list).toHaveAttribute('aria-label', 'Suggestions pour Ville')
  await expect(page.getByRole('button', { name: 'Effacer', exact: true })).toBeAttached()
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(page.getByRole('status')).toHaveText('Không tìm thấy gợi ý nào.')
  await expect(list).toHaveAttribute('aria-label', 'Gợi ý cho Ville')
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'de'))
  await expect(page.getByRole('status')).toHaveText('No suggestions found.')
  await expect(list).toHaveAttribute('aria-label', 'Ville suggestions')
})

test('names remote options and tracks keyboard focus inside a modal', async ({ page, scenario }) => {
  await scenario('remote')
  await page.locator('form').evaluate((form) => {
    const dialog = document.createElement('dialog')
    form.before(dialog)
    dialog.append(form)
    dialog.showModal()
  })
  const input = page.getByRole('combobox')
  await input.fill('paris')
  const list = page.getByRole('listbox', { name: /Search destinations/ })
  await expect(list).toHaveAttribute('id', (await input.getAttribute('aria-controls'))!)
  const texas = list.getByRole('option', { name: /Paris.*Texas/ })
  await expect(texas).toBeVisible()
  await expect(list.locator('[tabindex="0"]')).toHaveCount(0)
  await input.press('ArrowDown')
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute('aria-activedescendant', (await texas.getAttribute('id'))!)
  await input.press('Enter')
  await expect(page.locator('c2-autocomplete')).toHaveJSProperty('value', 'paris-texas')
  await expect(input).not.toHaveAttribute('aria-activedescendant')
})

test('selection-behavior="label" shows the label in the input and still reports the key', async ({ page, scenario }) => {
  await scenario('local')
  const host = page.locator('c2-autocomplete')
  await host.evaluate((element: Autocomplete) => {
    element.selectionBehavior = 'label'
    element.name = 'destination'
    const form = document.createElement('form')
    element.before(form)
    form.append(element)
  })
  const submitted = () => host.evaluate((element: Autocomplete) => new FormData(element.form!).get('destination'))
  const input = page.getByRole('combobox', { name: 'Search destinations' })
  await input.fill('airport')
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(input).toHaveValue('Charles de Gaulle Airport')
  await expect(host).toHaveAttribute('data-selected', /"value":"cdg"/)
  await expect(host).toHaveJSProperty('selectedItem.value', 'cdg')
  // The form gets the key while the input shows the picked label, and the text once it is edited.
  await expect.poll(submitted).toBe('cdg')
  await input.press('Backspace')
  await expect.poll(submitted).toBe('Charles de Gaulle Airpor')
  // pick() writes the label too.
  await host.evaluate((element: Autocomplete) => element.pick({ value: 'lyon', label: 'Lyon' }))
  await expect(input).toHaveValue('Lyon')
  await expect.poll(submitted).toBe('lyon')
})

test('data state distinguishes a rejected request from an empty result', async ({ page, renderScenario }) => {
  await renderScenario('<c2-autocomplete show-empty></c2-autocomplete>')
  const host = page.locator('c2-autocomplete')
  await host.evaluate(async (node) => {
    const field = node as Autocomplete
    field.dataSource = async () => Promise.reject(null)
    await field.load('abc')
  })
  await expect(host).toHaveJSProperty('dataState', 'error')
  await host.evaluate(async (node) => {
    const field = node as Autocomplete
    field.dataSource = async () => []
    await field.load('abc')
  })
  await expect(host).toHaveJSProperty('dataState', 'empty')
})

test('data request controls abort, refresh, retry and ignore stale replies', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-autocomplete></c2-autocomplete>`)
  await checkDataRequests(page.locator('c2-autocomplete'))
})
