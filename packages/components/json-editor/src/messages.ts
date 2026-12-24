import { defineMessages } from '@c2n/core/localize.js'

export const jsonEditorMessages = defineMessages('json-editor', {
  label: 'JSON editor',
  form: 'Form',
  code: 'Code',
  format: 'Format',
  source: 'JSON source',
  syntax: 'Fix the JSON syntax to continue.',
  syntaxAt: (line: number, column: number) => `Invalid JSON at line ${line}, column ${column}.`,
  invalid: (path: string, rule: string) => `Check ${path} (${rule}).`,
  precision: 'Some numbers here are too precise for Form mode. Edit them in Code.',
  object: 'Enter a JSON object to use Form mode.',
})
