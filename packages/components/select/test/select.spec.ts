import { checkSelectionControls } from '../../../../tests/selection-controls'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect, watch, accessible } from '../../../../tests/component-fixture'

// The menu and its rows state their roles through ElementInternals, which getByRole cannot see: find them by tag.
const listbox = (page: Page) => page.locator('c2-select c2-list')
const option = (page: Page, name: string) => page.locator('c2-list-item', { hasText: name })
const rows = '<c2-list-item value="a">Apple</c2-list-item><c2-list-item value="b">Berry</c2-list-item>'

test('is labelable: a `for` label names it and clicking the label focuses it', async ({ page, renderScenario }) => {
  // `static formAssociated = true` makes the element labelable, which is what `c2-label[for]` needs as well.
  await renderScenario(`<label for="fruit">Fruit</label><c2-select id="fruit" placeholder="Choose fruit">${rows}</c2-select>`)
  const host = page.locator('c2-select')
  await expect(host).toHaveJSProperty('labels.length', 1)
  await page.locator('label').click()
  // `delegatesFocus` sends it on to the trigger inside the shadow root.
  await expect.poll(() => page.evaluate(() => document.activeElement?.localName)).toBe('c2-select')
  // And the name has to reach the button, which is what a screen reader actually lands on. Neither route
  // gets there by itself: `aria-labelledby` cannot cross the shadow boundary, and a `<label>` names the host.
  await expect(page.getByRole('button', { name: 'Fruit' })).toBeVisible()
})

test('takes its accessible name from an aria-labelledby set after upgrade', async ({ page, renderScenario }) => {
  // The shape `c2-label[for]` produces: it finds its target and sets the attribute once both have upgraded.
  await renderScenario(`<span id="fruit-label">Fruit</span><c2-select placeholder="Choose fruit">${rows}</c2-select>`)
  await page.locator('c2-select').evaluate((element) => element.setAttribute('aria-labelledby', 'fruit-label'))
  await expect(page.getByRole('button', { name: 'Fruit' })).toBeVisible()
})

test('selecting a value closes the menu and updates the trigger', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-select placeholder="Choose fruit">${rows}</c2-select>`)
  const host = page.locator('c2-select')
  await watch(host, 'selection-change')
  await page.getByRole('button', { name: 'Choose fruit' }).click()
  await expect(listbox(page)).toBeVisible()
  await expect(listbox(page)).toHaveHostAria('role', 'listbox')
  await expect(option(page, 'Berry')).toHaveHostAria('role', 'option')
  await option(page, 'Berry').click()
  await expect(page.getByRole('button', { name: 'Berry' })).toHaveAttribute('aria-expanded', 'false')
  await expect(host).toHaveJSProperty('value', ['b'])
  await expect(host).toHaveAttribute('data-events', '[{"value":["b"],"data":[null]}]')
  await accessible(page)
})
test('ArrowDown opens, Escape dismisses and multiple selections keep the menu open', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-select placeholder="Choose fruit" multiple>${rows}</c2-select>`)
  await page.getByRole('button', { name: 'Choose fruit' }).press('ArrowDown')
  await expect(listbox(page)).toBeVisible()
  await option(page, 'Apple').click()
  await option(page, 'Berry').click()
  await expect(page.locator('c2-select')).toHaveJSProperty('value', ['a', 'b'])
  await expect(option(page, 'Apple')).toHaveHostAria('aria-selected', 'true')
  await expect(listbox(page)).toHaveHostAria('aria-multiselectable', 'true')
  await expect(listbox(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(listbox(page)).not.toBeVisible()
})
test('readonly prevents native popover activation', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-select placeholder="Read only" readonly>${rows}</c2-select>`)
  await page.getByRole('button', { name: 'Read only' }).click()
  await expect(page.locator('c2-select')).toHaveJSProperty('open', false)
  await expect(listbox(page)).not.toBeVisible()
})

test('offers a scalar single-select API and submits single and multiple values', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-select name="fruit" value="a">${rows}</c2-select><c2-select name="tags" value="a;b" multiple>${rows}</c2-select></form>`)
  const selects = page.locator('c2-select')
  await expect(selects.first()).toHaveJSProperty('selectedValue', 'a')
  await selects.first().evaluate((el) => ((el as HTMLElement & { selectedValue: string }).selectedValue = 'b'))
  await expect(selects.first()).toHaveJSProperty('value', ['b'])
  await expect
    .poll(() =>
      page
        .locator('form')
        .evaluate((form) => ({ fruit: new FormData(form as HTMLFormElement).get('fruit'), tags: new FormData(form as HTMLFormElement).getAll('tags') })),
    )
    .toEqual({ fruit: 'b', tags: ['a', 'b'] })
  await page.locator('form').evaluate((form) => (form as HTMLFormElement).reset())
  await expect(selects.first()).toHaveJSProperty('selectedValue', 'a')
})

