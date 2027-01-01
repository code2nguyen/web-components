import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test, expect } from '../../../tests/component-fixture'

// A form-associated custom element is submitted under its `name` *content attribute*, not its property. A framework
// that creates the element on the client (React 19 after a client-side navigation, a row added from state) sets
// `name` as a property, so every form control must reflect it or `new FormData(form)` silently leaves it out.
// Each case creates its element with `document.createElement`, sets `.name` and a value as properties only, appends it
// to a form and reads the form back. A form-associated element added without a case here fails the coverage test.

const require = createRequire(import.meta.url)
const manifest = JSON.parse(readFileSync(require.resolve('@c2n/components/custom-elements.json'), 'utf8')) as {
  modules?: { declarations?: { tagName?: string }[] }[]
}
const tags = (manifest.modules ?? []).flatMap((module) => (module.declarations ?? []).flatMap((declaration) => declaration.tagName ?? []))

/** What `new FormData(form).getAll('field')` holds once each element is set up by `setUp` in the page below. */
const submitted: Record<string, string[]> = {
  'c2-angle-slider': ['90'],
  'c2-autocomplete': ['cdg'],
  'c2-button-group': ['b'],
  'c2-cascader': ['zhejiang;ningbo'],
  'c2-chat-input': ['Hello'],
  'c2-checkbox': ['yes'],
  'c2-checkbox-group': ['email', 'sms'],
  'c2-code-editor': ['let a = 1'],
  'c2-color-select': ['#2563eb'],
  'c2-cron-editor': ['30 9 * * 1-5'],
  'c2-date-fields': ['2026-10-17'],
  'c2-date-input': ['2026-10-17'],
  'c2-date-selector': ['2026-10-17'],
  'c2-date-strip': ['2026-10-17'],
  'c2-date-time-picker': ['2026-10-17T09:30'],
  'c2-duration-input': ['5400'],
  'c2-image-uploader': ['photo.png'],
  'c2-inline-edit': ['Apollo'],
  'c2-json-editor': ['{"city":"Paris"}'],
  'c2-json-form': ['{"city":"Paris"}'],
  'c2-keypad': ['42.5'],
  'c2-key-value-editor': ['API_KEY=secret'],
  'c2-map-chart': ['DEU', 'POL'],
  'c2-mask-input': ['abc'],
  'c2-mention-field': ['Ask @ada'],
  'c2-mention-textarea': ['Ask @ada'],
  'c2-money-input': ['1250'],
  'c2-month-picker': ['2026-10'],
  'c2-native-select': ['eu'],
  'c2-notepad': ['Notes'],
  'c2-new-password-field': ['hunter2'],
  'c2-number-input': ['42'],
  'c2-otp-input': ['1234'],
  'c2-page-editor': ['<p>Page</p>'],
  'c2-password-field': ['hunter2'],
  'c2-phone-input': ['+33612345678'],
  'c2-query-input': ['status:open'],
  'c2-questionnaire': ['{"q1":"yes"}'],
  'c2-quick-time-menu': ['2026-11-12T09:00'],
  'c2-radio': ['a'],
  'c2-radio-group': ['a'],
  'c2-range-slider': ['20', '60'],
  'c2-rate': ['3'],
  'c2-recent-search-field': ['query'],
  'c2-recurrence-editor': ['FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE'],
  // Each keyed row's data-reorder-key, in the order the value set.
  'c2-reorder-list': ['b', 'a'],
  'c2-rich-text-editor': ['Hello **world**'],
  'c2-search-field': ['query'],
  'c2-select': ['eu'],
  // The signature as SVG markup: the pad's size, the export ink and one path per stroke.
  'c2-signature-pad': [
    '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="200" viewBox="0 0 360 200"><g fill="none" stroke="#18181b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 10L40 30"/></g></svg>',
  ],
  'c2-slider': ['30'],
  'c2-switch': ['on'],
  'c2-tag-input': ['red', 'blue'],
  'c2-text-field': ['Ada'],
  'c2-text-field-clear': ['Ada'],
  'c2-textarea': ['Long text'],
  'c2-tier-editor': ['[{"upTo":1000,"value":0.05},{"upTo":null,"value":0.03}]'],
  'c2-time-input': ['09:30'],
  'c2-time-slot-picker': ['2026-10-17T09:00:00Z'],
  'c2-tree-select': ['eu'],
  'c2-unit-input': ['42'],
  'c2-upload': ['notes.txt'],
  'c2-wheel-picker': ['5;10'],
}

