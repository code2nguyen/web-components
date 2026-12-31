import type { Locator, Page } from '@playwright/test'
import { accessible, wheelOver } from '../../../../tests/component-fixture'
import type { FormBuilder, FormBuilderChangeEventDetail } from '../src/form-builder'
import { test, expect } from './fixture'

const host = (page: Page) => page.locator('c2-form-builder')
const fields = (page: Page) => host(page).locator('.fields > .field')
const field = (page: Page, name: string) => fields(page).filter({ has: page.getByRole('button', { name, exact: true }) })
const pick = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click({ position: { x: 120, y: 6 } })
const settings = (page: Page) => host(page).locator('.settings')
const labels = (page: Page) => host(page).locator('.fields > .field > .body [part="field-label"]').allInnerTexts()
const form = (page: Page) => host(page).evaluate((element) => ({ schema: (element as FormBuilder).schema, uiSchema: (element as FormBuilder).uiSchema! }))
const changes = (page: Page) => page.evaluate(() => (window as unknown as { events: FormBuilderChangeEventDetail[] }).events.length)
const ruleOf = async (page: Page, scope: string) => {
  const { uiSchema } = await form(page)
  return uiSchema.elements!.find((element) => 'scope' in element && element.scope === scope)?.rule
}
async function choose(page: Page, select: Locator, option: string) {
  await select.click()
  await select.locator('c2-list-item', { hasText: option }).click()
}

const ATTEND = 'How will you attend?, Single choice'
const DIET = 'Dietary needs, Multiple choice'

