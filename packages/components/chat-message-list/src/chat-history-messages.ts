import { defineMessages } from '@c2n/core/localize.js'

/** What `c2-chat-history` says while it loads its pages. The rest of its text is `chatMessageListMessages`. */
export const chatHistoryMessages = defineMessages('chat-history', {
  /** Shown while a page of messages is requested (the `loading` slot's default). */
  fetching: 'Loading messages…',
  /** Shown when a page of messages could not be loaded (the `error` slot's default). */
  error: 'Could not load messages.',
})