// Form-associated elements that reflect `name` but are not an entry of `new FormData(form)` on their own.
const reflectOnly: Record<string, string> = {
  'c2-button': 'a submit button is an entry of the submission it triggers only',
  'c2-hold-button': 'a button that submits: an entry of the submission it triggers only',
  'c2-progress-button': 'a button that submits: an entry of the submission it triggers only',
  'c2-split-button': 'its main half is a submit button: an entry of the submission it triggers only',
}

// Form-associated elements whose entries are not under `name` itself, each covered by a test of its own below.
const ownCase: Record<string, string> = {
  'c2-address-field': 'submits name[line1], name[city]… and name[country], one entry per part of the country format',
  'c2-card-input': 'submits name[number], name[expiry] and name[cvc], typed in by the user only',
  'c2-choice-matrix': 'submits one name[row] entry per choice',
  'c2-document-checklist': 'submits one name[requirement] entry per file, under the row it was uploaded to (covered in document-checklist.spec.ts)',
  'c2-input-matrix': 'submits one name[row][column] entry per value',
  'c2-record-merge': 'submits one name[field] entry per field, the record chosen for it',
  'c2-scorecard': 'submits one name[criterion] entry per answer, the point chosen',
  'c2-quantity-picker': "submits one entry per counter, under each c2-quantity's own name (covered in quantity-picker.spec.ts)",
}

test('every form-associated element has a FormData case', async ({ page, renderScenario }) => {
  await renderScenario('')
  const formAssociated = await page.evaluate(
    (names) => names.filter((name) => (customElements.get(name) as { formAssociated?: boolean } | undefined)?.formAssociated === true),
    tags,
  )
  expect(formAssociated.length).toBeGreaterThan(30)
  expect(formAssociated.filter((tag) => !(tag in submitted) && !(tag in reflectOnly) && !(tag in ownCase))).toEqual([])
})