test.describe('fields', () => {
  test('a pressed type is added after the selected field, with its label ready to write', async ({ page, scenario }) => {
    await scenario()
    await pick(page, 'Full name, Short text')
    await host(page).getByRole('button', { name: 'Date', exact: true }).click()
    await expect(settings(page).getByRole('textbox', { name: 'Label', exact: true })).toBeFocused()
    await page.keyboard.type('Arrival date')
    await page.keyboard.press('Tab')
    expect((await labels(page)).slice(0, 3)).toEqual(['Full name *', 'Arrival date', 'Work email *'])
    const { schema, uiSchema } = await form(page)
    expect(schema.properties!.arrivalDate).toEqual({ type: 'string', format: 'date', title: 'Arrival date' })
    expect(uiSchema.elements![1]).toEqual({ type: 'Control', scope: '#/properties/arrivalDate' })
    // Adding, then writing the whole label: two edits.
    expect(await changes(page)).toBe(2)
  })

  test('the property keeps its first name, however the label changes later', async ({ page, scenario }) => {
    await scenario('empty')
    await host(page).getByRole('button', { name: 'Short text' }).click()
    const label = settings(page).getByRole('textbox', { name: 'Label', exact: true })
    await label.fill('Nickname')
    await label.press('Tab')
    await label.fill('What should we call you?')
    await label.press('Tab')
    expect(Object.entries((await form(page)).schema.properties!)).toEqual([['nickname', { type: 'string', title: 'What should we call you?' }]])
  })

  test('a type dragged onto the page lands on the line it shows, and Escape cancels', async ({ page, scenario }) => {
    await scenario()
    const type = (await host(page).getByRole('button', { name: 'Number' }).boundingBox())!
    const target = (await field(page, ATTEND).boundingBox())!
    const drag = async () => {
      await page.mouse.move(type.x + 30, type.y + 10)
      await page.mouse.down()
      await page.mouse.move(target.x + 60, target.y + 10, { steps: 6 })
      await expect(host(page).locator('.drop-line')).toHaveCount(1)
      await expect(host(page).locator('.ghost')).toBeVisible()
    }
    await drag()
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect(host(page).locator('.drop-line')).toHaveCount(0)
    await expect(fields(page)).toHaveCount(5)

    await drag()
    await page.mouse.up()
    await expect(fields(page)).toHaveCount(6)
    expect((await labels(page))[2]).toBe('Number')
  })

  test('a field dropped past the bottom of the page lands last, and beside it nowhere', async ({ page, scenario }) => {
    await scenario()
    await host(page).evaluate((element) => element.style.setProperty('--c2-form-builder--height', '420px'))
    const canvas = (await host(page).locator('.canvas').boundingBox())!
    const grab = async () => {
      const from = (await fields(page).first().locator('.grip').boundingBox())!
      await page.mouse.move(from.x + 8, from.y + 8)
      await page.mouse.down()
    }
    await grab()
    await page.mouse.move(canvas.x - 60, canvas.y + 200, { steps: 4 })
    await expect(host(page).locator('.ghost')).toBeVisible()
    await expect(host(page).locator('.drop-line')).toHaveCount(0)
    await page.mouse.up()
    expect(await changes(page)).toBe(0)

    await grab()
    await page.mouse.move(canvas.x + 80, canvas.y + canvas.height + 30, { steps: 4 })
    // The page scrolls along until its end, where the line waits.
    await expect(host(page).locator('.fields > .drop-line:last-child')).toBeInViewport()
    await page.mouse.up()
    expect((await labels(page)).at(-1)).toBe('Full name *')
  })

  test('the line that shows where an entry lands moves nothing', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    for (const [rows, line] of [
      ['.fields > .field', '.fields > .drop-line'],
      ['.options > .option', '.options > .drop-line'],
    ]) {
      const tops = () =>
        host(page)
          .locator(rows)
          .evaluateAll((all) => all.map((row) => row.getBoundingClientRect().top))
      const before = await tops()
      const from = (await host(page).locator(rows).first().locator('.grip').boundingBox())!
      const last = (await host(page).locator(rows).nth(1).boundingBox())!
      await page.mouse.move(from.x + 8, from.y + 8)
      await page.mouse.down()
      await page.mouse.move(last.x + 40, last.y + last.height - 4, { steps: 5 })
      await expect(host(page).locator(line)).toHaveCount(1)
      expect(await tops()).toEqual(before)
      await page.keyboard.press('Escape')
      await page.mouse.up()
    }
  })

  test('a field moves by its grip, with the pointer and with the arrow keys', async ({ page, scenario }) => {
    await scenario()
    const grip = field(page, ATTEND).getByRole('button', { name: 'Move How will you attend?' })
    await grip.press('ArrowUp')
    await expect(grip).toBeFocused()
    await grip.press('ArrowUp')
    await expect(grip).toBeFocused()
    expect((await labels(page)).slice(0, 2)).toEqual(['How will you attend? *', 'Full name *'])
    // Already first: nothing to move, nothing to undo.
    await grip.press('ArrowUp')
    expect(await changes(page)).toBe(2)

    const from = (await grip.boundingBox())!
    const last = (await fields(page).nth(2).boundingBox())!
    await page.mouse.move(from.x + 8, from.y + 8)
    await page.mouse.down()
    await page.mouse.move(last.x + 40, last.y + last.height - 4, { steps: 8 })
    await page.mouse.up()
    expect((await labels(page)).slice(0, 3)).toEqual(['Full name *', 'Work email *', 'How will you attend? *'])
  })

  test('the selected field is duplicated and deleted, and the focus stays in the list', async ({ page, scenario }) => {
    await scenario()
    await pick(page, DIET)
    await host(page).getByRole('button', { name: 'Duplicate' }).click()
    await expect(fields(page)).toHaveCount(6)
    const { schema, uiSchema } = await form(page)
    expect(schema.properties!.dietaryNeeds).toEqual(schema.properties!.diet)
    expect(uiSchema.elements![4].rule).toEqual(uiSchema.elements![3].rule)

    await host(page).getByRole('button', { name: 'Delete' }).click()
    await expect(fields(page)).toHaveCount(5)
    await expect(page.getByRole('button', { name: 'Anything we should know?, Long text' })).toBeFocused()
    await page.keyboard.press('Delete')
    await expect(fields(page)).toHaveCount(4)
  })

  test('the empty form says how to start, and takes the first field', async ({ page, scenario }) => {
    await scenario('empty')
    await expect(host(page).getByText('Add your first field')).toBeVisible()
    await host(page).getByRole('button', { name: 'Yes or no' }).click()
    await expect(host(page).getByText('Add your first field')).toHaveCount(0)
    expect((await form(page)).schema.properties!.yesOrNo).toEqual({
      type: 'boolean',
      title: 'Yes or no',
      oneOf: [
        { const: true, title: 'Yes' },
        { const: false, title: 'No' },
      ],
    })
  })
})

