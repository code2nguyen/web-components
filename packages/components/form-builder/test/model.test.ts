import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { JsonSchema } from '@c2n/json-form'
import {
  brokenRule,
  candidates,
  createItem,
  duplicateItem,
  equalJson,
  insertItem,
  keyFromLabel,
  keyOf,
  moveEntry,
  newOption,
  problemsOf,
  readForm,
  rekey,
  removeItem,
  renameOption,
  settleForm,
  updateItem,
  writeForm,
  type BuilderForm,
} from '../src/model.ts'

const schema = {
  type: 'object' as const,
  $defs: { kept: { type: 'string' as const } },
  required: ['name', 'attend', 'internal'],
  properties: {
    name: { type: 'string' as const, title: 'Full name', minLength: 2 },
    attend: { type: 'string' as const, title: 'How will you attend?', enum: ['In person', 'Online'] },
    diet: { type: 'array' as const, title: 'Dietary needs', uniqueItems: true, items: { type: 'string' as const, enum: ['Vegan', 'Gluten free'] } },
    menu: { type: 'string' as const, title: 'Menu' },
    internal: { type: 'string' as const },
  },
}
const uiSchema = {
  type: 'VerticalLayout' as const,
  elements: [
    { type: 'Label' as const, text: 'About you', options: { heading: true } },
    { type: 'Control' as const, scope: '#/properties/name' },
    { type: 'Control' as const, scope: '#/properties/attend' },
    { type: 'Control' as const, scope: 'diet', rule: { effect: 'SHOW' as const, condition: { scope: 'attend', schema: { const: 'In person' } } } },
    {
      type: 'Control' as const,
      scope: '#/properties/menu',
      rule: { effect: 'SHOW' as const, condition: { scope: '#/properties/diet', schema: { type: 'array' as const, contains: { const: 'Vegan' } } } },
    },
  ],
}

const by = (form: BuilderForm, key: string) => form.items.find((item) => item.key === key)!
const elementOf = (form: BuilderForm, key: string) =>
  writeForm(form).uiSchema.elements!.find((element) => keyOf((element as { scope?: string }).scope) === key)!

test('a form read and written back is the same form', () => {
  const written = writeForm(readForm(schema, uiSchema))
  assert.deepEqual(written.schema, schema)
  assert.deepEqual(written.uiSchema.elements!.slice(0, 3), uiSchema.elements.slice(0, 3))
  // Rules come back in the builder's own spelling, with the same meaning.
  assert.deepEqual(written.uiSchema.elements![3].rule, { effect: 'SHOW', condition: { scope: '#/properties/attend', schema: { const: 'In person' } } })
  assert.deepEqual(written.uiSchema.elements![4].rule, uiSchema.elements[4].rule)
})

test('without a UI schema every property is a part, in schema order', () => {
  const form = readForm(schema, undefined)
  assert.deepEqual(
    form.items.map((item) => item.key),
    ['name', 'attend', 'diet', 'menu', 'internal'],
  )
  assert.equal(by(form, 'internal').label, 'Internal')
})

test('parts the builder has no settings for pass through untouched', () => {
  const group = { type: 'Group' as const, label: 'Address', elements: [{ type: 'Control' as const, scope: 'address.city' }] }
  const custom = { type: 'Control' as const, scope: 'name', rule: { effect: 'HIDE' as const, condition: { scope: 'attend', schema: { const: 'Online' } } } }
  const form = readForm(
    { ...schema, properties: { ...schema.properties, address: { type: 'object' } } },
    { type: 'Group', label: 'Root', elements: [group, custom] },
  )
  const written = writeForm(form)
  assert.equal(form.items[0].key, '')
  assert.deepEqual(written.uiSchema, { type: 'Group', label: 'Root', elements: [group, custom] })
  assert.deepEqual(written.schema.properties!.address, { type: 'object' })
})

