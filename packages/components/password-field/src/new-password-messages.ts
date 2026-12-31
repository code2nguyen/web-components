import { defineMessages } from '@c2n/core/localize.js'

const en = {
  // Each text property (`requirements-message`, `strength-labels`) still overrides its message on one field.
  requirementsUnmet: 'The password does not meet every requirement.',
  requirements: 'Password requirements',
  // Appended to a requirement's label for screen readers, with its separator: "One number, met".
  requirementMet: ', met',
  requirementNotMet: ', not met',
  minLength: (min: number) => `At least ${min} characters`,
  lowercaseLetter: 'One lowercase letter',
  uppercaseLetter: 'One uppercase letter',
  number: 'One number',
  symbol: 'One symbol',
  meter: 'Password strength',
  strength0: 'Too weak',
  strength1: 'Weak',
  strength2: 'Fair',
  strength3: 'Good',
  strength4: 'Strong',
  // The generator's text (`generator`): the generate button, then its popover, which loads on first use.
  generate: 'Generate password',
  suggestion: 'Suggested password',
  regenerate: 'Generate another',
  copy: 'Copy password',
  use: 'Use password',
  kind: 'Kind of password',
  password: 'Password',
  passphrase: 'Passphrase',
  length: 'Length',
  lowercase: 'Lowercase (a–z)',
  uppercase: 'Uppercase (A–Z)',
  numbers: 'Numbers (0–9)',
  symbols: 'Symbols (!@#)',
  words: 'Words',
  separator: 'Separator',
  capitalize: 'Capitalize words',
  includeNumber: 'Include a number',
  noSuggestion: 'No suggestion fits the rules of this field.',
  strength: 'Strength of the suggestion',
  entropy: (bits: number) => `about ${bits} bits`,
}

// The text c2-new-password-field adds to the password field's, in English. An app adds its languages with `addTranslations`.
export const newPasswordFieldMessages = defineMessages('new-password-field', en)
