import { frameworks, type BlockFile, type Framework } from '../catalog'
import type { Timing } from './model'

export const timings = { submit: 'On submit', blur: 'After leaving the field', input: 'While typing' }

export function customize(files: BlockFile[], timing: Timing) {
  let matches = 0
  const result = files.map((file) => {
    const source = file.source.replace(/(const defaultTiming(?:: Timing)? = )'submit'/g, (_, prefix) => {
      matches++
      return prefix + "'" + timing + "'"
    })
    return { ...file, source }
  })
  if (matches !== 1) throw new Error('Missing or ambiguous validation timing')
  return result
}

export function integrationRequest(framework: Framework, timing: Timing, url: string) {
  return `Help me add a validated signup form to my ${frameworks[framework]} project. Use the c2n-components skill if available.

In your first reply, ask the missing questions together, skipping anything I already answered. Offer these examples for me to accept or edit. Wait for my answers before writing code or changing files.

1. Where should the form go, and which logo and brand copy should replace the Wayline example?
2. Which fields and rules should it use? Start with full name, company, work email and a password of at least 12 characters. Show errors ${timings[timing].toLowerCase()}.
3. Which signup service should it call, and how should field errors be displayed? For example, show an unavailable email beside its field.
4. Where should the Log in link go? Start with /login on the signup form and its welcome screen.

After I answer, adapt the files at this link to my project’s conventions, theme and signup service.
${url}
Never ask for real passwords. Prevent duplicate requests, preserve entries on failure, and verify keyboard access, retry, confirmation and the build. If the reference is unavailable, ask me for the files from Source.`
}
