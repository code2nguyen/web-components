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