test.describe('settings', () => {
  test('label, help text, required and limits go to the schema', async ({ page, scenario }) => {
    await scenario()
    await pick(page, 'Full name, Short text')
    await settings(page).getByRole('textbox', { name: 'Help text' }).fill('As on your badge.')
    await settings(page).getByRole('switch', { name: 'Required' }).click()
    const limit = settings(page).getByRole('spinbutton', { name: 'Character limit' })
    await limit.fill('80')
    await limit.press('Tab')
    const { schema } = await form(page)
    expect(schema.properties!.name).toEqual({ type: 'string', title: 'Full name', description: 'As on your badge.', maxLength: 80 })
    expect(schema.required).toEqual(['email', 'attend'])
    await expect(field(page, 'Full name, Short text')).toContainText('As on your badge.')
  })

  test('options are written, added with Enter, moved and removed', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    await settings(page).getByRole('textbox', { name: 'Option 2' }).press('Enter')
    await expect(settings(page).getByRole('textbox', { name: 'Option 3' })).toBeFocused()
    await page.keyboard.type('Not sure yet')
    await page.keyboard.press('Tab')
    await settings(page).getByRole('button', { name: 'Move Not sure yet', exact: true }).press('ArrowUp')
    expect((await form(page)).schema.properties!.attend.enum).toEqual(['In person', 'Not sure yet', 'Online'])
    await settings(page).getByRole('button', { name: 'Remove Online' }).click()
    expect((await form(page)).schema.properties!.attend.enum).toEqual(['In person', 'Not sure yet'])
    await expect(settings(page).getByRole('button', { name: 'Remove Not sure yet' })).toBeFocused()
  })

  test('renaming an option keeps what answers are stored under, and the rules that wait for it', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    await settings(page).getByRole('textbox', { name: 'Option 1' }).fill('On site')
    await expect(field(page, DIET)).toContainText('Only if How will you attend? is On site')
    await settings(page).getByRole('textbox', { name: 'Option 1' }).press('Tab')
    expect((await form(page)).schema.properties!.attend.oneOf![0]).toEqual({ const: 'In person', title: 'On site' })
    expect(await ruleOf(page, '#/properties/diet')).toEqual({ effect: 'SHOW', condition: { scope: '#/properties/attend', schema: { const: 'In person' } } })
  })

  test('a field shows only for an answer, chosen in three selects', async ({ page, scenario }) => {
    await scenario()
    await pick(page, 'Anything we should know?, Long text')
    await choose(page, settings(page).locator('c2-select').first(), 'Only if')
    // The nearest question above, and its first answer.
    await expect(field(page, 'Anything we should know?, Long text')).toContainText('Only if Dietary needs includes Vegetarian')
    const selects = settings(page).locator('.rule c2-select')
    await choose(page, selects.nth(1), 'does not include')
    await choose(page, selects.nth(2), 'Gluten free')
    expect(await ruleOf(page, '#/properties/notes')).toEqual({
      effect: 'SHOW',
      condition: { scope: '#/properties/diet', schema: { type: 'array', not: { contains: { const: 'Gluten free' } } } },
    })
    await choose(page, selects.nth(0), 'How will you attend?')
    expect(await ruleOf(page, '#/properties/notes')).toEqual({ effect: 'SHOW', condition: { scope: '#/properties/attend', schema: { const: 'In person' } } })
    await choose(page, settings(page).locator('c2-select').first(), 'Always')
    expect(await ruleOf(page, '#/properties/notes')).toBeUndefined()
  })

  test('without a choice question above, "Only if" says what is missing', async ({ page, scenario }) => {
    await scenario()
    await pick(page, 'Full name, Short text')
    await settings(page).locator('c2-select').click()
    const option = settings(page).locator('c2-list-item[value="when"]')
    await expect(option).toHaveJSProperty('disabled', true)
    await expect(option).toContainText('First add a choice question above this field.')
  })
})