test('a client-created control is submitted under the name set as a property', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const outcome = await page.evaluate(
    async (cases) => {
      type Control = HTMLElement & Record<string, unknown> & { updateComplete?: Promise<unknown> }
      // Values are set as properties only, the way a framework hands them to a client-created element.
      const setUp: Record<string, (element: Control) => void> = {
        'c2-autocomplete': (e) => (e.value = 'cdg'),
        'c2-button-group': (e) => Object.assign(e, { selection: 'single', value: 'b' }),
        'c2-cascader': (e) => (e.value = ['zhejiang', 'ningbo']),
        'c2-chat-input': (e) => (e.value = 'Hello'),
        'c2-checkbox': (e) => Object.assign(e, { value: 'yes', checked: true }),
        'c2-checkbox-group': (e) => (e.value = ['email', 'sms']),
        'c2-code-editor': (e) => (e.value = 'let a = 1'),
        'c2-color-select': (e) => (e.color = '#2563eb'),
        'c2-cron-editor': (e) => (e.value = '30 9 * * 1-5'),
        'c2-date-fields': (e) => (e.value = '2026-10-17'),
        'c2-date-input': (e) => (e.value = '2026-10-17'),
        'c2-date-selector': (e) => (e.from = '2026-10-17'),
        'c2-date-strip': (e) => (e.value = '2026-10-17'),
        'c2-date-time-picker': (e) => (e.value = '2026-10-17T09:30'),
        'c2-duration-input': (e) => (e.value = 5400),
        'c2-image-uploader': (e) => (e.value = [new File(['x'], 'photo.png', { type: 'image/png' })]),
        'c2-inline-edit': (e) => (e.value = 'Apollo'),
        'c2-json-editor': (e) => (e.value = { city: 'Paris' }),
        'c2-json-form': (e) => Object.assign(e, { schema: { type: 'object', properties: { city: { type: 'string' } } }, value: { city: 'Paris' } }),
        'c2-key-value-editor': (e) => (e.entries = [{ key: 'API_KEY', value: 'secret' }]),
        'c2-map-chart': (e) => (e.value = ['DEU', 'POL']),
        'c2-mask-input': (e) => (e.value = 'abc'),
        'c2-mention-field': (e) => (e.value = 'Ask @ada'),
        'c2-mention-textarea': (e) => (e.value = 'Ask @ada'),
        'c2-money-input': (e) => (e.value = '1250'),
        'c2-month-picker': (e) => (e.value = '2026-10'),
        'c2-native-select': (e) => Object.assign(e, { options: ['us', 'eu'], value: 'eu' }),
        'c2-notepad': (e) => (e.value = 'Notes'),
        'c2-new-password-field': (e) => (e.value = 'hunter2'),
        'c2-number-input': (e) => (e.value = '42'),
        'c2-otp-input': (e) => (e.value = '1234'),
        'c2-page-editor': (e) => (e.value = '<p>Page</p>'),
        'c2-password-field': (e) => (e.value = 'hunter2'),
        'c2-phone-input': (e) => (e.value = '+33612345678'),
        'c2-query-input': (e) => (e.value = 'status:open'),
        'c2-questionnaire': (e) => (e.answers = { q1: 'yes' }),
        'c2-quick-time-menu': (e) => (e.value = '2026-11-12T09:00'),
        'c2-radio': (e) => Object.assign(e, { value: 'a', checked: true }),
        'c2-radio-group': (e) => (e.value = 'a'),
        'c2-angle-slider': (e) => (e.value = 90),
        'c2-keypad': (e) => (e.value = '42.5'),
        'c2-range-slider': (e) => Object.assign(e, { valueStart: 20, valueEnd: 60 }),
        'c2-rate': (e) => (e.value = 3),
        'c2-recent-search-field': (e) => (e.value = 'query'),
        'c2-recurrence-editor': (e) => (e.value = 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE'),
        'c2-reorder-list': (e) => {
          for (const key of ['a', 'b']) {
            const row = document.createElement('div')
            row.dataset.reorderKey = key
            row.textContent = key
            e.append(row)
          }
          e.value = ['b', 'a']
        },
        'c2-signature-pad': (e) =>
          (e.strokes = [
            [
              [10, 10],
              [40, 30],
            ],
          ]),
        'c2-rich-text-editor': (e) => (e.value = 'Hello **world**'),
        'c2-search-field': (e) => (e.value = 'query'),
        'c2-select': (e) => (e.value = ['eu']),
        'c2-slider': (e) => (e.value = 30),
        'c2-switch': (e) => (e.checked = true),
        'c2-tag-input': (e) => (e.value = ['red', 'blue']),
        'c2-text-field': (e) => (e.value = 'Ada'),
        'c2-text-field-clear': (e) => (e.value = 'Ada'),
        'c2-textarea': (e) => (e.value = 'Long text'),
        'c2-tier-editor': (e) =>
          (e.tiers = [
            { upTo: 1000, value: 0.05 },
            { upTo: null, value: 0.03 },
          ]),
        'c2-time-input': (e) => (e.value = '09:30'),
        'c2-time-slot-picker': (e) => (e.value = '2026-10-17T09:00:00Z'),
        'c2-tree-select': (e) => (e.value = ['eu']),
        'c2-unit-input': (e) => (e.value = '42'),
        'c2-upload': (e) => (e.value = [new File(['hello'], 'notes.txt', { type: 'text/plain' })]),
        'c2-wheel-picker': (e) => Object.assign(e, { columns: [{ options: ['4', '5', '6'] }, { options: ['0', '5', '10'] }], value: ['5', '10'] }),
        'c2-button': (e) => Object.assign(e, { type: 'submit', value: 'go' }),
        'c2-hold-button': (e) => Object.assign(e, { type: 'submit', value: 'go' }),
        'c2-progress-button': (e) => Object.assign(e, { type: 'submit', value: 'go' }),
        'c2-split-button': (e) => Object.assign(e, { type: 'submit', value: 'go' }),
      }
      const form = document.querySelector('form')!
      const results: Record<string, { attribute: string | null; entries: string[] } | { error: string }> = {}
      for (const tag of cases) {
        try {
          form.replaceChildren()
          const element = document.createElement(tag) as Control
          element.name = 'field'
          setUp[tag]?.(element)
          form.append(element)
          await element.updateComplete
          await element.updateComplete
          const entries = new FormData(form).getAll('field').map((entry) => (entry instanceof File ? entry.name : entry))
          results[tag] = { attribute: element.getAttribute('name'), entries }
        } catch (error) {
          results[tag] = { error: String((error as Error).stack ?? error) }
        }
      }
      return results
    },
    [...Object.keys(submitted), ...Object.keys(reflectOnly)],
  )

  for (const [tag, entries] of Object.entries(submitted)) {
    expect.soft(outcome[tag], tag).toEqual({ attribute: 'field', entries })
  }
  for (const tag of Object.keys(reflectOnly)) expect.soft(outcome[tag]?.attribute, tag).toBe('field')
})