// A form control is expected to announce a new value as `input`/`change`, which is what a framework's two-way
// binding listens for: `v-model`, and Angular's `ControlValueAccessor`, know nothing about `selection-change`.
test('picking an option fires input and change as well as selection-change', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-select placeholder="Choose fruit">${rows}</c2-select>`)
  const host = page.locator('c2-select')
  await host.evaluate((element) => {
    const seen: string[] = []
    for (const name of ['selection-change', 'input', 'change']) element.addEventListener(name, (event) => seen.push(event.type))
    element.setAttribute('data-seen', '[]')
    element.addEventListener('change', () => element.setAttribute('data-seen', JSON.stringify(seen)))
  })

  await page.getByRole('button', { name: 'Choose fruit' }).click()
  await option(page, 'Berry').click()

  await expect(host).toHaveAttribute('data-seen', '["selection-change","input","change"]')
})

test('consumer-owned trigger and option slots remain directly styleable', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-select><span class="slot-probe" slot="button-content">Choose</span><span class="slot-probe" slot="button-prefix-icon">P</span><span class="slot-probe" slot="button-suffix-icon">S</span><span class="slot-probe" slot="default">Option</span></c2-select>`,
  )
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)')))
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(Array(4).fill('rgb(1, 2, 3)'))
})

test('the required message follows the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-select aria-label="Fruit" required><c2-list-item value="apple">Apple</c2-list-item></c2-select></div>')
  const host = page.locator('c2-select')
  await expect(host).toHaveJSProperty('validationMessage', 'Veuillez sélectionner une option.')
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(host).toHaveJSProperty('validationMessage', 'Vui lòng chọn một mục.')
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'de'))
  await expect(host).toHaveJSProperty('validationMessage', 'Please select an option.')
})

// Which element holds focus: a light-DOM row by its text, the select by its tag when focus is on its trigger.
const focused = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement
    return active?.localName === 'c2-list-item' ? active.textContent?.trim() : active?.localName
  })

for (const [key, start, target, value] of [
  ['ArrowDown', 'a', 'Berry', 'b'],
  ['ArrowUp', 'b', 'Apple', 'a'],
]) {
  test(`${key} immediately after opening moves from the preselected option before toggle fires`, async ({ page, renderScenario, tab }) => {
    await renderScenario(`<c2-select value="${start}">
      <c2-list-item value="a">Apple</c2-list-item>
      <c2-list-item value="x" disabled>Apricot</c2-list-item>
      <c2-list-item value="b">Berry</c2-list-item>
    </c2-select>`)
    await tab()
    // Keep trigger activation and the next key in one task so the native toggle event cannot run between them.
    await page.getByRole('button').evaluate((trigger: HTMLButtonElement, key) => {
      trigger.click()
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }))
    }, key)
    await expect.poll(() => focused(page)).toBe(target)
    await expect(option(page, target)).toHaveJSProperty('tabIndex', 0)
    await page.keyboard.press('Enter')
    await expect(page.locator('c2-select')).toHaveJSProperty('value', [value])
    await expect.poll(() => focused(page)).toBe('c2-select')
    // The list followed the move: reopening starts from the option just picked, not the one selected before.
    await page.keyboard.press('Enter')
    await expect.poll(() => focused(page)).toBe(target)
  })
}

