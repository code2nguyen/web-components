import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** What the avatar's buttons act on: `{0}` is the avatar's name. */
  subject: (name: string) => `${name} avatar`,
  /** What the avatar's buttons act on when it has no name. */
  subjectUnnamed: 'avatar',
  /** Accessible names of the edit buttons, `{0}` being the subject above. */
  upload: (subject: string) => `Upload ${subject}`,
  change: (subject: string) => `Change ${subject}`,
  remove: (subject: string) => `Remove ${subject}`,
}

/** The text of the buttons of an editable avatar in English; the rest is in the `avatar` catalog. An app adds its languages with `addTranslations`. */
export const editableAvatarMessages = defineMessages('editable-avatar', en)
