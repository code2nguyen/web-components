import assert from 'node:assert/strict'
import test from 'node:test'
import { customLitCemPlugin } from './cem-plugin-customize/index.js'

test('Oxfmt multiline literal unions keep the published member and attribute types compact', () => {
  const type = "| 'top'\n  | 'bottom'\n  | 'a   |   b'"
  const member = { name: 'placement', type: { text: type } }
  const attribute = { name: 'placement', fieldName: 'placement', type: { text: type } }
  const mixed = { name: 'value', type: { text: "| 'top'\n  | string" } }
  customLitCemPlugin().moduleLinkPhase({ moduleDoc: { declarations: [{ members: [member, mixed], attributes: [attribute] }] } })
  assert.equal(member.type.text, "'top' | 'bottom' | 'a   |   b'")
  assert.equal(attribute.type.text, member.type.text)
  assert.equal(mixed.type.text, "| 'top'\n  | string")
})

test('forwarded events keep documented names and omit unresolved dispatch expressions', () => {
  const declaration = { events: [{ type: { text: 'Event' } }, { name: 'COLUMN_CHANGE_EVENT' }, { name: 'close' }] }
  customLitCemPlugin().moduleLinkPhase({ moduleDoc: { declarations: [declaration] } })
  assert.deepEqual(declaration.events, [{ name: 'close' }])
})

test('subclass payloads survive inheritance and unnamed overrides keep the documented parent type', () => {
  const plugin = customLitCemPlugin()
  const declaration = {
    tagName: 'c2-test',
    superclass: { name: 'Base' },
    events: [
      { name: 'selection-change', description: 'Picked a row.', type: { text: 'CustomEvent<Row>' } },
      { name: 'range-change', type: { text: 'CustomEvent' } },
    ],
  }
  const moduleDoc = { declarations: [declaration] }
  plugin.moduleLinkPhase({ moduleDoc })
  declaration.events = ['selection-change', 'range-change'].map((name) => ({ name, type: { text: 'CustomEvent<Base>' } }))
  plugin.packageLinkPhase({ customElementsManifest: { modules: [moduleDoc] } })
  assert.deepEqual(
    declaration.events.map((event) => event.type.text),
    ['CustomEvent<Row>', 'CustomEvent<Base>'],
  )
  assert.equal(declaration.events[0].behavior.readFrom, 'detail')
})