test('an arrow pressed before the toggle event reaches the app once, in the capture phase too', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-select value="a">${rows}</c2-select>`)
  await tab()
  const count = await page.getByRole('button').evaluate((trigger: HTMLButtonElement) => {
    let seen = 0
    window.addEventListener('keydown', (event) => event.key === 'ArrowDown' && seen++, { capture: true })
    document.addEventListener('keydown', (event) => event.key === 'ArrowDown' && seen++)
    trigger.click()
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, composed: true, cancelable: true }))
    return seen
  })
  expect(count).toBe(2)
  await expect.poll(() => focused(page)).toBe('Berry')
})

test('an arrow on the trigger of a dropdown opened by the app focuses the selected option without skipping it', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<button>Before</button><c2-select value="a">${rows}<c2-list-item value="c">Cherry</c2-list-item></c2-select>`)
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.locator('c2-select').evaluate((select) => ((select as HTMLElement & { open: boolean }).open = true))
  await expect(page.locator('c2-select')).toHaveJSProperty('open', true)
  await expect(listbox(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Before' })).toBeFocused()
  await tab()
  await expect.poll(() => focused(page)).toBe('c2-select')
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => focused(page)).toBe('Apple')
})

test('with searchable, ArrowDown immediately after opening moves to the first match', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-select searchable value="b">${rows}</c2-select>`)
  await tab()
  await page.getByRole('button').evaluate((trigger: HTMLButtonElement) => {
    trigger.click()
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }))
  })
  await expect.poll(() => focused(page)).toBe('Apple')
})

test('an option is picked with the keyboard alone, and focus returns to the trigger', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-select placeholder="Choose fruit">${rows}<c2-list-item value="c">Cherry</c2-list-item></c2-select><button>After</button>`)
  const host = page.locator('c2-select')
  await tab()
  await expect.poll(() => focused(page)).toBe('c2-select')

  // Enter opens and focus lands on the first option, since nothing is selected yet.
  await page.keyboard.press('Enter')
  await expect(listbox(page)).toBeVisible()
  await expect.poll(() => focused(page)).toBe('Apple')
  await page.keyboard.press('End')
  await expect.poll(() => focused(page)).toBe('Cherry')
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => focused(page)).toBe('Berry')
  await page.keyboard.press('Enter')
  await expect(host).toHaveJSProperty('value', ['b'])
  await expect(listbox(page)).not.toBeVisible()
  await expect.poll(() => focused(page)).toBe('c2-select')

  // Reopening with ArrowDown starts on the selected option; typeahead and Space pick another.
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => focused(page)).toBe('Berry')
  await page.keyboard.press('c')
  await expect.poll(() => focused(page)).toBe('Cherry')
  await page.keyboard.press('Space')
  await expect(host).toHaveJSProperty('value', ['c'])
  await expect.poll(() => focused(page)).toBe('c2-select')
  // The Space keyup that lands on the trigger does not reopen it.
  await expect(listbox(page)).not.toBeVisible()
  await expect(host).toHaveJSProperty('open', false)
})

test('Escape closes and returns focus to the trigger; Tab leaves and closes', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-select placeholder="Choose fruit">${rows}</c2-select><button>After</button>`)
  await tab()
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => focused(page)).toBe('Apple')
  await page.keyboard.press('Escape')
  await expect(listbox(page)).not.toBeVisible()
  await expect.poll(() => focused(page)).toBe('c2-select')
  await expect(page.locator('c2-select')).toHaveJSProperty('value', [])

  await page.keyboard.press('ArrowDown')
  await expect.poll(() => focused(page)).toBe('Apple')
  await tab()
  await expect.poll(() => focused(page)).toBe('button')
  await expect(listbox(page)).not.toBeVisible()
})

test('a pointer pick returns focus to the trigger', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-select placeholder="Choose fruit">${rows}</c2-select>`)
  await page.getByRole('button', { name: 'Choose fruit' }).click()
  await option(page, 'Berry').click()
  await expect(listbox(page)).not.toBeVisible()
  await expect.poll(() => focused(page)).toBe('c2-select')
})

