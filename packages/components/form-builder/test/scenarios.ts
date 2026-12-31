import '../src/form-builder'
import '@c2n/button'
import type { JsonSchema, UiElement } from '@c2n/json-form'
import { formBuilderFieldTypes, type FormBuilder, type FormBuilderChangeEventDetail } from '../src/form-builder'
import './translations'

const schema: JsonSchema = {
  type: 'object',
  required: ['name', 'email', 'attend'],
  properties: {
    name: { type: 'string', title: 'Full name' },
    email: { type: 'string', format: 'email', title: 'Work email', description: 'We send the ticket to this address.' },
    attend: { type: 'string', title: 'How will you attend?', enum: ['In person', 'Online'] },
    diet: { type: 'array', title: 'Dietary needs', uniqueItems: true, items: { type: 'string', enum: ['Vegetarian', 'Vegan', 'Gluten free'] } },
    notes: { type: 'string', title: 'Anything we should know?', maxLength: 500 },
  },
}
const uiSchema: UiElement = {
  type: 'VerticalLayout',
  elements: [
    { type: 'Control', scope: '#/properties/name' },
    { type: 'Control', scope: '#/properties/email' },
    { type: 'Control', scope: '#/properties/attend' },
    {
      type: 'Control',
      scope: '#/properties/diet',
      rule: { effect: 'SHOW', condition: { scope: '#/properties/attend', schema: { const: 'In person' } } },
    },
    { type: 'Control', scope: '#/properties/notes', options: { widget: 'textarea' } },
  ],
}

const params = new URLSearchParams(location.search)
const scenario = params.get('scenario') ?? 'default'
const main = document.querySelector('main')!
if (params.has('theme')) {
  await import('../../../tools/theme/dist/theme.css')
  document.documentElement.dataset.theme = params.get('theme')!
}

const builder = document.createElement('c2-form-builder') as FormBuilder
builder.id = 'subject'
const events: FormBuilderChangeEventDetail[] = []
const modes: string[] = []
builder.addEventListener('change', (event) => events.push(event.detail))
builder.addEventListener('mode-change', (event) => modes.push(event.detail.mode))
Object.assign(window, { events, modes })

if (scenario !== 'empty') Object.assign(builder, { schema, uiSchema })
if (scenario === 'actions') {
  builder.innerHTML = `<h2 slot="header" style="margin:0;font-size:20px">Spring conference</h2>
    <c2-button slot="actions" class="quiet">Discard</c2-button><c2-button slot="actions">Publish</c2-button>`
}
if (scenario.startsWith('phone')) main.style.width = '360px'
if (scenario === 'phone-actions') {
  builder.innerHTML = `<c2-menu slot="actions" placement="bottom-end" aria-label="More"><c2-icon-button slot="trigger" aria-label="More" style="--c2-icon-button__state-layer--size:36px">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>
    </c2-icon-button><c2-menu-item>Discard</c2-menu-item></c2-menu><c2-button slot="actions">Publish</c2-button>`
}
if (scenario === 'french') main.lang = 'fr'
if (scenario === 'code') {
  builder.uiSchema = {
    type: 'VerticalLayout',
    elements: [
      { type: 'Group', label: 'Address', elements: [{ type: 'Control', scope: 'address.city' }] },
      { type: 'Control', scope: 'attend' },
      { type: 'Control', scope: 'name', rule: { effect: 'HIDE', condition: { scope: 'attend', schema: { const: 'Online' } } } },
    ],
  }
}
if (scenario === 'broken-code') {
  builder.uiSchema = {
    type: 'VerticalLayout',
    elements: [
      { type: 'Control', scope: 'attend' },
      {
        type: 'Group',
        label: 'Address',
        elements: [{ type: 'Control', scope: 'address.city' }],
        rule: { effect: 'SHOW', condition: { scope: 'attend', schema: { const: 'Online' } } },
      },
    ],
  }
}
if (scenario === 'centred') main.style.cssText = 'display:flex;justify-content:center;width:auto'
if (scenario === 'custom') {
  builder.fieldTypes = [
    ...formBuilderFieldTypes,
    { type: 'slider', label: 'Score', schema: { type: 'integer', minimum: 0, maximum: 10 }, uiSchema: { options: { widget: 'slider' } } },
  ]
  builder.renderFieldControl = ({ type }) => {
    if (type !== 'slider') return undefined
    const input = document.createElement('input')
    input.type = 'range'
    return input
  }
  builder.renderFieldSettings = ({ type, uiSchema, update }) => {
    if (type !== 'slider') return undefined
    const button = document.createElement('button')
    button.textContent = uiSchema.options?.compact ? 'Make large' : 'Make compact'
    button.onclick = () => update({ options: { compact: uiSchema.options?.compact ? undefined : true } })
    return button
  }
}
main.append(builder)

await builder.updateComplete
main.dataset.ready = 'true'