test('c2-date-selector reflects end-name and submits the end of the range under it', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const outcome = await page.evaluate(async () => {
    const element = document.createElement('c2-date-selector') as HTMLElement & Record<string, unknown> & { updateComplete: Promise<unknown> }
    Object.assign(element, { name: 'start', endName: 'end', from: '2026-10-17', to: '2026-10-24' })
    document.querySelector('form')!.append(element)
    await element.updateComplete
    return { attribute: element.getAttribute('end-name'), data: Object.fromEntries(new FormData(document.querySelector('form')!)) }
  })
  expect(outcome).toEqual({ attribute: 'end', data: { start: '2026-10-17', end: '2026-10-24' } })
})

test('c2-date-selector submits a comparison range under name-compare and name-compare-end', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const data = await page.evaluate(async () => {
    const element = document.createElement('c2-date-selector') as HTMLElement & Record<string, unknown> & { updateComplete: Promise<unknown> }
    Object.assign(element, { name: 'period', from: '2026-10-17', to: '2026-10-23', compare: 'previous-period' })
    document.querySelector('form')!.append(element)
    await element.updateComplete
    return Object.fromEntries(new FormData(document.querySelector('form')!))
  })
  expect(data).toEqual({ period: '2026-10-17', 'period-end': '2026-10-23', 'period-compare': '2026-10-10', 'period-compare-end': '2026-10-16' })
})

test('a multiple c2-autocomplete submits one entry per pick under the name set as a property', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const outcome = await page.evaluate(async () => {
    const element = document.createElement('c2-autocomplete') as HTMLElement & Record<string, unknown> & { updateComplete: Promise<unknown> }
    Object.assign(element, {
      name: 'accounts',
      multiple: true,
      itemKey: 'id',
      value: 'typed query',
      selectedItems: [
        { id: 'acme', label: 'Acme' },
        { id: 'hooli', label: 'Hooli' },
      ],
    })
    document.querySelector('form')!.append(element)
    await element.updateComplete
    return { attribute: element.getAttribute('name'), entries: [...new FormData(document.querySelector('form')!)] }
  })
  expect(outcome).toEqual({
    attribute: 'accounts',
    entries: [
      ['accounts', 'acme'],
      ['accounts', 'hooli'],
    ],
  })
})

test('c2-choice-matrix reflects a name set as a property and submits one name[row] entry per choice', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const outcome = await page.evaluate(async () => {
    const element = document.createElement('c2-choice-matrix') as HTMLElement & Record<string, unknown> & { updateComplete: Promise<unknown> }
    Object.assign(element, {
      name: 'perm',
      rows: [
        { value: 'issues', label: 'Issues' },
        { value: 'pulls', label: 'Pull requests' },
      ],
      columns: [
        { value: 'read', label: 'Read' },
        { value: 'write', label: 'Write' },
      ],
      value: { issues: ['read', 'write'], pulls: ['read'] },
    })
    document.querySelector('form')!.append(element)
    await element.updateComplete
    return { attribute: element.getAttribute('name'), entries: [...new FormData(document.querySelector('form')!)] }
  })
  expect(outcome).toEqual({
    attribute: 'perm',
    entries: [
      ['perm[issues]', 'read'],
      ['perm[issues]', 'write'],
      ['perm[pulls]', 'read'],
    ],
  })
})