test('a property placed twice is left to code', () => {
  const twice = [
    { type: 'Control' as const, scope: 'name', label: 'Yours' },
    { type: 'Control' as const, scope: 'name', label: 'Theirs' },
  ]
  const form = readForm(schema, { type: 'VerticalLayout', elements: twice })
  assert.deepEqual(
    form.items.map((item) => item.key),
    ['', ''],
  )
  assert.deepEqual(writeForm(form).uiSchema.elements, twice)
  assert.deepEqual(writeForm(form).schema.properties!.name, schema.properties.name)
})

test('a label the element carries is edited there, and keeps the title it hides', () => {
  const form = readForm(schema, { type: 'VerticalLayout', elements: [{ type: 'Control', scope: 'name', label: 'Your name' }] })
  const written = writeForm(updateItem(form, form.items[0].id, { label: 'Name on the badge' }))
  assert.equal(written.uiSchema.elements![0].label, 'Name on the badge')
  assert.equal(written.schema.properties!.name.title, 'Full name')
})

test('renaming an answer or a question keeps the conditions that use it', () => {
  let form = readForm(schema, uiSchema)
  const attend = by(form, 'attend')
  form = updateItem(form, attend.id, renameOption(attend, attend.options![0].id, 'On site'))
  const written = writeForm(form)
  // Stored answers stay valid: the option keeps its value and gets a title.
  assert.deepEqual(written.schema.properties!.attend.oneOf, [
    { const: 'In person', title: 'On site' },
    { const: 'Online', title: 'Online' },
  ])
  assert.deepEqual(written.uiSchema.elements![3].rule!.condition, { scope: '#/properties/attend', schema: { const: 'In person' } })

  form = rekey(form, attend.id, 'visit')
  assert.deepEqual(elementOf(form, 'diet').rule!.condition, { scope: '#/properties/visit', schema: { const: 'In person' } })
  assert.deepEqual(writeForm(form).schema.required, ['name', 'visit', 'internal'])
})

test('a rule whose question or answer is gone is left out, so the field shows', () => {
  const form = readForm(schema, uiSchema)
  const attend = by(form, 'attend')
  const without = removeItem(form, attend.id)
  assert.equal(brokenRule(without, by(without, 'diet')), 'question')
  assert.equal(elementOf(without, 'diet').rule, undefined)

  const answerless = updateItem(form, attend.id, { options: attend.options!.slice(1) })
  assert.equal(brokenRule(answerless, by(answerless, 'diet')), 'answer')
  assert.equal(elementOf(answerless, 'diet').rule, undefined)
})

test('a rule whose question moved below still works, and is marked', () => {
  let form = readForm(schema, uiSchema)
  form = { ...form, items: moveEntry(form.items, by(form, 'attend').id, form.items.length) }
  assert.equal(brokenRule(form, by(form, 'diet')), 'order')
  assert.ok(elementOf(form, 'diet').rule)
  assert.deepEqual(problemsOf(form, by(form, 'diet')), [{ kind: 'rule', cause: 'order' }])
})

test('"is not" and "does not include" wait for an answer', () => {
  let form = readForm(schema, uiSchema)
  form = updateItem(form, by(form, 'diet').id, { condition: { ...by(form, 'diet').condition!, operator: 'is-not' } })
  form = updateItem(form, by(form, 'menu').id, { condition: { ...by(form, 'menu').condition!, operator: 'includes-not' } })
  const written = writeForm(form)
  assert.deepEqual(
    written.uiSchema.elements!.slice(3).map((element) => (element.rule!.condition as { schema: unknown }).schema),
    [
      { type: 'string', not: { const: 'In person' } },
      { type: 'array', not: { contains: { const: 'Vegan' } } },
    ],
  )
  const again = readForm(written.schema, written.uiSchema)
  assert.equal(by(again, 'diet').condition!.operator, 'is-not')
  assert.equal(by(again, 'menu').condition!.operator, 'includes-not')
})

test('candidates are the questions above, nearest first', () => {
  const form = readForm(schema, uiSchema)
  assert.deepEqual(
    candidates(form, by(form, 'menu')).map((item) => item.key),
    ['diet', 'attend'],
  )
  assert.deepEqual(candidates(form, by(form, 'attend')), [])
})