test.describe('problems', () => {
  test('deleting a question marks the field that waits for it, which then always shows', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    await host(page).getByRole('button', { name: 'Delete' }).click()
    await expect(field(page, DIET)).toContainText('The question this depends on was removed')
    expect(await ruleOf(page, '#/properties/diet')).toBeUndefined()
    expect(await host(page).evaluate((element) => (element as FormBuilder).problems)).toEqual([
      { key: 'diet', index: 2, message: 'The question this depends on was removed' },
    ])
    await pick(page, DIET)
    // Nothing else to wait for.
    await expect(settings(page).getByRole('button', { name: 'Choose another' })).toHaveCount(0)
    await settings(page).getByRole('button', { name: 'Always show' }).click()
    expect(await host(page).evaluate((element) => (element as FormBuilder).problems)).toEqual([])
  })

  test('undo brings the question back with the rule that waited for it', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    await host(page).getByRole('button', { name: 'Delete' }).click()
    await host(page).getByRole('button', { name: 'Undo' }).click()
    await expect(field(page, DIET)).toContainText('Only if How will you attend? is In person')
    expect(await ruleOf(page, '#/properties/diet')).toBeDefined()
  })

  test('a removed answer is replaced within its question', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    await settings(page).getByRole('button', { name: 'Remove In person' }).click()
    await expect(field(page, DIET)).toContainText('The answer this depends on was removed')
    await pick(page, DIET)
    await settings(page).getByRole('button', { name: 'Choose another' }).click()
    await expect(field(page, DIET)).toContainText('Only if How will you attend? is Online')
  })

  test('a label is not wrong while it is being written', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    const label = settings(page).getByRole('textbox', { name: 'Label', exact: true })
    await label.selectText()
    await label.press('Delete')
    await expect(field(page, 'No label, Single choice')).toBeVisible()
    await expect(settings(page)).not.toContainText('Write a label.')
    await settings(page).getByRole('textbox', { name: 'Option 1' }).fill('Online')
    await settings(page).getByRole('textbox', { name: 'Option 1' }).press('Tab')
    await expect(settings(page)).toContainText('Write a label.')
    await expect(settings(page).locator('.option').nth(1)).toContainText('This option is already in the list.')
    await expect(fields(page).nth(2)).toContainText('2 things to fix')
  })

  test('reportProblems takes the person to the first problem, from the preview too', async ({ page, scenario }) => {
    await scenario()
    await pick(page, 'Work email, Email')
    await settings(page).getByRole('textbox', { name: 'Label', exact: true }).fill('')
    await page.getByRole('radio', { name: 'Preview' }).click()
    expect(await host(page).evaluate((element) => (element as FormBuilder).reportProblems())).toBe(false)
    await expect(settings(page).getByRole('textbox', { name: 'Label', exact: true })).toBeFocused()
    await expect(settings(page)).toContainText('Write a label.')
  })
})

test.describe('history', () => {
  test('typing a label undoes in one step, with the button and with the keyboard', async ({ page, scenario }) => {
    await scenario()
    const undo = host(page).getByRole('button', { name: 'Undo' })
    await expect(undo).toBeDisabled()
    await pick(page, 'Full name, Short text')
    const label = settings(page).getByRole('textbox', { name: 'Label', exact: true })
    await label.fill('')
    await label.pressSequentially('Your name')
    await label.press('Tab')
    expect(await changes(page)).toBe(1)
    await undo.click()
    expect((await labels(page))[0]).toBe('Full name *')
    await host(page).getByRole('button', { name: 'Redo' }).click()
    expect((await labels(page))[0]).toBe('Your name *')
    await page.getByRole('button', { name: 'Your name, Short text' }).focus()
    await page.keyboard.press('Control+z')
    expect((await labels(page))[0]).toBe('Full name *')
    await page.keyboard.press('Control+Shift+z')
    expect((await labels(page))[0]).toBe('Your name *')
  })

  test('an app that stores the form and hands it back changes nothing', async ({ page, scenario }) => {
    await scenario()
    await host(page).evaluate((element) => {
      const builder = element as FormBuilder
      builder.addEventListener('change', (event) => {
        // A round trip through a server: equal, not identical.
        const stored = JSON.parse(JSON.stringify(event.detail)) as FormBuilderChangeEventDetail
        builder.schema = stored.schema
        builder.uiSchema = stored.uiSchema
      })
    })
    await pick(page, DIET)
    await host(page).getByRole('button', { name: 'Duplicate' }).click()
    await expect(host(page).getByRole('button', { name: 'Undo' })).toBeEnabled()
    await expect(settings(page).getByRole('textbox', { name: 'Label', exact: true })).toHaveValue('Dietary needs')
    await host(page).getByRole('button', { name: 'Undo' }).click()
    await expect(fields(page)).toHaveCount(5)
  })

  test('another form replaces the fields and the history', async ({ page, scenario }) => {
    await scenario()
    await pick(page, DIET)
    await host(page).getByRole('button', { name: 'Delete' }).click()
    await host(page).evaluate((element) =>
      Object.assign(element, { schema: { type: 'object', properties: { city: { type: 'string' } } }, uiSchema: undefined }),
    )
    expect(await labels(page)).toEqual(['City'])
    await expect(host(page).getByRole('button', { name: 'Undo' })).toBeDisabled()
  })
})

test.describe('preview', () => {
  test('shows the form as people answer it, and its answers are not edits', async ({ page, scenario }) => {
    await scenario()
    await page.getByRole('radio', { name: 'Preview' }).click()
    await expect(page.getByRole('textbox', { name: 'Full name' })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: 'Vegan' })).toHaveCount(0)
    await page.getByRole('radio', { name: 'In person' }).click()
    await expect(page.getByRole('checkbox', { name: 'Vegan' })).toBeVisible()
    expect(await changes(page)).toBe(0)
    expect(await page.evaluate(() => (window as unknown as { modes: string[] }).modes)).toEqual(['preview'])
    await page.getByRole('radio', { name: 'Edit' }).click()
    await expect(fields(page)).toHaveCount(5)
  })
})