test('clicking the trigger of an open dropdown closes it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-select placeholder="Choose fruit">${rows}</c2-select>`)
  const trigger = page.getByRole('button', { name: 'Choose fruit' })
  await trigger.click()
  await expect(listbox(page)).toBeVisible()
  await expect.poll(() => focused(page)).toBe('Apple')
  await trigger.click()
  await expect(listbox(page)).not.toBeVisible()
  await expect(page.locator('c2-select')).toHaveJSProperty('open', false)
  await expect(trigger).toBeFocused()
})

// #289: the options are the author's light DOM; a tabindex written on them while the page upgrades breaks hydration.
test('writes no tabindex on its options while the page upgrades', async ({ page, renderScenario }) => {
  await renderScenario('<c2-select aria-label="Fruit"><c2-list-item value="a">Apple</c2-list-item><c2-list-item value="b">Banana</c2-list-item></c2-select>')
  await expect(page.locator('c2-select c2-list')).toHaveCount(1)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(await page.locator('c2-select > c2-list-item').evaluateAll((items) => items.map((item) => item.getAttribute('tabindex')))).toEqual([null, null])
})

test('the trigger is named by its label followed by the text it shows, so the name contains the visible text', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-select aria-label="Door" placeholder="Choose"><c2-list-item value="1">Door 1</c2-list-item><c2-list-item value="2">Door 2</c2-list-item></c2-select>`,
  )
  const trigger = page.locator('c2-select').locator('#button')
  await expect(trigger).toHaveAccessibleName('Door, Choose')
  await page.locator('c2-select').evaluate((select: HTMLElement & { value: string[] }) => (select.value = ['2']))
  await expect(trigger).toHaveAccessibleName('Door, Door 2')
  const { violations } = await new AxeBuilder({ page }).withRules(['label-content-name-mismatch']).analyze()
  expect(violations).toEqual([])
  // The list of options keeps the label alone as its name.
  await expect(page.locator('c2-select').locator('#list')).toHaveAttribute('aria-label', 'Door')
})

test('an unlabelled select names its list of options by the trigger', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-select placeholder="Choose"><c2-list-item value="1">Door 1</c2-list-item></c2-select>`)
  const list = page.locator('c2-select').locator('#list')
  await expect(list).toHaveAttribute('aria-labelledby', 'button')
  await expect(list).not.toHaveAttribute('aria-label')
})

test('the visible value comes back into the name once custom button-content is removed', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-select aria-label="Fruit" value="a"><span slot="button-content">Custom</span>${rows}</c2-select>`)
  const trigger = page.getByRole('button')
  await expect(trigger).toHaveAccessibleName('Fruit')
  await page.locator('[slot="button-content"]').evaluate((element) => element.remove())
  await expect(trigger).toHaveAccessibleName('Fruit, Apple')
})

const typeaheadRows = `<h3>Locations</h3>
  <c2-list-item value="a">Amsterdam</c2-list-item>
  <c2-list-item value="disabled" disabled>Calais</c2-list-item>
  <c2-list-item value="hidden" hidden>Cádiz</c2-list-item>
  <c2-list-item value="venue" label="Café">Coffee shop</c2-list-item>
  <c2-list-item value="canada">Canada</c2-list-item>
  <hr>
  <div><c2-list-item value="chile">Chile</c2-list-item></div>`

const selectTrigger = (page: Page) => page.locator('c2-select #button')

test('closed typeahead changes the value, data and form value once without opening or moving focus', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<form><c2-select name="location" aria-label="Location" value="a">${typeaheadRows}</c2-select></form>`)
  const host = page.locator('c2-select')
  await page.locator('c2-list-item[value="venue"]').evaluate((element) => {
    ;(element as HTMLElementTagNameMap['c2-list-item']).data = { id: 'coffee' }
  })
  await host.evaluate((element) => {
    const events: unknown[] = []
    for (const type of ['selection-change', 'input', 'change'])
      element.addEventListener(type, (event) => {
        events.push(event instanceof CustomEvent ? { type, detail: event.detail } : { type })
        element.setAttribute('data-typeahead-events', JSON.stringify(events))
      })
  })
  await tab()
  await page.keyboard.press('c')
  await expect(host).toHaveJSProperty('value', ['venue'])
  await expect(host).toHaveJSProperty('data', [{ id: 'coffee' }])
  await expect(selectTrigger(page)).toHaveText('Café')
  await expect(selectTrigger(page)).toBeFocused()
  await expect(selectTrigger(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(listbox(page)).not.toBeVisible()
  await expect(host).toHaveAttribute(
    'data-typeahead-events',
    JSON.stringify([{ type: 'selection-change', detail: { value: ['venue'], data: [{ id: 'coffee' }] } }, { type: 'input' }, { type: 'change' }]),
  )
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('location'))).toBe('venue')
  await accessible(page)
})

