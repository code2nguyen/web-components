<script lang="ts">
// The Notification settings block (https://code2nguyen.github.io/web-components/blocks/notification-settings/), copied
// and changed for the inbox: its own three emails, its own storage, and no card, as the sheet around it is one. The
// original is in `.c2n/blocks/`, which tells these edits from the block's own when a newer version is merged in.
import { DEFAULT_PREFERENCES as defaults, type Preferences } from '../data/preferences'

type SettingsOptions = {
  initial?: Preferences
  /**
   * Gets only what the person changed. Reject when it could not be saved. After 20 seconds without an answer, the signal
   * aborts and the change counts as not saved.
   */
  onSave?: (changes: Partial<Preferences>, signal: AbortSignal) => Promise<void>
}
type Key = keyof Preferences
type Note = 'saving' | 'saved' | 'failed'
/** `message` is for screen readers. The page shows the notes, on the rows they are about. */
type SettingsState = { values: Preferences; notes: Partial<Record<Key, Note>>; message: string }

const fields = [
  { key: 'conversations', label: 'New conversations', description: 'A customer writes for the first time' },
  { key: 'replies', label: 'Customer replies', description: 'An answer in your conversations' },
  { key: 'digest', label: 'Daily summary', description: 'What is still open, at 8:00' },
] as const

const startSettings = (initial?: Preferences): SettingsState => ({ values: { ...defaults, ...initial }, notes: {}, message: '' })

// What a block that was here before this one still sends goes first.
let queue = Promise.resolve()
const limit = 20_000

/**
 * Saves each change at once. One request runs at a time, so that the last choice is the one that stays: changes made
 * meanwhile go together in the next one. It goes on when the block leaves the page: the choice was made.
 */
function createSaver(initial: Preferences | undefined, update: (state: SettingsState) => void) {
  let { values, notes } = startSettings(initial)
  let loaded = initial && values
  const chosen = new Set<Key>()
  let message = ''
  let waiting: SettingsOptions['onSave']
  const changed = new Set<Key>()
  let running = false
  let fade: ReturnType<typeof setTimeout> | undefined

  function show(keys: Key[], note?: Note, say = message) {
    message = say
    const rest = Object.entries(notes).filter(([key]) => !keys.includes(key as Key))
    notes = Object.fromEntries([...rest, ...(note ? keys.map((key) => [key, note]) : [])])
    update({ values, notes, message })
  }

  async function run() {
    // What the service surely has.
    const stored: Partial<Preferences> = {}
    while (waiting) {
      const onSave = waiting
      waiting = undefined
      const changes: Partial<Preferences> = {}
      for (const key of changed) if (stored[key] !== values[key]) changes[key] = values[key]
      changed.clear()
      if (!Object.keys(changes).length) continue
      // An answer that comes at once would take the place of "Saving…" unseen, and a screen reader would not say it again.
      const drawn = new Promise((resolve) => setTimeout(resolve, 100))
      const life = new AbortController()
      const request = (async () => onSave({ ...changes }, life.signal))()
      let timer: ReturnType<typeof setTimeout> | undefined
      const tooLate = new Promise((_, reject) => {
        timer = setTimeout(() => {
          life.abort()
          reject()
        }, limit)
      })
      try {
        await Promise.race([request, tooLate])
        Object.assign(stored, changes)
      } catch {
        // It may have arrived all the same, so what the service has is not sure.
        for (const { key } of fields) if (key in changes) delete stored[key]
      }
      clearTimeout(timer)
      await drawn
    }
    running = false
    const sent = fields.filter(({ key }) => notes[key] === 'saving')
    const saved = sent.filter(({ key }) => stored[key] === values[key])
    const failed = sent.filter((field) => !saved.includes(field))
    const say = (rows: typeof sent, end: string) => (rows.length ? `${rows.map(({ label }) => label).join(', ')}: ${end}.` : '')
    show(
      saved.map(({ key }) => key),
      'saved',
    )
    show(
      failed.map(({ key }) => key),
      'failed',
      [say(failed, 'not saved'), say(saved, 'saved')].filter(Boolean).join(' '),
    )
    clearTimeout(fade)
    fade = setTimeout(() => show(fields.map(({ key }) => key).filter((key) => notes[key] === 'saved')), 2000)
  }

  function save(key: Key, onSave: SettingsOptions['onSave']) {
    // Without a service there is nothing to wait for, and nothing to promise.
    if (!onSave) return show([])
    chosen.add(key)
    // Only this one: what failed waits for its own Try again, or a change that the service refuses would take the others
    // with it.
    changed.add(key)
    clearTimeout(fade)
    show([key], 'saving', '')
    waiting = onSave
    if (running) return
    running = true
    queue = queue.then(run)
  }

  return {
    change(key: Key, value: boolean, onSave: SettingsOptions['onSave']) {
      values = { ...values, [key]: value }
      save(key, onSave)
    },
    /** Preferences that arrive later take the place of these, except for a choice made before they came or not saved yet. */
    load(initial?: Preferences) {
      if (!initial) return
      const next = startSettings(initial).values
      // The same ones again, as when the application draws itself anew, undo nothing.
      if (loaded && fields.every(({ key }) => next[key] === loaded?.[key])) return
      for (const { key } of fields) if (notes[key] === 'saving' || notes[key] === 'failed' || (!loaded && chosen.has(key))) next[key] = values[key]
      const { values: given } = startSettings(initial)
      loaded = given
      values = next
      // A request without an answer may have arrived all the same.
      show(fields.map(({ key }) => key).filter((key) => notes[key] === 'failed' && given[key] === values[key]))
    },
    /** Call it from the click of its button, which goes away: the focus moves to the switch of the row. */
    retry(key: Key, event: Pick<Event, 'currentTarget'>, onSave: SettingsOptions['onSave']) {
      const row = (event.currentTarget as HTMLElement).closest('.setting')
      ;(row?.firstElementChild as HTMLElement | null)?.focus()
      // The second click of a double click would land on the row and turn the switch back.
      row?.toggleAttribute('data-retried', true)
      setTimeout(() => row?.removeAttribute('data-retried'), 500)
      save(key, onSave)
    },
  }
}
</script>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<SettingsOptions>()
const state = ref(startSettings(props.initial))
const saver = createSaver(props.initial, (next) => (state.value = next))
watch(
  () => props.initial,
  (next) => saver.load(next),
  { deep: true },
)

function change(key: keyof Preferences, event: Event) {
  saver.change(key, (event.currentTarget as HTMLElementTagNameMap['c2-switch']).checked, props.onSave)
}
</script>

<template>
  <section class="notification-settings">
    <p>Choose the emails you get.</p>
    <div v-for="{ key, label, description } in fields" :key="key" class="setting">
      <c2-switch :name="key" :checked.prop="state.values[key]" @change="change(key, $event)">
        {{ label }}
        <span slot="description">{{ description }}</span>
      </c2-switch>
      <span v-if="state.notes[key] === 'failed'" class="problem">
        Not saved
        <c2-link-button :aria-label="`Try again: ${label}`" @click="saver.retry(key, $event, onSave)">Try again</c2-link-button>
      </span>
      <span v-else-if="state.notes[key]" class="note" :data-note="state.notes[key]">
        {{ state.notes[key] === 'saved' ? 'Saved' : 'Saving…' }}
      </span>
    </div>
    <div role="status">{{ state.message }}</div>
  </section>
</template>

<style scoped src="./notification-settings.css"></style>