test('the preview of an empty form says so', async ({ page, scenario }) => {
  await scenario('empty')
  await page.getByRole('radio', { name: 'Preview' }).click()
  await expect(host(page).getByText('Nothing to preview yet. Add a field in Edit.')).toBeVisible()
})

test('a long question stays clear of the buttons of its field', async ({ page, scenario }) => {
  await scenario()
  await host(page).evaluate((element) => {
    ;(element as FormBuilder).schema = {
      type: 'object',
      properties: { a: { type: 'string', title: 'Which of these days would suit you best to join us, and '.repeat(4) } },
    }
    ;(element as FormBuilder).uiSchema = undefined
  })
  await fields(page)
    .first()
    .locator('.pick')
    .click({ position: { x: 120, y: 6 } })
  const text = await host(page)
    .locator('.fields .body .label')
    .evaluate((label) => {
      const range = document.createRange()
      range.selectNodeContents(label)
      return range.getBoundingClientRect().right
    })
  expect(text).toBeLessThanOrEqual((await host(page).locator('.field-actions').boundingBox())!.x)
})

test.describe('narrow', () => {
  test('the buttons of the app are never cut off', async ({ page, scenario }) => {
    await page.setViewportSize({ width: 420, height: 800 })
    await scenario('actions')
    await expect(host(page).locator('.builder.narrow')).toBeVisible()
    const bar = (await host(page).locator('.bar').boundingBox())!
    const publish = (await page.getByRole('button', { name: 'Publish' }).boundingBox())!
    expect(publish.x + publish.width).toBeLessThanOrEqual(bar.x + bar.width)
    expect(publish.y + publish.height).toBeLessThanOrEqual(bar.y + bar.height)
  })

  test('undo and redo stay beside the buttons of the app', async ({ page, scenario }) => {
    await page.setViewportSize({ width: 720, height: 800 })
    await scenario('actions')
    await expect(host(page).locator('.builder.narrow')).toBeVisible()
    const redo = (await host(page).locator('.bar c2-icon-button').last().boundingBox())!
    const actions = (await host(page).locator('.actions').boundingBox())!
    expect(actions.x - redo.x - redo.width).toBeLessThan(9)
  })

  test('one button and a menu of the app fit on the line of a phone', async ({ page, scenario }) => {
    await page.setViewportSize({ width: 420, height: 800 })
    await scenario('phone-actions')
    await expect(page.getByRole('button', { name: 'Publish' })).toBeInViewport({ ratio: 1 })
    expect((await host(page).locator('.bar').boundingBox())!.height).toBeLessThan(64)
  })

  test('types and settings open as sheets, and the selected field has a menu', async ({ page, scenario }) => {
    await page.setViewportSize({ width: 420, height: 800 })
    await scenario('phone')
    await page.getByRole('button', { name: 'Add a field' }).click()
    await host(page).getByRole('button', { name: 'Email', exact: true }).click()
    // The new field opens on its label.
    await expect(settings(page).getByRole('textbox', { name: 'Label', exact: true })).toBeFocused()
    await page.keyboard.type('Second email')
    await page.keyboard.press('Escape')
    await expect(settings(page)).toBeHidden()
    expect((await labels(page))[5]).toBe('Second email')
    expect((await form(page)).schema.properties!.secondEmail).toBeDefined()

    await field(page, 'Second email, Email').getByRole('button', { name: 'More actions' }).click()
    await host(page).locator('c2-menu-item[value="up"]').click()
    expect((await labels(page))[4]).toBe('Second email')

    // A tap only selects; the settings have their own button.
    await pick(page, 'Full name, Short text')
    await expect(settings(page)).toBeHidden()
    await field(page, 'Full name, Short text').getByRole('button', { name: 'Settings' }).click()
    await expect(settings(page).getByRole('textbox', { name: 'Label', exact: true })).toHaveValue('Full name')
  })
})

