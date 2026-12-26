import { frameworks, type BlockFile, type Framework } from '../catalog'
import type { defaults } from './model'

export function customize(files: BlockFile[], options: typeof defaults) {
  let matches = 0
  const result = files.map((file) => ({
    ...file,
    source: file.source.replace(/\{ history: true, timestamps: true, leftOnly: false \}/g, () => {
      matches++
      return `{ history: ${options.history}, timestamps: ${options.timestamps}, leftOnly: ${options.leftOnly} }`
    }),
  }))
  if (matches !== 1) throw new Error('Missing or ambiguous chat defaults')
  return result
}

export function integrationRequest(framework: Framework, options: typeof defaults, url: string) {
  return `Help me add the Broker Chatroom block to my ${frameworks[framework]} project. Use the c2n-components skill if available.

In your first reply, ask the following questions together, skipping anything I already answered. Wait for my answers before writing code or changing files.

1. Where should the chat go, what is its title, and who is talking? For example, two people, a group or an assistant.
2. What should each message contain? Ask about sender names, avatars, timestamps, Markdown and JSON messages. Which columns and values should tables show? What do cell colors mean? Which numeric series should we chart? Ask about record links, who may edit text, and what copying a message should include.
3. How should we load history and send messages? Ask about an existing service or a local demo, when to show sent messages, and how to handle failures and retries.
4. Do replies arrive as complete messages or a stream? Should Enter send or insert a new line?

Offer these editable defaults: a one-to-one Markdown chat with shareable line charts and tables, ${options.history ? 'with sample history' : 'starting empty'}, ${options.timestamps ? 'with' : 'without'} timestamps. Each message is either text or JSON, never both. Show a sender’s name only in a group or when all messages are on the left. ${options.leftOnly ? 'Align all messages left.' : 'Allow left and right alignment per message.'} Let people switch between Text and JSON and keep separate drafts. Put the time under each message, with small Copy and Edit icons beside it on hover or focus, always shown on touch. Enter saves an edited message. Copy JSON as data, and let the author edit it in the JSON editor, except a trade that is booked (In OMS or Settled). Show a valid message immediately, clear only its input and put “Sending…” beneath it until delivery. If it fails, say “Not sent” there with small Try again and Discard buttons. Try again keeps the original ID and content. Use type and title for data. Ask about LF (looking forward) requests and trade confirmations, their fields and status labels. A single value takes a number or string. Tables and charts also need columns and an array of rows. Plot each numeric row as a separate line and label the lines with the series array. Ask which reference lines, shaded ranges or changed points to show. Use only ranges supplied by the user. In Text mode Enter sends and Shift+Enter adds a line. Use c2-json-editor with compact forms for Trade and LF and editable matrices for Table and Chart. Preserve annotations and series. Offer Code with Format for all JSON and use the same Send icon as in Text mode. Give it the same border as the Text input. Enter adds a line. Render exactly the requested type without a view switch.

After I answer, adapt this c2n block to my project.
${url}
Use my framework’s state and event bindings, separate styles and the existing theme. Preserve drafts on errors, avoid duplicate sends and test keyboard access and the build. If the reference is unavailable, ask me for the files from Source.`
}
