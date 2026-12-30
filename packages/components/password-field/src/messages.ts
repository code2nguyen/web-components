import { defineMessages } from '@c2n/core/localize.js'

const en = {
  // Each text property (`toggle-label`, `caps-lock-text`) still overrides its message on one field.
  // The field's own name when nothing else names it.
  fieldName: 'Password',
  toggle: 'Show password',
  capsLock: 'Caps Lock is on',
}

// The password field's interface text in English. An app adds its languages with `addTranslations`.
export const passwordFieldMessages = defineMessages('password-field', en)