test('keys come from the label', () => {
  assert.equal(keyFromLabel('How will you attend?'), 'howWillYouAttend')
  assert.equal(keyFromLabel('Prénom de l’invité'), 'prenomDeLinvite')
  assert.equal(keyFromLabel('出席'), '')
  assert.ok(keyFromLabel('Is there anything at all that you would like us to know before you come').length <= 40)

  let form = readForm(schema, uiSchema)
  const item = createItem(form, 'Name', { type: 'string' }, undefined)
  assert.equal(item.key, 'name2')
  form = insertItem(form, item, 0)
  assert.equal(rekey(form, item.id, keyFromLabel('出席')).items[0].key, 'field')
  // A property the UI schema does not place is taken too.
  assert.equal(rekey(form, item.id, 'internal').items[0].key, 'internal2')
})

test('two options never store the same value', () => {
  const form = readForm(schema, uiSchema)
  const attend = by(form, 'attend')
  const options = [{ ...attend.options![0], label: 'On site' }, attend.options![1], newOption(form, 'In person', attend), newOption(form, 'Online', attend)]
  const changed = updateItem(form, attend.id, { options })
  assert.deepEqual(
    writeForm(changed).schema.properties!.attend.oneOf!.map((option) => option.const),
    ['In person', 'Online', 'In person 2', 'Online 2'],
  )
  assert.deepEqual(problemsOf(changed, by(changed, 'attend')), [{ kind: 'duplicate-option', option: options[3].id }])
})

test('problems: no label, no options, an empty option, limits the wrong way round', () => {
  let form = readForm(
    { type: 'object', properties: { day: { type: 'string', format: 'date', formatMinimum: '2027-04-01', formatMaximum: '2027-03-01' } } },
    undefined,
  )
  assert.deepEqual(problemsOf(form, form.items[0]), [{ kind: 'limits' }])
  form = updateItem(form, form.items[0].id, { label: ' ' })
  assert.equal(problemsOf(form, form.items[0])[0].kind, 'label')
  const choice = createItem(form, 'Pick', { type: 'string', enum: [] }, undefined)
  assert.deepEqual(problemsOf(insertItem(form, choice, 0), choice), [{ kind: 'no-options' }])
  const empty = newOption(form, '', { schema: undefined, options: [] })
  const filled = { ...choice, options: [empty] }
  assert.deepEqual(problemsOf(insertItem(form, filled, 0), filled), [{ kind: 'empty-option', option: empty.id }])
})

test('a copy has its own key and options, and the same condition', () => {
  const form = readForm(schema, uiSchema)
  const { form: next, copy } = duplicateItem(form, by(form, 'diet').id)!
  assert.equal(copy.key, 'dietaryNeeds')
  assert.deepEqual(elementOf(next, 'dietaryNeeds').rule, elementOf(next, 'diet').rule)
  assert.notEqual(copy.options![0].id, by(form, 'diet').options![0].id)
  assert.equal(next.items.indexOf(copy), form.items.indexOf(by(form, 'diet')) + 1)
})

test('a new option of a yes or no question keeps true and false', () => {
  const form = readForm(undefined, undefined)
  const item = createItem(
    form,
    'Will you come?',
    {
      type: 'boolean',
      oneOf: [
        { const: true, title: 'Oui' },
        { const: false, title: 'Non' },
      ],
    },
    undefined,
  )
  const written = writeForm(insertItem(form, item, 0))
  assert.deepEqual(written.schema.properties!.willYouCome, {
    type: 'boolean',
    title: 'Will you come?',
    oneOf: [
      { const: true, title: 'Oui' },
      { const: false, title: 'Non' },
    ],
  })
})

