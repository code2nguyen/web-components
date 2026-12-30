import type { TemplateResult } from 'lit'
import { html as staticHtml, unsafeStatic, type StaticValue } from 'lit/static-html.js'
import { taskIconTag, type TaskIconName } from '@c2n/task-icons/task-icon-names.js'
import type { TodoColor } from './todo-list.js'

// What the list and `c2-custom-todo-list` both draw with, and neither exports.

/** The hand-drawn tick and cross, on a 24x24 canvas. */
export const TICK = 'M4.5 12.6c1.7 1.5 3 3.2 4 5.2 2.8-5.6 6.3-9.7 11.2-13'
export const CROSS = 'M6.5 6.8c3.6 3.2 7.2 7 10.8 10.6M17.2 6.4c-3.9 3.5-7.4 7.4-10.6 11.2'

const iconTags = new Map<TaskIconName, StaticValue>()
export function renderTaskIcon(name: TaskIconName): TemplateResult {
  let tag = iconTags.get(name)
  if (!tag) {
    tag = unsafeStatic(taskIconTag(name))
    iconTags.set(name, tag)
  }
  return staticHtml`<${tag} class="icon"></${tag}>`
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export const isTodoColor = (entry: unknown): entry is TodoColor =>
  (typeof entry === 'string' && entry.trim() !== '') ||
  (typeof entry === 'object' && entry !== null && typeof (entry as { value?: unknown }).value === 'string')