test('typeahead accumulates prefixes, cycles repeated letters and resets after the timeout or blur', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-select aria-label="Location" value="a">${typeaheadRows}</c2-select><button>After</button>`)
  await tab()
  const now = new Date('2026-12-19T12:00:00Z')
  await page.clock.install({ time: now.getTime() - 1000 })
  await page.clock.pauseAt(now)
  const host = page.locator('c2-select')
  await watch(host, 'selection-change')
  const press = async (key: string, value: string) => {
    await page.keyboard.press(key)
    await page.clock.runFor(32)
    await expect(host).toHaveJSProperty('selectedValue', value)
    await expect(listbox(page)).not.toBeVisible()
  }
  await press('c', 'venue')
  await press('a', 'venue')
  await press('f', 'venue')
  await press('e', 'venue')
  expect(JSON.parse((await host.getAttribute('data-events'))!).length).toBe(1)
  await page.clock.runFor(600)
  await press('c', 'canada')
  await press('h', 'chile')
  await page.clock.runFor(600)
  await press('c', 'venue')
  await press('c', 'canada')
  await press('c', 'chile')
  await press('c', 'venue')
  await press('z', 'venue')
  // Starting a fresh focus session discards the unmatched prefix.
  await page.locator('button').filter({ hasText: 'After' }).focus()
  await selectTrigger(page).focus()
  await press('c', 'canada')
  await press('h', 'chile')
  await expect(selectTrigger(page)).toHaveText('Chile')
})

test('closed typeahead skips readonly and disabled selects and composing or modified keystrokes', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-select id="ready" value="a">${rows}</c2-select><c2-select id="readonly" readonly value="a">${rows}</c2-select><c2-select id="disabled" disabled value="a">${rows}</c2-select><fieldset disabled><c2-select id="fieldset" value="a">${rows}</c2-select></fieldset>`,
  )
  const controls = page.locator('c2-select')
  await controls.evaluateAll((elements) => {
    for (const element of elements) {
      const button = element.shadowRoot!.querySelector('button')!
      for (const init of [{ isComposing: true }, { keyCode: 229 }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
        const event = new KeyboardEvent('keydown', { key: 'b', bubbles: true, cancelable: true, ...init })
        if (init.keyCode) Object.defineProperty(event, 'keyCode', { get: () => 229 })
        button.dispatchEvent(event)
      }
      if (element.id !== 'ready') button.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', bubbles: true, cancelable: true }))
    }
  })
  expect(await controls.evaluateAll((elements) => elements.map((element) => (element as HTMLElementTagNameMap['c2-select']).selectedValue))).toEqual([
    'a',
    'a',
    'a',
    'a',
  ])
  await page.locator('#ready #button').focus()
  await page.keyboard.press('b')
  await expect(controls.first()).toHaveJSProperty('selectedValue', 'b')
})

