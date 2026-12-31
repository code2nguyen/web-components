import { addTranslations } from '@c2n/core/localize.js'
import { passwordFieldMessages } from '../src/messages.js'
import { newPasswordFieldMessages } from '../src/new-password-messages.js'

// The French an app would add: the library ships its text in English only.
const fr: { [K in keyof typeof passwordFieldMessages.en]: string } = {
  fieldName: 'Mot de passe',
  toggle: 'Afficher le mot de passe',
  capsLock: 'Verr. Maj. est activé',
}

const newPasswordFr: { [K in keyof typeof newPasswordFieldMessages.en]: string } = {
  requirementsUnmet: 'Le mot de passe ne respecte pas toutes les règles.',
  requirements: 'Règles du mot de passe',
  requirementMet: ', respectée',
  requirementNotMet: ', non respectée',
  minLength: 'Au moins {0} caractères',
  lowercaseLetter: 'Une minuscule',
  uppercaseLetter: 'Une majuscule',
  number: 'Un chiffre',
  symbol: 'Un symbole',
  meter: 'Robustesse du mot de passe',
  strength0: 'Trop faible',
  strength1: 'Faible',
  strength2: 'Moyen',
  strength3: 'Bon',
  strength4: 'Robuste',
  generate: 'Générer un mot de passe',
  suggestion: 'Mot de passe suggéré',
  regenerate: 'En générer un autre',
  copy: 'Copier le mot de passe',
  use: 'Utiliser ce mot de passe',
  kind: 'Type de mot de passe',
  password: 'Mot de passe',
  passphrase: 'Phrase de passe',
  length: 'Longueur',
  lowercase: 'Minuscules (a–z)',
  uppercase: 'Majuscules (A–Z)',
  numbers: 'Chiffres (0–9)',
  symbols: 'Symboles (!@#)',
  words: 'Mots',
  separator: 'Séparateur',
  capitalize: 'Majuscule à chaque mot',
  includeNumber: 'Ajouter un chiffre',
  strength: 'Robustesse de la suggestion',
  entropy: 'environ {0} bits',
  noSuggestion: 'Aucune suggestion ne respecte les règles de ce champ.',
}

addTranslations({ fr: { 'password-field': fr, 'new-password-field': newPasswordFr } })

// Lets a test add a language after the field rendered, as an app that lazy-loads its translations does.
;(window as unknown as { addTranslations: typeof addTranslations }).addTranslations = addTranslations
