<script setup lang="ts">
// The Notification settings block (https://code2nguyen.github.io/web-components/blocks/notification-settings/), copied
// and changed for the inbox: its own three emails, its own storage, and no card, as the sheet around it is one. The
// original is in `.c2n/blocks/`, which tells these edits from the block's own when a newer version is merged in.
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { DEFAULT_PREFERENCES as defaults, type Preferences } from '../data/preferences'

type SettingsOptions = {
  initial?: Preferences
  onSave?: (values: Preferences, signal: AbortSignal) => Promise<void>
}

const fields = [
  { key: 'conversations', label: 'New conversations', description: 'When a customer writes to the inbox for the first time' },
  { key: 'replies', label: 'Customer replies', description: 'When a customer answers a conversation you replied to' },
  { key: 'digest', label: 'Daily summary', description: 'What is still open, every morning at 8:00' },
] as const

const saveError = 'Could not save. Try again.'

function changed(draft: Preferences, saved: Preferences) {
  return fields.some(({ key }) => draft[key] !== saved[key])
}

function restoreSwitchFocus(control?: HTMLElement | null) {
  if (!control?.isConnected) return
  // Closing the bar can drop focus to the document. Respect a user who has moved elsewhere.
  const doc = control.ownerDocument
  if (doc.activeElement === doc.body || control.closest('.notification-settings')?.matches(':focus-within')) control.focus()
}

const props = defineProps<SettingsOptions>()
const saved = ref({ ...(props.initial ?? defaults) })
const draft = ref(saved.value)
const saving = ref(false)
const message = ref('')
const dirty = computed(() => changed(draft.value, saved.value))
let lastEdited: HTMLElement | undefined
let pending: AbortController | undefined
onBeforeUnmount(() => pending?.abort())

function edit(key: keyof Preferences, event: Event) {
  const control = event.currentTarget as HTMLElementTagNameMap['c2-switch']
  lastEdited = control
  draft.value = { ...draft.value, [key]: control.checked }
  if (message.value !== saveError || !dirty.value) message.value = ''
}

async function discard() {
  draft.value = saved.value
  message.value = 'Changes discarded.'
  await nextTick()
  restoreSwitchFocus(lastEdited)
}

async function save() {
  if (saving.value || !dirty.value) return
  const request = new AbortController()
  pending = request
  saving.value = true
  const { onSave } = props
  try {
    await onSave?.({ ...draft.value }, request.signal)
    if (request.signal.aborted) return
    saved.value = draft.value
    message.value = onSave ? 'Preferences saved.' : 'Saved until you leave.'
  } catch {
    if (!request.signal.aborted) message.value = saveError
  } finally {
    pending = undefined
    saving.value = false
  }
  await nextTick()
  if (!dirty.value && !request.signal.aborted) restoreSwitchFocus(lastEdited)
}
</script>

<template>
  <section class="notification-settings">
    <p>Choose the emails you get.</p>
    <c2-switch
      v-for="{ key, label, description } in fields"
      :key="key"
      :name="key"
      :checked.prop="draft[key]"
      :disabled.prop="saving"
      @change="edit(key, $event)"
    >
      {{ label }}
      <span slot="description">{{ description }}</span>
    </c2-switch>
    <div data-notification-message>
      <div role="status" :class="{ confirmation: message && message !== saveError }" @animationend="message = ''">{{ message }}</div>
    </div>
    <div data-notification-actions>
      <c2-save-bar :open.prop="dirty" :saving.prop="saving" @save="save" @discard="discard" />
    </div>
  </section>
</template>

<style scoped src="./notification-settings.css"></style>