test('reopening after closed typeahead focuses the newly selected option instead of an old roving row', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-select value="a">${rows}<c2-list-item value="c">Cherry</c2-list-item></c2-select>`)
  await tab()
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => focused(page)).toBe('Apple')
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => focused(page)).toBe('Berry')
  await page.keyboard.press('Escape')
  await expect.poll(() => focused(page)).toBe('c2-select')
  await page.keyboard.press('c')
  await expect(page.locator('c2-select')).toHaveJSProperty('selectedValue', 'c')
  await page.keyboard.press('Space')
  await expect.poll(() => focused(page)).toBe('Cherry')
})

test('typeahead on a closed multiple select opens on the match without toggling any values', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-select multiple value="a">${rows}<c2-list-item value="c">Cherry</c2-list-item></c2-select>`)
  await watch(page.locator('c2-select'), 'selection-change')
  await tab()
  await page.keyboard.press('c')
  await expect(listbox(page)).toBeVisible()
  await expect.poll(() => focused(page)).toBe('Cherry')
  await expect(page.locator('c2-select')).toHaveJSProperty('value', ['a'])
  await expect(page.locator('c2-select')).toHaveAttribute('data-events', '[]')
  await page.keyboard.press('Enter')
  await expect(page.locator('c2-select')).toHaveJSProperty('value', ['a', 'c'])
  await expect(listbox(page)).toBeVisible()
})

test('typeahead reads options inserted or relabelled while the dropdown is closed', async ({ page, renderScenario, tab }) => {
  await renderScenario(`<c2-select value="a">${rows}</c2-select>`)
  await page.locator('c2-select').evaluate(async (element) => {
    const row = document.createElement('c2-list-item')
    row.value = 'c'
    row.textContent = 'Cherry'
    element.append(row)
    await row.updateComplete
    const berry = element.querySelector<HTMLElementTagNameMap['c2-list-item']>('[value="b"]')!
    berry.label = 'Raspberry'
    await berry.updateComplete
  })
  await tab()
  await page.keyboard.press('c')
  await expect(page.locator('c2-select')).toHaveJSProperty('selectedValue', 'c')
  await selectTrigger(page).blur()
  await selectTrigger(page).focus()
  await page.keyboard.press('r')
  await expect(page.locator('c2-select')).toHaveJSProperty('selectedValue', 'b')
  await expect(selectTrigger(page)).toHaveText('Raspberry')
})

test('shared selection controls commit once and value assignments stay silent', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-select multiple><c2-list-item value="a">A</c2-list-item><c2-list-item disabled value="b">B</c2-list-item><c2-list-item value="c">C</c2-list-item></c2-select>`,
  )
  await checkSelectionControls(page.locator('c2-select'))
})

test('bulk selection respects single, disabled, read-only and required controls', async ({ page, renderScenario }) => {
  await renderScenario(
    ['', 'multiple disabled', 'multiple readonly', 'multiple required']
      .map((attrs) => `<c2-select ${attrs} value="a"><c2-list-item value="a">A</c2-list-item><c2-list-item value="b">B</c2-list-item></c2-select>`)
      .join(''),
  )
  const results = await page.locator('c2-select').evaluateAll((nodes) =>
    nodes.map((node) => {
      const field = node as HTMLElement & { selectAll(): void; clearSelection(): void; value: string[] }
      field.selectAll()
      const afterSelect = field.value
      field.clearSelection()
      return [afterSelect, field.value]
    }),
  )
  expect(results).toEqual([
    [['a'], []],
    [['a'], ['a']],
    [['a'], ['a']],
    [
      ['a', 'b'],
      ['a', 'b'],
    ],
  ])
})

test('an option without a value closes the dropdown and reports the choice', async ({ page, renderScenario }) => {
  await renderScenario('<c2-select placeholder="Choose size"><c2-list-item>Small</c2-list-item><c2-list-item>Large</c2-list-item></c2-select>')
  const host = page.locator('c2-select')
  await watch(host, 'selection-change')
  await page.getByRole('button', { name: 'Choose size' }).click()
  await option(page, 'Large').click()
  await expect(listbox(page)).not.toBeVisible()
  await expect(host).toHaveAttribute('data-events', '[{"value":[""],"data":[null]}]')
})