test('moveEntry places an entry before the index it is dropped at', () => {
  const list = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id).join('')
  assert.equal(ids(moveEntry(list, 'a', 2)), 'bacd')
  assert.equal(ids(moveEntry(list, 'a', 4)), 'bcda')
  assert.equal(ids(moveEntry(list, 'd', 0)), 'dabc')
  assert.equal(ids(moveEntry(list, 'b', 1)), 'abcd')
  // One step up from the top, one step down from the bottom: it stays.
  assert.equal(ids(moveEntry(list, 'a', -1)), 'abcd')
  assert.equal(ids(moveEntry(list, 'd', 5)), 'abcd')
})

test('a server and a browser name the parts of a form alike', () => {
  const ids = () => readForm(schema, uiSchema).items.flatMap((item) => [item.id, ...(item.options ?? []).map((option) => option.id)])
  assert.deepEqual(ids(), ids())
})

test('deleting a part made in code deletes the properties only it shows', () => {
  const coded = {
    type: 'object' as const,
    required: ['address', 'name'],
    properties: {
      name: { type: 'string' as const },
      vat: { type: 'string' as const },
      address: { type: 'object' as const, required: ['city'], properties: { city: { type: 'string' as const } } },
    },
  }
  const group = {
    type: 'Group' as const,
    label: 'Billing',
    elements: [
      { type: 'Control' as const, scope: '#/properties/address/properties/city' },
      { type: 'Control' as const, scope: 'vat' },
    ],
  }
  const elements = [{ type: 'Control' as const, scope: 'name' }, group, { type: 'Control' as const, scope: 'vat' }]
  const form = readForm(coded, { type: 'VerticalLayout', elements })
  const written = writeForm(removeItem(form, form.items[1].id))
  // The VAT number has another place.
  assert.deepEqual(Object.keys(written.schema.properties!).sort(), ['name', 'vat'])
  assert.deepEqual(written.schema.required, ['name'])
})

test('what the settings cannot say about a condition or an option stays', () => {
  const rule = (test: JsonSchema, more = {}) => ({ effect: 'SHOW' as const, condition: { scope: '#/properties/a', schema: test, ...more } })
  const source = {
    type: 'object' as const,
    properties: {
      a: {
        type: 'string' as const,
        title: 'A',
        oneOf: [{ const: 'x', title: 'X', description: 'The first' }, { const: 'y' }],
      },
      b: { type: 'string' as const, title: 'B' },
    },
  }
  for (const condition of [rule({ not: { const: 'x' } }), rule({ const: 'x' }, { failWhenUndefined: true })]) {
    const layout = {
      type: 'VerticalLayout' as const,
      elements: [
        { type: 'Control' as const, scope: '#/properties/a' },
        { type: 'Control' as const, scope: '#/properties/b', rule: condition },
      ],
    }
    assert.deepEqual(writeForm(readForm(source, layout)), { schema: source, uiSchema: layout })
  }
})

test('forms compare by value, whatever the order of their keys', () => {
  assert.ok(equalJson({ a: 1, b: { c: [1, 2], d: undefined } }, { b: { c: [1, 2] }, a: 1 }))
  assert.ok(!equalJson({ a: [1, 2] }, { a: [2, 1] }))
  assert.ok(!equalJson({ a: [] }, { a: {} }))
})

const control = (key: string, more = {}) => ({ type: 'Control' as const, scope: `#/properties/${key}`, ...more })
const page = (...elements: object[]) => ({ type: 'VerticalLayout', elements }) as Parameters<typeof readForm>[1]
const reread = (form: BuilderForm) => {
  const { schema, uiSchema } = JSON.parse(JSON.stringify(writeForm(form)))
  return readForm(schema, uiSchema)
}

