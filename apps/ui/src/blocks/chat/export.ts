import { frameworks, type BlockFile, type Framework } from '../catalog'
import type { defaults } from './model'

export function customize(files: BlockFile[], options: typeof defaults) {
  let matches = 0
  const result = files.map((file) => ({
    ...file,
    source: file.source.replace(/\{ history: true, timestamps: true \}/g, () => {
      matches++
      return `{ history: ${options.history}, timestamps: ${options.timestamps} }`
    }),
  }))
  if (matches !== 1) throw new Error('Missing or ambiguous chat defaults')
  return result
}

export function integrationRequest(framework: Framework, options: typeof defaults, url: string) {
  return `Help me add a chat to my ${frameworks[framework]} project. Use the c2n-components skill if available.

In your first reply, ask the following questions together, skipping anything I already answered. Wait for my answers before writing code or changing files.

1. Where should the chat go, what is its title, and who is talking? For example, two people, a group or an assistant.
2. What should each message contain? Ask about sender names, avatars, timestamps, text, attachments and other message types.
3. How should we load history and send messages? Ask about an existing service or a local demo, when to show sent messages, and how to handle failures and retries.
4. Do replies arrive as complete messages or a stream? Should Enter send or insert a new line?

Offer these editable defaults: a one-to-one text chat ${options.history ? 'with sample history' : 'starting empty'}, ${options.timestamps ? 'with' : 'without'} timestamps. Enter sends and Shift+Enter adds a line.

After I answer, adapt this c2n block to my project.
${url}
Use my framework’s state and event bindings, separate styles and the existing theme. Show each message at once with its delivery state under it, keep one that was not sent in place to try again or discard, avoid duplicate sends and test keyboard access and the build. If the reference is unavailable, ask me for the files from Source.`
}
