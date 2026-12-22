import { frameworks, type BlockFile, type Framework } from '../catalog'
import type { WalkthroughDisplay } from './model'

const literal = /\{ lineNumbers: (?:true|false), wrap: (?:true|false) \}/g

export function customize(files: BlockFile[], { lineNumbers, wrap }: WalkthroughDisplay) {
  let matches = 0
  const result = files.map((file) => ({
    ...file,
    source: file.source.replace(literal, () => {
      matches++
      return `{ lineNumbers: ${lineNumbers}, wrap: ${wrap} }`
    }),
  }))
  if (matches !== 1) throw new Error('Missing or ambiguous display settings')
  return result
}

export function integrationRequest(framework: Framework, { lineNumbers, wrap }: WalkthroughDisplay, url: string) {
  return `Help me add a code walkthrough to my ${frameworks[framework]} project. Use the c2n-components skill if available.

In your first reply, ask me the following questions together, skipping anything I already answered. Wait for my answers before writing code or changing files.

1. Where should the walkthrough go, and what change or feature does it explain?
2. Which files should it show, and in what language? The code panel scrolls to the lines of the current step.
3. What are the steps? Ask for a title, a short explanation, the file and the lines to highlight for each one. Offer to draft them from a commit or pull request.
4. Does the page have a sticky header? If so, ask for its height so the pinned code stays below it.
5. Should line numbers be shown (currently ${lineNumbers ? 'on' : 'off'}) and should long lines wrap (currently ${wrap ? 'on' : 'off'})?

After I answer, use this c2n block as a starting point and replace its sample files and steps with mine.
${url}
Keep the step data separate from the view and use my project's theme. Check that every highlighted line exists. Verify that scrolling and the step links both update the code, that the links work from the keyboard, and that each explanation is followed by its own lines on a phone. If the reference is unavailable, ask me for the files from Source.`
}