test('a new option of a question with numbers stores a number', () => {
  const form = readForm({ type: 'object', properties: { rate: { type: 'integer', enum: [1, 2, 5] } } }, undefined)
  const rate = by(form, 'rate')
  const option = newOption(form, 'Option 4', rate)
  assert.deepEqual([option.label, option.value], ['6', 6])
  const added = { ...rate, options: [...rate.options!, option] }
  // What it stores follows the label while that is a number it may store.
  for (const [label, value] of [
    ['10', 10],
    ['2.5', 6],
    ['Many', 6],
  ] as const)
    assert.equal(renameOption(added, option.id, label).options!.at(-1)!.value, value)
  const twice = updateItem(form, rate.id, { options: [...rate.options!, { ...option, value: 5 }] })
  assert.deepEqual(writeForm(twice).schema.properties!.rate, { type: 'integer', enum: [1, 2, 5, 6] })
})

test('"No" of a box to tick holds while it was never ticked', () => {
  const form = readForm({ type: 'object', properties: { news: { type: 'boolean' }, why: { type: 'string' } } }, undefined)
  const [news, why] = form.items
  const when = (answer: string) => updateItem(form, why.id, { condition: { question: news.id, operator: 'is', answer } })
  const testOf = (value: BuilderForm) => (elementOf(value, 'why').rule!.condition as { schema: JsonSchema }).schema
  assert.deepEqual(testOf(when('false')), { not: { const: true } })
  assert.deepEqual(testOf(when('true')), { const: true })
  for (const answer of ['true', 'false']) assert.equal(by(reread(when(answer)), 'why').condition?.answer, answer)
})

test('deleting a question that a rule made in code waits for marks the rule and leaves it out', () => {
  const rule = {
    effect: 'SHOW' as const,
    condition: { type: 'AND' as const, conditions: ['a', 'b'].map((key) => ({ scope: `#/properties/${key}`, schema: { const: 'x' } })) },
  }
  const text = { type: 'string' as const }
  const form = readForm(
    { type: 'object', properties: { a: text, b: text, c: text, d: text } },
    page(control('a'), control('b'), control('c', { rule }), control('d')),
  )
  assert.deepEqual(elementOf(removeItem(form, by(form, 'd').id), 'c').rule, rule)
  const without = removeItem(form, by(form, 'a').id)
  assert.equal(brokenRule(without, by(without, 'c')), 'question')
  assert.equal(elementOf(without, 'c').rule, undefined)
})

test('deleting the part that shows the other fields deletes those fields', () => {
  const text = { type: 'string' as const }
  const all = { type: 'object' as const, required: ['name', 'email'], properties: { name: text, email: text } }
  const rest = { type: 'Control' as const, scope: '*' }
  const form = readForm(all, page(control('name'), rest))
  const written = writeForm(removeItem(form, form.items[1].id)).schema
  assert.deepEqual([Object.keys(written.properties!), written.required], [['name'], ['name']])
  // A part made in code gives its fields back to the one that shows the others.
  const grouped = readForm(all, page({ type: 'Group', elements: [control('name')] }, rest))
  assert.deepEqual(Object.keys(writeForm(removeItem(grouped, grouped.items[0].id)).schema.properties!), ['name', 'email'])
})

test('no other answer asks for a deleted question', () => {
  const text = { type: 'string' as const }
  const form = readForm(
    {
      type: 'object',
      properties: { going: text, guests: text, diet: text },
      dependentRequired: { going: ['guests', 'diet'], guests: ['diet'] },
      allOf: [{ if: { required: ['going'] }, then: { required: ['guests'] }, else: { required: ['diet'] } }],
    },
    undefined,
  )
  const written = writeForm(removeItem(form, by(form, 'guests').id)).schema
  assert.deepEqual(written.dependentRequired, { going: ['diet'] })
  assert.deepEqual(written.allOf, [{ if: { required: ['going'] }, then: { required: [] }, else: { required: ['diet'] } }])
})