test('c2-input-matrix reflects a name set as a property and submits one name[row][column] entry per value', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const outcome = await page.evaluate(async () => {
    const element = document.createElement('c2-input-matrix') as HTMLElement & Record<string, unknown> & { updateComplete: Promise<unknown> }
    Object.assign(element, {
      name: 'qty',
      rows: [
        { value: 's', label: 'S' },
        { value: 'm', label: 'M' },
      ],
      columns: [
        { value: 'red', label: 'Red' },
        { value: 'blue', label: 'Blue' },
      ],
      value: { s: { red: 4, blue: 2 }, m: { blue: 1.5 } },
    })
    document.querySelector('form')!.append(element)
    await element.updateComplete
    return { attribute: element.getAttribute('name'), entries: [...new FormData(document.querySelector('form')!)] }
  })
  expect(outcome).toEqual({
    attribute: 'qty',
    entries: [
      ['qty[s][red]', '4'],
      ['qty[s][blue]', '2'],
      ['qty[m][blue]', '1.5'],
    ],
  })
})

test('c2-record-merge reflects a name set as a property and submits the record chosen for each field', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const outcome = await page.evaluate(async () => {
    const element = document.createElement('c2-record-merge') as HTMLElement & Record<string, unknown> & { updateComplete: Promise<unknown> }
    Object.assign(element, {
      name: 'merge',
      records: [
        { id: 'a', label: 'A', values: { name: 'Ada', phone: '' } },
        { id: 'b', label: 'B', values: { name: 'A.', phone: '+44' } },
      ],
      value: { phone: 'b' },
    })
    document.querySelector('form')!.append(element)
    await element.updateComplete
    return { attribute: element.getAttribute('name'), entries: [...new FormData(document.querySelector('form')!)] }
  })
  // Every field without a choice is on the primary record, the first.
  expect(outcome).toEqual({
    attribute: 'merge',
    entries: [
      ['merge[name]', 'a'],
      ['merge[phone]', 'b'],
    ],
  })
})

test('c2-scorecard reflects a name set as a property and submits one name[criterion] entry per answer', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const outcome = await page.evaluate(async () => {
    const element = document.createElement('c2-scorecard') as HTMLElement & Record<string, unknown> & { updateComplete: Promise<unknown> }
    Object.assign(element, {
      name: 'sc',
      rows: [
        { value: 'design', label: 'Design' },
        { value: 'code', label: 'Code' },
      ],
      columns: [
        { value: '1', label: 'No' },
        { value: '2', label: 'Yes' },
      ],
      value: { design: '2' },
    })
    document.querySelector('form')!.append(element)
    await element.updateComplete
    return { attribute: element.getAttribute('name'), entries: [...new FormData(document.querySelector('form')!)] }
  })
  expect(outcome).toEqual({ attribute: 'sc', entries: [['sc[design]', '2']] })
})

test('c2-card-input reflects a name set as a property and submits name[number], name[expiry] and name[cvc]', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  // The card has no value property: it can only be typed in, so the entries come from the inputs.
  await page.evaluate(() => {
    const element = document.createElement('c2-card-input') as HTMLElement & { name: string }
    element.name = 'card'
    document.querySelector('form')!.append(element)
  })
  await expect(page.locator('c2-card-input')).toHaveAttribute('name', 'card')
  await page.getByRole('textbox', { name: 'Card number' }).fill('4242424242424242')
  await page.getByRole('textbox', { name: 'Expiry date (MM / YY)' }).fill('1240')
  await page.getByRole('textbox', { name: 'Security code' }).fill('123')
  expect(await page.locator('form').evaluate((form: HTMLFormElement) => [...new FormData(form)])).toEqual([
    ['card[number]', '4242424242424242'],
    ['card[expiry]', '2040-12'],
    ['card[cvc]', '123'],
  ])
})

test('c2-address-field reflects a name set as a property and submits one name[part] entry per part, then name[country]', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  await page.evaluate(() => {
    const element = document.createElement('c2-address-field') as HTMLElement & { name: string; value: object }
    element.name = 'ship'
    element.value = { line1: '8 rue de Rivoli', postalCode: '75004', city: 'Paris', country: 'FR' }
    document.querySelector('form')!.append(element)
  })
  await expect(page.locator('c2-address-field')).toHaveAttribute('name', 'ship')
  await expect
    .poll(() => page.locator('form').evaluate((form: HTMLFormElement) => [...new FormData(form)]))
    .toEqual([
      ['ship[line1]', '8 rue de Rivoli'],
      ['ship[line2]', ''],
      ['ship[postalCode]', '75004'],
      ['ship[city]', 'Paris'],
      ['ship[country]', 'FR'],
    ])
})