test.describe('extension', () => {
  test('a field type of the app has its own drawing and settings', async ({ page, scenario }) => {
    await scenario('custom')
    await host(page).getByRole('button', { name: 'Score', exact: true }).click()
    // Its drawing is a picture: Tab goes past it.
    await expect(field(page, 'Score, Score').locator('input[type=range]')).toBeVisible()
    await field(page, 'Score, Score')
      .locator('input[type=range]')
      .evaluate((input) => input.focus())
    await expect(field(page, 'Score, Score').locator('input[type=range]')).not.toBeFocused()
    await settings(page).getByRole('button', { name: 'Make compact' }).click()
    const { schema, uiSchema } = await form(page)
    expect(schema.properties!.score).toEqual({ type: 'integer', minimum: 0, maximum: 10, title: 'Score' })
    expect(uiSchema.elements!.at(-1)).toEqual({ type: 'Control', scope: '#/properties/score', options: { widget: 'slider', compact: true } })
    await settings(page).getByRole('button', { name: 'Make large' }).click()
    expect((await form(page)).uiSchema.elements!.at(-1)!.options).toEqual({ widget: 'slider' })
  })

  test('parts made in code are kept, moved and deleted, not edited', async ({ page, scenario }) => {
    await scenario('code')
    await pick(page, 'Address, Part made in code')
    await expect(settings(page)).toContainText('This part was made in code.')
    await expect(field(page, 'Full name, Short text')).toContainText('Follows a rule made in code')
    await field(page, 'Address, Part made in code').getByRole('button', { name: 'Move Address' }).press('ArrowDown')
    expect((await form(page)).uiSchema.elements![1]).toEqual({ type: 'Group', label: 'Address', elements: [{ type: 'Control', scope: 'address.city' }] })
  })

  test('methods add and select fields', async ({ page, scenario }) => {
    await scenario()
    const key = await host(page).evaluate((element) => (element as FormBuilder).addField('email', 0))
    expect(key).toBe('email2')
    expect((await labels(page))[0]).toBe('Email')
    await host(page).evaluate((element) => (element as FormBuilder).selectField('attend'))
    await expect(settings(page).getByRole('textbox', { name: 'Label', exact: true })).toHaveValue('How will you attend?')
    expect(await host(page).evaluate((element) => (element as FormBuilder).addField('unknown'))).toBeUndefined()
  })
})

test('names itself, and speaks the page language', async ({ page, scenario }) => {
  await scenario('french')
  await expect(host(page)).toHaveHostAria('role', 'group')
  await expect(host(page)).toHaveHostAria('aria-label', 'Éditeur de formulaire')
  await expect(host(page).getByRole('button', { name: 'Texte court', exact: true })).toBeVisible()
  await expect(field(page, 'Dietary needs, Choix multiple')).toContainText('Si la réponse est In person à How will you attend?')
  await host(page).evaluate((element) => element.setAttribute('label', 'Inscription'))
  await expect(host(page)).toHaveHostAria('aria-label', 'Inscription')
})

