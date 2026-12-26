import { frameworks, type BlockFile, type Framework } from '../catalog'
import type { Preferences } from './model'

// Only the three boolean defaults are configurable. The draft and simulated errors
// belong to the preview and never enter the source or the agent request.
const literal = /\{ mentions: (?:true|false), replies: (?:true|false), digest: (?:true|false) \}/g

export function customize(files: BlockFile[], initial: Preferences) {
  const defaults = `{ mentions: ${initial.mentions}, replies: ${initial.replies}, digest: ${initial.digest} }`
  let matches = 0
  const result = files.map((file) => {
    const source = file.source.replace(literal, () => {
      matches++
      return defaults
    })
    return { ...file, source }
  })
  if (matches !== 1) throw new Error('Missing or ambiguous starting preferences')
  return result
}

export function integrationRequest(framework: Framework, initial: Preferences, url: string) {
  const state = (enabled: boolean) => (enabled ? 'on' : 'off')
  return `Help me add a notification settings panel to my ${frameworks[framework]} project. Use the c2n-components skill if available.

In your first reply, ask me the following questions together, skipping anything I already answered. Wait for my answers before writing code or changing files.

1. Where should the panel go, and what should it be called?
2. Which settings should it include? Ask for each setting’s name, optional description, and default value.
3. For each setting, should people toggle it on or off (true/false), pick one option (single select), or choose several (multiple select)? For lists, ask for the choices, their stored values, and which are selected by default.
4. Where should preferences load and save? Ask whether to use an existing service or keep changes in memory for now.

Offer these starting examples for me to accept or replace. Mentions (${state(initial.mentions)}), Replies (${state(initial.replies)}) and Weekly digest (${state(initial.digest)}) are switches. Frequency could offer one choice of Instant, Daily or Weekly. Channels could allow any combination of Email, Push and SMS.

After I answer, use this c2n block as a starting point and adapt its controls and data types to my answers.
${url}
Use the matching framework’s state and event bindings, separate styles, and my project’s theme. Save each change at once, keep the choice and offer a retry when a save fails, and test keyboard access and the build. If the reference is unavailable, ask me for the files from Source.`
}