test('an option keeps what it stores once its question is left', () => {
  const form = readForm(schema, uiSchema)
  const attend = by(form, 'attend')
  const written = (label: string) => ({ ...newOption(form, label, attend), generated: false })
  const options = [...attend.options!, written('Online'), written(' '), newOption(form, 'Option 5', attend)]
  const edited = updateItem(form, attend.id, { options })
  assert.equal(settleForm(edited, attend.id), edited)
  const left = settleForm(edited, '')
  const renamed = updateItem(left, attend.id, renameOption(by(left, 'attend'), options[2].id, 'By phone'))
  assert.equal(by(renamed, 'attend').options![2].value, 'Online 2')
  // Nobody wrote the last two yet.
  assert.deepEqual(
    by(left, 'attend').options!.map((option) => option.fixed),
    [true, true, true, false, false],
  )
  assert.equal(renameOption(by(left, 'attend'), options[4].id, 'By post').options![4].value, 'By post')
})

test('a condition on a question that may be null is still a condition after it was stored', () => {
  const form = readForm({ type: 'object', properties: { a: { type: ['string', 'null'], enum: ['x', 'y'] }, b: { type: 'string' } } }, undefined)
  const [a, b] = form.items
  const edited = updateItem(form, b.id, { condition: { question: a.id, operator: 'is-not', answer: a.options![0].id } })
  assert.equal(by(reread(edited), 'b').condition?.operator, 'is-not')
})

test('an option of a field type keeps the code the app gave it', () => {
  const form = readForm(schema, uiSchema)
  const item = createItem(form, 'Country', { type: 'string', oneOf: [{ const: 'US', title: 'United States' }, { const: 'Other' }] }, undefined)
  assert.equal(renameOption(item, item.options![0].id, 'USA').options![0].value, 'US')
  assert.equal(renameOption(item, item.options![1].id, 'Elsewhere').options![1].value, 'Elsewhere')
})

test('a label or a help text that comes from elsewhere is not written until it changes', () => {
  const source = {
    type: 'object' as const,
    $defs: { country: { type: 'string' as const, title: 'Country of residence', description: 'Where you live.' } },
    properties: { country: { $ref: '#/$defs/country' }, firstName: { type: 'string' as const } },
  }
  const form = readForm(source, undefined)
  const [country, first] = form.items
  assert.deepEqual([country.label, country.hint, first.label], ['Country of residence', 'Where you live.', 'First name'])
  assert.deepEqual(writeForm(form).schema.properties, source.properties)
  const edited = writeForm(updateItem(updateItem(form, country.id, { hint: '' }), first.id, { label: 'Given name' })).schema.properties!
  assert.deepEqual(edited.country, { $ref: '#/$defs/country', description: '' })
  assert.equal(edited.firstName.title, 'Given name')
  // A cleared help text stays cleared, after it was stored and on a copy.
  const cleared = reread(updateItem(form, country.id, { hint: '' }))
  assert.equal(writeForm(cleared).schema.properties!.country.description, '')
  const { form: copied, copy } = duplicateItem(form, country.id)!
  assert.equal(writeForm(updateItem(copied, copy.id, { hint: '' })).schema.properties![copy.key].description, '')
})

test('limits that no answer meets are a problem, those of the code included', () => {
  const problem = (limits: JsonSchema) => {
    const form = readForm({ type: 'object', properties: { a: limits } }, undefined)
    return problemsOf(form, form.items[0]).map(({ kind }) => kind)
  }
  assert.deepEqual(problem({ type: 'string', minLength: 10, maxLength: 5 }), ['limits'])
  assert.deepEqual(problem({ type: 'number', exclusiveMinimum: 0, maximum: 0 }), ['limits'])
  assert.deepEqual(problem({ type: 'number', minimum: 3, exclusiveMaximum: 3 }), ['limits'])
  assert.deepEqual(problem({ type: 'number', minimum: 3, maximum: 3 }), [])
  assert.deepEqual(problem({ type: 'string', minLength: 5, maxLength: 5 }), [])
})

test('a reference with a stray % does not stop the builder', () => {
  const form = readForm(
    { type: 'object', $defs: { '50%': { type: 'string', title: 'Half' } }, properties: { a: { $ref: '#/$defs/50%' }, b: { $ref: '#/$defs/none' } } },
    undefined,
  )
  assert.deepEqual(
    form.items.map((item) => item.label),
    ['Half', 'B'],
  )
})