test('shows the header and the actions of the app, in both modes', async ({ page, scenario }) => {
  await scenario()
  await expect(host(page).locator('[part="actions"]')).toBeHidden()
  await scenario('actions')
  await expect(page.getByRole('heading', { name: 'Spring conference' })).toBeVisible()
  await page.getByRole('radio', { name: 'Preview' }).click()
  await expect(page.getByRole('heading', { name: 'Spring conference' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible()
})

test('works again after it is moved in the page', async ({ page, scenario }) => {
  await scenario()
  await host(page).evaluate((element) => {
    const box = document.createElement('div')
    document.querySelector('main')!.append(box)
    box.append(element)
  })
  await pick(page, 'Full name, Short text')
  await page.keyboard.press('Delete')
  await expect(fields(page)).toHaveCount(4)
  await page.keyboard.press('Control+z')
  await expect(fields(page)).toHaveCount(5)
})

test('has no accessibility violation while editing, with problems, and in the preview', async ({ page, scenario }) => {
  await scenario('actions')
  await pick(page, DIET)
  await accessible(page)
  await pick(page, ATTEND)
  await settings(page).getByRole('textbox', { name: 'Label', exact: true }).fill('')
  await settings(page).getByRole('switch', { name: 'Required' }).focus()
  await accessible(page)
  await page.getByRole('radio', { name: 'Preview' }).click()
  await expect(page.getByRole('textbox', { name: 'Full name' })).toBeVisible()
  await accessible(page)
})

test.describe('edges', () => {
  test('reportProblems goes to the option or the condition that is wrong, not to the label', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    await settings(page).getByRole('textbox', { name: 'Option 1' }).fill('Online')
    await settings(page).getByRole('textbox', { name: 'Label', exact: true }).focus()
    expect(await host(page).evaluate((element) => (element as FormBuilder).reportProblems())).toBe(false)
    await expect(settings(page).getByRole('textbox', { name: 'Option 2' })).toBeFocused()

    await scenario()
    await pick(page, ATTEND)
    await page.keyboard.press('Delete')
    expect(await host(page).evaluate((element) => (element as FormBuilder).reportProblems())).toBe(false)
    await expect(
      settings(page)
        .getByRole('button', { name: 'Choose another' })
        .or(settings(page).getByRole('button', { name: 'Always show' }))
        .first(),
    ).toBeFocused()
  })

  test('a label left by any way names the property and is reported', async ({ page, scenario }) => {
    await scenario('empty')
    await host(page).getByRole('button', { name: 'Short text' }).click()
    await expect(settings(page).getByRole('textbox', { name: 'Label', exact: true })).toBeFocused()
    await page.keyboard.type('Arrival gate')
    // The app takes the builder off the page while the caret is in the label.
    await host(page).evaluate((element) => element.remove())
    const last = await page.evaluate(() => (window as unknown as { events: FormBuilderChangeEventDetail[] }).events.at(-1)!)
    expect(last.schema.properties).toEqual({ arrivalGate: { type: 'string', title: 'Arrival gate' } })
  })

  test('the first key press after a drag counts', async ({ page, scenario }) => {
    await scenario()
    const type = (await host(page).getByRole('button', { name: 'Number' }).boundingBox())!
    const target = (await field(page, ATTEND).boundingBox())!
    await page.mouse.move(type.x + 30, type.y + 10)
    await page.mouse.down()
    await page.mouse.move(target.x + 60, target.y + 10, { steps: 6 })
    await page.mouse.up()
    await expect(fields(page)).toHaveCount(6)
    await host(page).getByRole('button', { name: 'Date', exact: true }).press('Enter')
    await expect(fields(page)).toHaveCount(7)
  })

  test('a part made in code that lost its question can always show', async ({ page, scenario }) => {
    await scenario('broken-code')
    await pick(page, ATTEND)
    await page.keyboard.press('Delete')
    await fields(page).first().locator('.pick').click()
    await settings(page).getByRole('button', { name: 'Always show' }).click()
    expect(await host(page).evaluate((element) => (element as FormBuilder).problems)).toEqual([])
  })

  test('a stored form that comes back with its keys in another order keeps the history', async ({ page, scenario }) => {
    await scenario()
    await pick(page, ATTEND)
    await page.keyboard.press('Delete')
    await host(page).evaluate((element) => {
      const turn = (value: unknown): unknown =>
        Array.isArray(value)
          ? value.map(turn)
          : value && typeof value === 'object'
            ? Object.fromEntries(
                Object.entries(value)
                  .reverse()
                  .map(([key, entry]) => [key, turn(entry)]),
              )
            : value
      const builder = element as FormBuilder
      Object.assign(builder, { schema: turn(builder.schema), uiSchema: turn(builder.uiSchema) })
    })
    await expect(host(page).getByRole('button', { name: 'Undo' })).toBeEnabled()
    // Another form does not: an undo asked at once does not bring the old one back.
    await host(page).evaluate((element) => {
      const builder = element as FormBuilder
      builder.schema = { type: 'object', properties: { other: { type: 'string', title: 'Other' } } }
      builder.uiSchema = undefined
      builder.undo()
    })
    expect(await labels(page)).toEqual(['Other'])
  })

  test('takes a form written as text, and keeps its width in a centred parent', async ({ page, scenario }) => {
    await scenario('centred')
    await host(page).evaluate((element) => {
      const text = { schema: '{"type":"object","properties":{"city":{"type":"string","title":"City"}}}', uiSchema: undefined }
      Object.assign(element, text)
    })
    await expect(field(page, 'City, Short text')).toBeVisible()
    expect((await host(page).boundingBox())!.width).toBeGreaterThan(900)
  })

  test('Escape closes an open list first, then leaves the settings', async ({ page, scenario }) => {
    await scenario()
    await pick(page, DIET)
    const select = settings(page).locator('c2-select').first()
    await select.click()
    await expect(select.locator('c2-list-item').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(select.locator('c2-list-item').first()).toBeHidden()
    await expect(field(page, DIET).locator('.pick')).not.toBeFocused()
    await settings(page).getByRole('textbox', { name: 'Label', exact: true }).press('Escape')
    await expect(field(page, DIET).locator('.pick')).toBeFocused()
  })

  test('what happens in an open sheet is said inside it', async ({ page, scenario }) => {
    await scenario('phone')
    await host(page).getByRole('button', { name: 'Add a field' }).click()
    await host(page).locator('[data-type=date]').click()
    await expect(host(page).locator('c2-sheet .sheet-live')).toContainText('Date')
  })
})

test('an app that draws itself again with the form it knows does not interrupt the writing', async ({ page, scenario }) => {
  await scenario()
  const first = await form(page)
  await pick(page, 'Full name, Short text')
  const label = settings(page).getByRole('textbox', { name: 'Label', exact: true })
  const again = (value: Awaited<ReturnType<typeof form>>) =>
    host(page).evaluate(async (element, given) => {
      Object.assign(element, given)
      await (element as FormBuilder).updateComplete
    }, value)
  await label.fill('Your na')
  await again(first)
  await expect(label).toHaveValue('Your na')
  await label.press('Tab')
  const second = await form(page)
  await label.fill('Your name')
  await again(second)
  await expect(label).toHaveValue('Your name')
  await label.press('Tab')
  expect((await form(page)).schema.properties!.name.title).toBe('Your name')
  // Once nothing is being written, the first form is a form to show.
  await again(first)
  expect((await labels(page))[0]).toBe('Full name *')

  // Once the app has handed back a later form, the first one is a reset.
  await pick(page, 'Full name, Short text')
  await label.fill('Name')
  await label.press('Tab')
  await again(await form(page))
  await label.fill('Name on')
  await again(first)
  expect((await labels(page))[0]).toBe('Full name *')
})

test('a condition on a box to tick is a question and an answer', async ({ page, scenario }) => {
  await scenario()
  await host(page).evaluate((element) => {
    Object.assign(element, {
      schema: { type: 'object', properties: { news: { type: 'boolean', title: 'News' }, why: { type: 'string', title: 'Why' } } },
      uiSchema: undefined,
    })
  })
  await pick(page, 'Why, Short text')
  await choose(page, settings(page).locator('c2-select').last(), 'Only if')
  const selects = settings(page).locator('.rule c2-select')
  await expect(selects).toHaveCount(2)
  await choose(page, selects.last(), 'No')
  expect(await ruleOf(page, '#/properties/why')).toEqual({ effect: 'SHOW', condition: { scope: '#/properties/news', schema: { not: { const: true } } } })
  expect((await selects.last().boundingBox())!.width).toBe((await selects.first().boundingBox())!.width)
  await page.getByRole('radio', { name: 'Preview' }).click()
  await expect(page.getByRole('textbox', { name: 'Why' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'News' }).click()
  await expect(page.getByRole('textbox', { name: 'Why' })).toHaveCount(0)
})

test('a drag whose release was lost ends at the next move', async ({ page, scenario }) => {
  await scenario()
  const grip = fields(page).first().locator('.grip')
  const send = (type: string, x: number, y: number, buttons: number) =>
    grip.dispatchEvent(type, {
      pointerId: 7,
      pointerType: 'mouse',
      button: type === 'pointermove' ? -1 : 0,
      buttons,
      clientX: x,
      clientY: y,
      bubbles: true,
      composed: true,
    })
  const box = (await grip.boundingBox())!
  await send('pointerdown', box.x + 5, box.y + 5, 1)
  await send('pointermove', box.x + 9, box.y + 90, 0)
  await expect(host(page).locator('.ghost')).toHaveCount(0)
  // And the next one works.
  await send('pointerdown', box.x + 5, box.y + 5, 1)
  await send('pointermove', box.x + 9, box.y + 90, 1)
  await send('pointermove', box.x + 9, box.y + 95, 1)
  await expect(host(page).locator('.ghost')).toBeVisible()
  await send('pointermove', box.x + 9, box.y + 120, 0)
  await expect(host(page).locator('.ghost')).toHaveCount(0)
  expect(await changes(page)).toBe(0)
})

test('what is typed in the header reaches the page, in the preview too', async ({ page, scenario }) => {
  await scenario()
  await host(page).evaluate((element) => {
    element.insertAdjacentHTML('beforeend', '<input slot="header" aria-label="Form title" />')
    document.body.addEventListener('input', () => (document.body.dataset.typed = String(Number(document.body.dataset.typed ?? 0) + 1)))
  })
  await page.getByRole('radio', { name: 'Preview' }).click()
  await page.getByRole('textbox', { name: 'Form title' }).fill('Conference')
  await expect(page.locator('body')).toHaveAttribute('data-typed', '1')
  await page.getByRole('textbox', { name: 'Full name' }).fill('Ada')
  await expect(page.locator('body')).toHaveAttribute('data-typed', '1')
})

test('the wheel over it moves the page while it has nothing to scroll', async ({ page, scenario }) => {
  await scenario('empty')
  await host(page).evaluate((element) => (element.style.height = 'auto'))
  expect(await wheelOver(page, host(page).locator('.canvas'))).toBeGreaterThan(0)
})
