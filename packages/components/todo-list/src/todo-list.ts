import { LitElement, html, nothing, unsafeCSS, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit'
import { state } from 'lit/decorators.js'
import { classMap } from 'lit/directives/class-map.js'
import { repeat } from 'lit/directives/repeat.js'
import { styleMap } from 'lit/directives/style-map.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { isComposingKey, SlotPresenceController } from '@c2n/core/dom-helper.js'
import '@c2n/reorder-list'
import '@c2n/tabs'
import '@c2n/progress'
import '@c2n/inline-edit'
import type { InlineEdit } from '@c2n/inline-edit'
import type { ReorderEventDetail, ReorderSwipeAction, ReorderSwipeActionEventDetail } from '@c2n/reorder-list'
import '@c2n/task-icons'
import { isTaskIconName, taskIconCatalog, taskIconCategories, type TaskIconName } from '@c2n/task-icons/task-icon-names.js'
import { suggestTaskIcon } from '@c2n/task-icons/suggest-task-icon.js'
import styles from './todo-list.scss?inline'
import { todoListMessages } from './messages.js'
import { CROSS, TICK, isRecord, isTodoColor, renderTaskIcon } from './shared.js'

/**
 * The default pens, in order: pen `1` is blue, `2` red and so on. A task stores its pen by position (`ink: 2`); these
 * names are only read from older data (`ink: 'red'`) and mapped to their position. Each background maps them to
 * readable inks.
 */
export const todoPens = ['blue', 'red', 'green', 'violet', 'graphite'] as const
export type TodoPen = (typeof todoPens)[number]

/** The default highlighters, in order, mixed into the list's own background so they suit every theme. Stored by position like the pens. */
export const todoHighlights = ['yellow', 'green', 'blue', 'pink', 'orange', 'violet'] as const
export type TodoHighlight = (typeof todoHighlights)[number]

/**
 * One colour of the `pens` or `highlights` list: its value, or the value with a name. A bare string is a value with no
 * name.
 */
export type TodoColor = string | { value: string; name?: string }

/**
 * The 1-based position of a colour from what a task holds: a number, or a default colour's name (`red` → 2), which is
 * how tasks saved before positions were stored keep their colour.
 */
export function todoColorIndex(value: unknown, names: readonly string[]): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 1 ? value : undefined
  if (typeof value !== 'string') return undefined
  if (/^[1-9]\d*$/.test(value)) return Number(value)
  const named = names.indexOf(value)
  return named >= 0 ? named + 1 : undefined
}

export type TodoProgress = 'ring' | 'bar' | 'hero' | 'none'
export type TodoFilter = 'all' | 'active' | 'done'

export interface TodoTask {
  /** Stable identity. Generated when missing: give your own to save the tasks. */
  id?: string
  /** The task, as plain text. */
  label: string
  /** More information: a quantity, an address, a link. Shown as a second line and edited by clicking the task. */
  note?: string
  done?: boolean
  /** Crossed off without being done ("won't do"). Counts as closed in the progress. */
  dropped?: boolean
  /** Moved to the archive section: out of the list and the progress, restorable. */
  archived?: boolean
  /** An optional `@c2n/task-icons` name (`mail`, `milk`, `run`…). */
  icon?: string
  /** Highlighter background, e.g. for an important task: the 1-based position in `highlights`. A default highlighter's name is read as its position. */
  highlight?: number | TodoHighlight
  /** Pen colour of the task's text: the 1-based position in `pens`. A default pen's name is read as its position. */
  ink?: number | TodoPen
  /** Short due text shown after the task: `Today`, `Fri`, `9:30`. */
  due?: string
  /** Draws the due text in the red pen and counts the task in the summary. */
  urgent?: boolean
}

/** The list icons, named for what a list is for (`icon="groceries"`); each is drawn by a `@c2n/task-icons` icon. */
export const todoListIcons = [
  { name: 'work', label: 'Work', icon: 'briefcase' },
  { name: 'personal', label: 'Personal', icon: 'person' },
  { name: 'groceries', label: 'Groceries', icon: 'cart' },
  { name: 'shopping', label: 'Shopping', icon: 'bag' },
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'chores', label: 'Chores', icon: 'clean' },
  { name: 'health', label: 'Health', icon: 'health' },
  { name: 'fitness', label: 'Fitness', icon: 'gym' },
  { name: 'travel', label: 'Travel', icon: 'flight' },
  { name: 'study', label: 'Study', icon: 'graduation' },
  { name: 'reading', label: 'Reading', icon: 'books' },
  { name: 'ideas', label: 'Ideas', icon: 'idea' },
  { name: 'projects', label: 'Projects', icon: 'rocket' },
  { name: 'finance', label: 'Finance', icon: 'wallet' },
  { name: 'family', label: 'Family', icon: 'family' },
  { name: 'events', label: 'Events', icon: 'birthday' },
  { name: 'meals', label: 'Meals', icon: 'cook' },
  { name: 'errands', label: 'Errands', icon: 'car' },
  { name: 'schedule', label: 'Schedule', icon: 'calendar' },
  { name: 'goals', label: 'Goals', icon: 'target' },
] as const satisfies readonly { name: string; label: string; icon: TaskIconName }[]
export type TodoListIcon = (typeof todoListIcons)[number]['name']

/**
 * The menu, icon picker and editor are drawn inside a task's row, which `c2-reorder-list` drags and swipes from any
 * spot that is not a control: a press on their padding stops here, so it never picks the row up.
 */
const keepFromRow = (event: PointerEvent) => event.stopPropagation()

const listIconOf = (name: unknown) => todoListIcons.find((entry) => entry.name === name)

export interface TodoTaskEventDetail {
  task: TodoTask
  tasks: TodoTask[]
}

export interface TodoTaskReorderEventDetail extends TodoTaskEventDetail {
  /** The task's index among the unarchived tasks before the move. */
  fromIndex: number
  /** Its index among them after the move; the archived tasks follow them in `tasks`. */
  toIndex: number
}

export interface TodoTasksChangeEventDetail {
  tasks: TodoTask[]
}

export interface TodoHeadingChangeEventDetail {
  /** The new heading, trimmed. */
  heading: string
}

/** Events fired by {@link TodoList}, keyed for `addEventListener`. */
export interface TodoListEventMap {
  'task-toggle': CustomEvent<TodoTaskEventDetail>
  'task-add': CustomEvent<TodoTaskEventDetail>
  'task-remove': CustomEvent<TodoTaskEventDetail>
  'task-archive': CustomEvent<TodoTaskEventDetail>
  'task-restore': CustomEvent<TodoTaskEventDetail>
  'task-change': CustomEvent<TodoTaskEventDetail>
  'task-reorder': CustomEvent<TodoTaskReorderEventDetail>
  'tasks-change': CustomEvent<TodoTasksChangeEventDetail>
  'heading-change': CustomEvent<TodoHeadingChangeEventDetail>
}

export interface TodoList {
  addEventListener: TypedAddEventListener<TodoList, TodoListEventMap>
  removeEventListener: TypedRemoveEventListener<TodoList, TodoListEventMap>
}

/** The inline edit's own events are composed: they stay inside the list, which reports `heading-change`. */
const stopEvent = (event: Event) => event.stopPropagation()

type TaskEventFactory = (detail: TodoTaskEventDetail) => CustomEvent<TodoTaskEventDetail>
type MenuAction = 'edit' | 'icon' | 'drop' | 'archive' | 'delete'
type Submenu = 'highlight' | 'ink'

const STORAGE_PREFIX = 'c2-todo-list:'
const ICON_COLUMNS = 8
const TOAST_MS = 5000

/**
 * The lists used while `pens` / `highlights` are unset, in the order a task stores them (`ink: 2` is red): the
 * documented `--c2-todo-list__pen-*` and `--c2-todo-list__highlight-*` variables, which a page
 * and the palettes of `c2-custom-todo-list` recolour. Spread them to extend the defaults.
 */
export const defaultTodoPens: readonly TodoColor[] = [
  { name: 'Blue ink', value: 'var(--c2-todo-list__pen-blue--color, #0265dc)' },
  { name: 'Red ink', value: 'var(--c2-todo-list__pen-red--color, #dc2626)' },
  { name: 'Green ink', value: 'var(--c2-todo-list__pen-green--color, #0f766e)' },
  { name: 'Violet ink', value: 'var(--c2-todo-list__pen-violet--color, #7c3aed)' },
  { name: 'Graphite', value: 'var(--c2-todo-list__pen-graphite--color, #71717a)' },
]
export const defaultTodoHighlights: readonly TodoColor[] = [
  { name: 'Yellow highlighter', value: 'var(--c2-todo-list__highlight-yellow--color, #facc15)' },
  { name: 'Green highlighter', value: 'var(--c2-todo-list__highlight-green--color, #22c55e)' },
  { name: 'Blue highlighter', value: 'var(--c2-todo-list__highlight-blue--color, #3b82f6)' },
  { name: 'Pink highlighter', value: 'var(--c2-todo-list__highlight-pink--color, #ec4899)' },
  { name: 'Orange highlighter', value: 'var(--c2-todo-list__highlight-orange--color, #f97316)' },
  { name: 'Violet highlighter', value: 'var(--c2-todo-list__highlight-violet--color, #8b5cf6)' },
]

/** A colour of a list as the menu uses it: a value, and the name its swatch is announced and titled with. */
interface NamedColor {
  name: string
  value: string
}

/**
 * The usable list, or the defaults. A default entry (also one spread into a list of the application's) takes its name
 * in the list's language; an entry with no name is called by its kind and position (`Pen 2`), so a swatch always has an
 * accessible name.
 */
const colorList = (
  value: unknown,
  defaults: readonly TodoColor[],
  defaultName: (position: number) => string,
  unnamed: (position: number) => string,
): readonly NamedColor[] => {
  const list = Array.isArray(value) && value.some(isTodoColor) ? (value as unknown[]) : defaults
  return list.filter(isTodoColor).map((entry, position) => {
    if (typeof entry === 'string') return { name: unnamed(position + 1), value: entry }
    const known = defaults.indexOf(entry)
    return { name: (known >= 0 ? defaultName(known + 1) : entry.name?.trim()) || unnamed(position + 1), value: entry.value }
  })
}

/** A task with its pen and highlighter as positions, so the list and its events only ever carry numbers. */
function normalizeColors(task: TodoTask): TodoTask {
  if (typeof task.ink !== 'string' && typeof task.highlight !== 'string') return task
  const { ink, highlight, ...rest } = task
  const inkIndex = todoColorIndex(ink, todoPens)
  const highlightIndex = todoColorIndex(highlight, todoHighlights)
  return { ...rest, ...(inkIndex ? { ink: inkIndex } : {}), ...(highlightIndex ? { highlight: highlightIndex } : {}) }
}

/** Points an element's private pen and highlighter at the colours of the given positions. */
function colorStyle(ink: number | undefined, highlight: number | undefined): Record<string, string> {
  return {
    ...(ink ? { '--_task-ink': `var(--_pen-${ink})` } : {}),
    ...(highlight ? { '--_task-highlight': `var(--_highlight-${highlight})` } : {}),
  }
}

const FILTERS: [TodoFilter, 'filterAll' | 'filterActive' | 'filterDone'][] = [
  ['all', 'filterAll'],
  ['active', 'filterActive'],
  ['done', 'filterDone'],
]

// Hand-drawn marks: an open pen circle and a slightly wavy strike line. The tick and the cross are in `shared.ts`.
const CIRCLE = 'M12 4.6c4.3-.3 7.5 3 7.3 7.3-.1 4.1-3.3 7.3-7.4 7.2-4.1-.1-7.2-3.3-7-7.5.2-3.5 2.6-6.2 6-6.9'
const STRIKE = 'M1 6.2C18 4.3 34 7.4 52 5.3S84 3.9 99 5.6'

const iconGroups = taskIconCategories.map((category) => ({
  category,
  icons: taskIconCatalog.filter((icon) => icon.category === category),
}))

let idCounter = 0
function newTaskId(): string {
  idCounter += 1
  return `task-${Date.now().toString(36)}-${idCounter}`
}

function sanitizeTasks(value: unknown): TodoTask[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.filter((task): task is TodoTask => isRecord(task) && typeof task.label === 'string')
}

/** `"Milk - 2 L barista"` → label `Milk`, note `2 L barista`. */
function splitDraft(draft: string): { label: string; note?: string } {
  const [label, ...rest] = draft.split(/\s+[-–—]\s+/)
  const note = rest.join(' - ').trim()
  return note ? { label: label.trim(), note } : { label: draft.trim() }
}

interface Toast {
  message: string
  undo: () => void
}

/**
 * A to-do list with the feel of a paper one: tasks are plain text, checked off with a hand-drawn tick (or cross) and
 * a pen stroke through the text. Progress shows as a ring beside the heading, a bar, or a large hero ring. Click a
 * task to read its whole note, drag a row to reorder it, and swipe it left to archive or delete it or right to check it (the
 * swipe and the reordering come from `c2-reorder-list`). The row's ⋯ menu (also a right-click, and the keys F2, I, X,
 * E and Delete) holds the same actions plus the task's icon, highlighter and text colour, each changed in place.
 * Edit task (or F2) turns its name and note into fields; they are saved on Enter or as soon as the focus leaves them,
 * and Escape cancels. Clicking a task only shows its whole note.
 * Archived tasks collect in a section at the bottom, and every removal can be undone.
 *
 * With `storage-key` the selected filter tab is remembered in `localStorage`, and with `persist-tasks` the tasks too.
 * For a list the viewer restyles in a panel (background, palette, density…), use `c2-custom-todo-list`.
 *
 * With `heading-editable`, the heading is a `c2-inline-edit`: click it (or call `editHeading()`) to rename the list,
 * Enter or leaving the field saves, Escape cancels, and `heading-change` reports the new heading. The icon suggested
 * from the heading follows the new name.
 *
 * The swipe actions are drawn by the inner `c2-reorder-list`: recolour them with its
 * `--c2-reorder-list__swipe-action__{warning,danger,success}--background-color` variables, set on this element.
 *
 * @tag c2-todo-list
 *
 * @slot actions - Extra controls at the end of the header.
 * @slot subheading - A full-width row under the heading (and under the progress bar of `progress="bar"`), inside the list's padding: its tags as a `c2-chip-group` of `c2-chip`s, a description, who it is shared with. Hidden while empty. In the `progress="hero"` look its text is centred; a chip group keeps the row's whole width and starts at its left.
 * @csspart subheading - The wrapper of the `subheading` slot.
 * @csspart ring-check - The tick drawn inside the progress ring once every task is closed. Hide it with `::part(ring-check) { display: none }`.
 * @csspart grip - The drag grip at the start of each task while the list can be reordered. Hide it with `::part(grip) { display: none }`: the row still drags from any spot that is not a control.
 * @csspart strike - The hand-drawn line through the name of a done task. Hide it with `::part(strike) { display: none }`.
 * @csspart menu-button - The "…" button at the end of each task that opens its menu. Hide it with `::part(menu-button) { display: none }`: the menu still opens from the context menu and the keyboard.
 * @csspart menu-icon - The icon before each action of a task's menu. Hide it with `::part(menu-icon) { display: none }`.
 * @csspart menu-chevron - The chevron after the Highlight and Text colour entries of a task's menu, which open a submenu. Hide it with `::part(menu-chevron) { display: none }`.
 * @csspart add-icon - The plus icon at the start of the add field. Hide it with `::part(add-icon) { display: none }`.
 * @csspart archive-icon - The box icon before the "Archived" toggle. Hide it with `::part(archive-icon) { display: none }`.
 * @csspart archive-chevron - The chevron after the "Archived" toggle, turned while the archived tasks are shown. Hide it with `::part(archive-chevron) { display: none }`.
 * @slot empty - Content shown when the list has no tasks at all. Defaults to a short sentence.
 *
 * @event {CustomEvent<TodoTaskEventDetail>} task-toggle - A task was checked or unchecked. `detail.task` is the updated task.
 * @event {CustomEvent<TodoTaskEventDetail>} task-add - A task was added from the add field, or a deletion was undone.
 * @event {CustomEvent<TodoTaskEventDetail>} task-remove - A task was deleted. `detail.task` is the removed task.
 * @event {CustomEvent<TodoTaskEventDetail>} task-archive - A task was moved to the archive.
 * @event {CustomEvent<TodoTaskEventDetail>} task-restore - An archived task was restored, or an archive was undone.
 * @event {CustomEvent<TodoTaskEventDetail>} task-change - A task's label, note, icon, highlight, pen or won't-do state changed.
 * @event {CustomEvent<TodoTaskReorderEventDetail>} task-reorder - A task was dragged, or moved with the keyboard, to a new position. In the To do and Done tabs it moves among the tasks the tab shows, and the others keep their places; `fromIndex` and `toIndex` count the unarchived tasks, which come first in `tasks`.
 * @event {CustomEvent<TodoTasksChangeEventDetail>} tasks-change - Fired after every change to the tasks with the new list, for two-way binding.
 * @event {CustomEvent<TodoHeadingChangeEventDetail>} heading-change - The viewer renamed the list (`heading-editable`). `heading` is already updated.
 *
 * @cssproperty {length} [--c2-todo-list__subheading--margin-top=0px] - Extra space above the `subheading` row, added to the container gap; a negative value brings it closer to the heading.
 * @cssproperty {color} [--c2-todo-list__container--background-color=#ffffff] - Background of the list.
 * @cssproperty {color} [--c2-todo-list__container--color=#18181b] - Text colour of the heading and tasks.
 * @cssproperty {border} [--c2-todo-list__container--border=1px solid #e4e4e7] - Border of the list.
 * @cssproperty {border-radius} [--c2-todo-list__container--border-radius=14px] - Corner radius of the list.
 * @cssproperty {shadow} [--c2-todo-list__container--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)] - Shadow of the list.
 * @cssproperty {pixel} [--c2-todo-list__container--padding=20px] - Inner padding of the list.
 * @cssproperty {pixel} [--c2-todo-list__container--gap=16px] - Space between the header, filters, tasks and add field.
 * @cssproperty {pixel} [--c2-todo-list__heading--font-size=18px] - Font size of the heading.
 * @cssproperty {font-weight} [--c2-todo-list__heading--font-weight=600] - Font weight of the heading.
 * @cssproperty {color} [--c2-todo-list__meta--color=#71717a] - Colour of the progress summary and notes.
 * @cssproperty {pixel} [--c2-todo-list__meta--font-size=12px] - Font size of the progress summary and notes.
 * @cssproperty {color} [--c2-todo-list__accent--color=#0265dc] - The pen of ticks, strike lines, the progress and the add button.
 * @cssproperty {color} [--c2-todo-list__on-accent--color=#ffffff] - Text drawn on the accent colour.
 * @cssproperty {color} [--c2-todo-list__track--color=#e4e4e7] - Unfilled part of the progress ring and bar.
 * @cssproperty {pixel} [--c2-todo-list__ring--size=44px] - Size of the progress ring beside the heading.
 * @cssproperty {number} [--c2-todo-list__ring--stroke-width=4.5] - Stroke of the progress ring, in units of its 48x48 canvas.
 * @cssproperty {pixel} [--c2-todo-list__hero-ring--size=120px] - Size of the hero progress ring.
 * @cssproperty {number} [--c2-todo-list__hero-ring--stroke-width=7] - Stroke of the hero ring, in units of its 48x48 canvas.
 * @cssproperty {pixel} [--c2-todo-list__bar--height=8px] - Height of the progress bar.
 * @cssproperty {color} [--c2-todo-list__chip--background-color=#f4f4f5] - Background of the filter tabs and note editor.
 * @cssproperty {spacing} [--c2-todo-list__row--padding=9px 8px] - Padding of a task row.
 * @cssproperty {pixel} [--c2-todo-list__row--gap=8px] - Space between the parts of a task row.
 * @cssproperty {border-radius} [--c2-todo-list__row--border-radius=8px] - Corner radius of a task row.
 * @cssproperty {color} [--c2-todo-list__row__divider--color=#f4f4f5] - Line between task rows.
 * @cssproperty {color} [--c2-todo-list__row__hover--background-color=#fafafa] - Background of a hovered task row.
 * @cssproperty {pixel} [--c2-todo-list__mark--size=28px] - Size of the hand-drawn check mark.
 * @cssproperty {color} [--c2-todo-list__mark--color=#a1a1aa] - Pen of the open circle before a task is checked.
 * @cssproperty {number} [--c2-todo-list__mark--stroke-width=2.6] - Stroke of the tick and cross, in units of their 24x24 canvas.
 * @cssproperty {color} [--c2-todo-list__dropped--color=#dc2626] - Pen of the cross on a task that won't be done.
 * @cssproperty {pixel} [--c2-todo-list__label--font-size=14px] - Font size of a task.
 * @cssproperty {color} [--c2-todo-list__label__done--color=#71717a] - Colour of a checked task's text.
 * @cssproperty {pixel} [--c2-todo-list__icon--size=20px] - Size of a task's icon.
 * @cssproperty {color} [--c2-todo-list__add--border-color=#d4d4d8] - Colour of the dashed border around the add field.
 * @cssproperty {border-radius} [--c2-todo-list__panel--border-radius=8px] - Corner radius of the task menu and icon picker.
 * @cssproperty {color} [--c2-todo-list__toast--background-color=#18181b] - Background of the undo message.
 * @cssproperty {color} [--c2-todo-list__toast--color=#fafafa] - Text of the undo message.
 * @cssproperty {outline} [--c2-todo-list__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Focus ring of every control.
 * @cssproperty {duration} [--c2-todo-list--transition-duration=200ms] - Duration of the pen strokes, swipes and progress animations.
 * @cssproperty {color} [--c2-todo-list__pen-blue--color=#0265dc] - The `blue` pen.
 * @cssproperty {color} [--c2-todo-list__pen-red--color=#dc2626] - The `red` pen.
 * @cssproperty {color} [--c2-todo-list__pen-green--color=#0f766e] - The `green` pen.
 * @cssproperty {color} [--c2-todo-list__pen-violet--color=#7c3aed] - The `violet` pen.
 * @cssproperty {color} [--c2-todo-list__pen-graphite--color=#71717a] - The `graphite` pen.
 * @cssproperty {color} [--c2-todo-list__highlight-yellow--color=#facc15] - The `yellow` highlighter, mixed into the background.
 * @cssproperty {color} [--c2-todo-list__highlight-green--color=#22c55e] - The `green` highlighter, mixed into the background.
 * @cssproperty {color} [--c2-todo-list__highlight-blue--color=#3b82f6] - The `blue` highlighter, mixed into the background.
 * @cssproperty {color} [--c2-todo-list__highlight-pink--color=#ec4899] - The `pink` highlighter, mixed into the background.
 * @cssproperty {color} [--c2-todo-list__highlight-orange--color=#f97316] - The `orange` highlighter, mixed into the background.
 * @cssproperty {color} [--c2-todo-list__highlight-violet--color=#8b5cf6] - The `violet` highlighter, mixed into the background.
 */
@customElement('c2-todo-list')
export class TodoList extends LitElement {
  static override styles: CSSResultGroup = unsafeCSS(styles)

  /** Title of the list. */
  @property() heading = ''

  /**
   * The heading can be renamed in place: it becomes a `c2-inline-edit`, shown even while empty (with
   * `heading-placeholder`). Ignored while `readonly`.
   */
  @property({ type: Boolean, attribute: 'heading-editable' }) headingEditable = false

  /** What an editable heading shows while it is empty. Unset, `Untitled list` in the list's language. */
  @property({ attribute: 'heading-placeholder' }) headingPlaceholder = ''

  /** Heading level (1-6) the title is announced with. */
  @property({ type: Number, attribute: 'heading-level' }) headingLevel = 2

  /**
   * Icon beside the heading: a list icon (`work`, `groceries`, `travel`… see `todoListIcons`), or any `@c2n/task-icons`
   * name. Suggested from the heading when missing; `none` leaves it empty.
   */
  @property() icon = ''

  /** The tasks. Accepts a JSON array in the attribute. The list updates it as the user works. */
  @property({ converter: jsonPropertyConverter }) tasks: TodoTask[] = []

  /**
   * The pens a task's text can take: each entry a CSS colour (`var()` included), or `{ value, name }` to give its
   * swatch a friendly name (`{ "value": "#4f46e5", "name": "Brand" }`); without one it is called `Pen 2`. A task stores
   * its pen by 1-based position (`ink: 2`), so give a dark theme a list of the same length and order and every task
   * recolours. Unset, the five documented `--c2-todo-list__pen-*` pens. A list you give is
   * used as given: its contrast is yours to choose.
   */
  @property({ converter: jsonPropertyConverter }) pens?: TodoColor[]

  /** The highlighters behind a task, as colours or `{ value, name }` entries mixed into the background, stored by position like `pens`. Unset, the six documented `--c2-todo-list__highlight-*` highlighters. */
  @property({ converter: jsonPropertyConverter }) highlights?: TodoColor[]

  /** How progress is drawn: a ring beside the heading, a bar under it, a large ring above it, or not at all. */
  @property() progress: TodoProgress = 'ring'

  /**
   * Remembers the selected filter tab (All, To do, Done) in `localStorage` under `c2-todo-list:<storage-key>`. Give
   * every list on a site its own key.
   */
  @property({ attribute: 'storage-key' }) storageKey = ''

  /** With `storage-key`, also remembers the tasks, which then win over the `tasks` the page provides. */
  @property({ type: Boolean, attribute: 'persist-tasks' }) persistTasks = false

  /** Tasks cannot be checked, added, reordered, swiped, removed or edited. */
  @property({ type: Boolean }) readOnly = false

  /** Placeholder of the add field. Unset, `Add a task — a note after a dash` in the list's language. */
  @property() placeholder = ''

  @state() private filter: TodoFilter = 'all'
  /** The task whose whole note is shown, where the row shows only its first line. */
  @state() private expandedId: string | undefined
  /** The task being edited: its name and note become fields. */
  @state() private editingId: string | undefined
  @state() private menuId: string | undefined
  @state() private submenu: Submenu | undefined
  @state() private iconPickerId: string | undefined
  @state() private toast: Toast | undefined
  @state() private showArchived = false
  @state() private draft = ''
  @state() private iconQuery = ''
  private loadedKey: string | undefined
  /** @internal Moves the focus once the next render is done. */
  protected pendingFocus: (() => void) | undefined
  private toastTimer: ReturnType<typeof setTimeout> | undefined

  /** Hydrating server-rendered markup, which was drawn without what `localStorage` holds. */
  private hydrating = false

  private readonly msg = new LocalizeController(this, todoListMessages)
  private readonly slots = new SlotPresenceController(this, ['subheading'])

  /**
   * Swiping a row left reveals Archive and Delete, swiping it right checks it. The list cancels the inner list's own
   * delete and applies each action to its data. Kept while the language holds, so the inner list is not redrawn.
   */
  private swipeActionsCache: { locale: string; actions: ReorderSwipeAction[] } | undefined
  private get swipeActions(): ReorderSwipeAction[] {
    const locale = this.msg.locale
    if (this.swipeActionsCache?.locale !== locale) {
      this.swipeActionsCache = {
        locale,
        actions: [
          { id: 'archive', label: this.msg.t('swipeArchive'), side: 'end', tone: 'warning', icon: 'archive' },
          { id: 'delete', label: this.msg.t('swipeDelete'), side: 'end', tone: 'danger', icon: 'delete' },
          { id: 'toggle', label: this.msg.t('swipeDone'), side: 'start', tone: 'success', icon: 'check' },
        ],
      }
    }
    return this.swipeActionsCache.actions
  }

  override connectedCallback(): void {
    // Read before `super`, which attaches the shadow root of a client-rendered element.
    this.hydrating = !!this.shadowRoot && !this.hasUpdated
    super.connectedCallback()
    document.addEventListener('pointerdown', this.handleOutsidePointer, true)
    document.addEventListener('keydown', this.handleDocumentEscape)
  }

  override disconnectedCallback(): void {
    document.removeEventListener('pointerdown', this.handleOutsidePointer, true)
    document.removeEventListener('keydown', this.handleDocumentEscape)
    clearTimeout(this.toastTimer)
    super.disconnectedCallback()
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // What is stored waits for the first render when hydrating: applied before it, the browser would draw
    // something other than the server did, and Lit throws a hydration mismatch.
    if ((changed.has('storageKey') || changed.has('persistTasks')) && !(this.hydrating && !this.hasUpdated)) this.restore()
    if (changed.has('tasks')) {
      const tasks = Array.isArray(this.tasks) ? this.tasks : []
      if (tasks !== this.tasks || tasks.some((task) => !task.id || typeof task.ink === 'string' || typeof task.highlight === 'string')) {
        // In a server-rendered list a task keeps the id the server gave it, read from its row: hydration leaves the rows as
        // they are, and what a drag says of them must match the tasks.
        const rows = this.hydrating && !this.hasUpdated ? [...(this.shadowRoot?.querySelectorAll('[data-reorder-key]') ?? [])] : []
        const own = new Set(tasks.map((task) => task.id))
        this.tasks = tasks.map((task) => {
          const served = task.archived ? undefined : rows.shift()?.getAttribute('data-reorder-key')
          // Not one that another task has: the app may have given other tasks since.
          return normalizeColors(task.id ? task : { ...task, id: served && !own.has(served) ? served : newTaskId() })
        })
      }
    }
  }

  protected override firstUpdated(): void {
    if (this.hydrating) this.restore()
  }

  protected override updated(): void {
    const focus = this.pendingFocus
    this.pendingFocus = undefined
    focus?.()
  }

  // Storage ----------------------------------------------------------------------------------------------------------

  private get storageId(): string | undefined {
    return this.storageKey ? `${STORAGE_PREFIX}${this.storageKey}` : undefined
  }

  private restore(): void {
    const key = this.storageId
    if (!key || key === this.loadedKey) return
    this.loadedKey = key
    let stored: unknown
    try {
      stored = JSON.parse(window.localStorage.getItem(key) ?? 'null')
    } catch {
      return
    }
    if (isRecord(stored)) this.restoreState(stored)
  }

  /** @internal Takes what `storage-key` holds, on connection and when the key changes. */
  protected restoreState(stored: Record<string, unknown>): void {
    // The first filter is not stored, so a list stored without one opens on it, whatever the previous key showed.
    this.filter = FILTERS.some(([filter]) => filter === stored.filter) ? (stored.filter as TodoFilter) : 'all'
    const tasks = this.persistTasks ? sanitizeTasks(stored.tasks) : undefined
    if (tasks) this.tasks = tasks
  }

  /** @internal What `storage-key` remembers: nothing while there is nothing to remember, so a list nobody touched leaves nothing behind. */
  protected storedState(): Record<string, unknown> {
    // The first filter is the default, so it is not written.
    return { ...(this.filter === 'all' ? {} : { filter: this.filter }), ...(this.persistTasks ? { tasks: this.tasks } : {}) }
  }

  /** @internal */
  protected persist(): void {
    const key = this.storageId
    if (!key) return
    this.loadedKey = key
    try {
      const state = this.storedState()
      if (Object.keys(state).length === 0) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, JSON.stringify(state))
    } catch {
      // Storage can be full or blocked (private mode, a sandboxed frame); the list keeps working without it.
    }
  }

  // Changes ----------------------------------------------------------------------------------------------------------

  private commitTasks(tasks: TodoTask[], event: TaskEventFactory, task: TodoTask): void {
    this.tasks = tasks
    this.persist()
    this.dispatchEvent(event({ task, tasks }))
    this.dispatchEvent(new CustomEvent<TodoTasksChangeEventDetail>('tasks-change', { detail: { tasks } }))
  }

  private replaceTask(task: TodoTask, patch: Partial<TodoTask>, event: TaskEventFactory): TodoTask {
    const updated = { ...task, ...patch }
    this.commitTasks(
      this.tasks.map((item) => (item.id === task.id ? updated : item)),
      event,
      updated,
    )
    return updated
  }

  private showToast(message: string, undo: () => void): void {
    clearTimeout(this.toastTimer)
    this.toast = { message, undo }
    this.toastTimer = setTimeout(() => (this.toast = undefined), TOAST_MS)
  }

  private undo(): void {
    const toast = this.toast
    clearTimeout(this.toastTimer)
    this.toast = undefined
    toast?.undo()
  }

  private toggleTask(task: TodoTask): void {
    if (this.readOnly) return
    const index = this.shown().findIndex((item) => item.id === task.id)
    const changed = this.replaceTask(task, { done: !task.done, dropped: false }, (detail) => new CustomEvent('task-toggle', { detail }))
    this.focusIfLeft(changed, index)
  }

  private toggleDropped(task: TodoTask): void {
    if (this.readOnly) return
    const index = this.shown().findIndex((item) => item.id === task.id)
    const changed = this.replaceTask(task, { dropped: !task.dropped, done: false }, (detail) => new CustomEvent('task-change', { detail }))
    this.focusIfLeft(changed, index)
  }

  /** A task the change took out of the filter tab (checked in To do, reopened in Done): its row closes and the focus goes to the next one. */
  private focusIfLeft(task: TodoTask, index: number): void {
    if (index < 0 || this.shown().some((item) => item.id === task.id)) return
    this.closeRow(task)
    this.focusAfterRemoval(index)
  }

  private patchTask(task: TodoTask, patch: Partial<TodoTask>): void {
    if (this.readOnly) return
    this.replaceTask(task, patch, (detail) => new CustomEvent('task-change', { detail }))
  }

  private focusAfterRemoval(index: number): void {
    this.pendingFocus = () => {
      const marks = [...this.renderRoot.querySelectorAll<HTMLElement>('.tasks .mark')]
      const target = marks[Math.min(index, marks.length - 1)] ?? this.renderRoot.querySelector<HTMLElement>('.add-input')
      target?.focus()
    }
  }

  private archiveTask(task: TodoTask): void {
    if (this.readOnly) return
    // The row's position in the tab, where the focus goes once it has left.
    const index = this.shown().findIndex((item) => item.id === task.id)
    this.closeRow(task)
    const archived = this.replaceTask(task, { archived: true }, (detail) => new CustomEvent('task-archive', { detail }))
    this.focusAfterRemoval(index)
    this.showToast(this.msg.t('archivedTask', task.label), () => this.restoreTask(archived))
  }

  private restoreTask(task: TodoTask): void {
    this.replaceTask(task, { archived: false }, (detail) => new CustomEvent('task-restore', { detail }))
  }

  private removeTask(task: TodoTask): void {
    if (this.readOnly) return
    const position = this.tasks.findIndex((item) => item.id === task.id)
    const index = this.shown().findIndex((item) => item.id === task.id)
    this.closeRow(task)
    this.commitTasks(
      this.tasks.filter((item) => item.id !== task.id),
      (detail) => new CustomEvent('task-remove', { detail }),
      task,
    )
    if (index >= 0) this.focusAfterRemoval(index)
    this.showToast(this.msg.t('deletedTask', task.label), () => {
      const tasks = [...this.tasks]
      tasks.splice(Math.min(position, tasks.length), 0, task)
      this.commitTasks(tasks, (detail) => new CustomEvent('task-add', { detail }), task)
    })
  }

  private addTask(event: Event): void {
    event.preventDefault()
    const { label, note } = splitDraft(this.draft)
    if (!label || this.readOnly) return
    const task: TodoTask = { id: newTaskId(), label, ...(note ? { note } : {}) }
    this.draft = ''
    if (this.filter === 'done') this.filter = 'all'
    this.commitTasks([...this.tasks, task], (detail) => new CustomEvent('task-add', { detail }), task)
  }

  private handleReorder(event: CustomEvent<ReorderEventDetail>): void {
    // The inner list's events are an implementation detail: the list reports its own `task-reorder` instead.
    event.stopPropagation()
    const byId = new Map(this.tasks.map((task) => [task.id, task]))
    const ordered = event.detail.order.map((item) => byId.get(item.key)).filter((task): task is TodoTask => !!task)
    const moved = byId.get(event.detail.item.key)
    // Out of step with the tasks (they changed during the drag): the rows go back to the tasks' order.
    const restore = (): void => {
      ;(event.currentTarget as HTMLElement & { value: string[] }).value = this.shown().flatMap((task) => task.id ?? [])
    }
    if (!moved) return restore()
    // One move among the unarchived tasks, past the shown tasks it passed and no further: moved down, it goes just after
    // the shown task it now follows; moved up, just before the one it now precedes. So the tasks a filter tab hides (done
    // ones in To do, open ones in Done) keep their places. As in the All tab, `fromIndex`/`toIndex` count the unarchived
    // tasks and the archived ones stay at the end.
    const at = ordered.indexOf(moved)
    const down = at > this.shown().indexOf(moved)
    const anchor = down ? ordered[at - 1] : ordered[at + 1]
    const unarchived = this.visibleTasks()
    const fromIndex = unarchived.indexOf(moved)
    const rest = unarchived.filter((task) => task !== moved)
    const anchorAt = anchor ? rest.indexOf(anchor) : -1
    if (anchorAt < 0 || fromIndex < 0) return restore()
    const toIndex = anchorAt + (down ? 1 : 0)
    rest.splice(toIndex, 0, moved)
    const tasks = [...rest, ...this.tasks.filter((task) => task.archived)]
    this.tasks = tasks
    this.persist()
    this.dispatchEvent(new CustomEvent<TodoTaskReorderEventDetail>('task-reorder', { detail: { task: moved, tasks, fromIndex, toIndex } }))
    this.dispatchEvent(new CustomEvent<TodoTasksChangeEventDetail>('tasks-change', { detail: { tasks } }))
  }

  private handleSwipeAction(event: CustomEvent<ReorderSwipeActionEventDetail>): void {
    // The list owns its tasks, so it cancels the inner list's own delete and applies the action to the data instead.
    event.preventDefault()
    event.stopPropagation()
    const task = this.tasks.find((item) => item.id === event.detail.item.key)
    if (!task) return
    const id = event.detail.action.id
    if (id === 'archive') this.archiveTask(task)
    else if (id === 'delete') this.removeTask(task)
    else if (id === 'toggle') this.toggleTask(task)
  }

  // Menus, popovers and notes ----------------------------------------------------------------------------------------

  private closeRow(task: TodoTask): void {
    if (this.menuId === task.id) this.closeMenus()
    if (this.iconPickerId === task.id) this.iconPickerId = undefined
    if (this.expandedId === task.id) this.expandedId = undefined
    if (this.editingId === task.id) this.editingId = undefined
  }

  private closeMenus(): void {
    this.menuId = undefined
    this.submenu = undefined
  }

  /** @internal Closes an open task menu or icon picker, before something else opens. */
  protected closePopovers(): void {
    this.closeMenus()
    this.iconPickerId = undefined
  }

  private readonly handleOutsidePointer = (event: PointerEvent): void => {
    if (!this.menuId && !this.iconPickerId) return
    const path = event.composedPath()
    const within = (...classes: string[]) => path.some((node) => node instanceof HTMLElement && classes.some((name) => node.classList.contains(name)))
    if (this.menuId && !within('menu', 'more')) this.closeMenus()
    if (this.iconPickerId && !within('icon-popover', 'task-icon')) this.iconPickerId = undefined
  }

  /** Escape closes an open menu or icon picker wherever focus is, e.g. after a menu opened on hover. */
  private readonly handleDocumentEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    const task = this.tasks.find((item) => item.id === (this.menuId ?? this.iconPickerId))
    if (!task) return
    if (this.menuId && this.submenu) {
      this.submenu = undefined
    } else if (this.menuId) {
      this.closeMenus()
      this.focusRowButton(task, '.more')
    } else {
      this.closeIconPicker(task)
    }
  }

  private openMenu(task: TodoTask, focusFirst: boolean): void {
    this.iconPickerId = undefined
    this.submenu = undefined
    this.menuId = this.menuId === task.id ? undefined : task.id
    if (this.menuId && focusFirst) this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>('.menu > [role="menuitem"]')?.focus()
  }

  private focusRowButton(task: TodoTask, selector: string): void {
    this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>(`[data-reorder-key="${task.id}"] ${selector}`)?.focus()
  }

  private handleMenuKey(event: KeyboardEvent, task: TodoTask): void {
    const target = event.target as HTMLElement
    if (target.closest('.submenu')) return
    const items = [...this.renderRoot.querySelectorAll<HTMLElement>('.menu > [role="menuitem"]')]
    const index = items.indexOf(target)
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.closeMenus()
      this.focusRowButton(task, '.more')
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      this.submenu = undefined
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    } else if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && target.dataset.submenu) {
      event.preventDefault()
      event.stopPropagation()
      this.openSubmenu(target.dataset.submenu as Submenu, true)
    } else if (event.key === 'Tab') {
      this.closeMenus()
    }
  }

  private openSubmenu(name: Submenu, focus: boolean): void {
    this.submenu = name
    if (focus) this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>('.submenu [aria-checked="true"], .submenu [role="menuitemradio"]')?.focus()
  }

  private handleSubmenuKey(event: KeyboardEvent): void {
    const swatches = [...this.renderRoot.querySelectorAll<HTMLElement>('.submenu [role="menuitemradio"]')]
    const index = swatches.indexOf(event.target as HTMLElement)
    const back = () => {
      const name = this.submenu
      this.submenu = undefined
      this.pendingFocus = () => this.renderRoot.querySelector<HTMLElement>(`.menu [data-submenu="${name}"]`)?.focus()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      back()
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      event.stopPropagation()
      const next = index + (event.key === 'ArrowRight' ? 1 : -1)
      if (next < 0) back()
      else swatches[Math.min(next, swatches.length - 1)]?.focus()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
    } else if (event.key === 'Tab') {
      this.closeMenus()
    }
  }

  private runMenu(task: TodoTask, action: MenuAction): void {
    this.closeMenus()
    if (action === 'edit') this.startEdit(task)
    if (action === 'icon') this.openIconPicker(task, '.more')
    if (action === 'drop') this.toggleDropped(task)
    if (action === 'archive') this.archiveTask(task)
    if (action === 'delete') this.removeTask(task)
  }

  private openIconPicker(task: TodoTask, returnTo: string): void {
    if (this.readOnly) return
    this.closeMenus()
    this.iconQuery = ''
    this.iconReturn = returnTo
    this.iconPickerId = this.iconPickerId === task.id ? undefined : task.id
    if (this.iconPickerId) {
      this.pendingFocus = () => {
        this.renderRoot.querySelector<HTMLElement>('.icon-popover .icon-search')?.focus()
        // Open on the current icon's category rather than the top of the set.
        const picker = this.renderRoot.querySelector<HTMLElement>('.icon-popover .icon-picker')
        const current = picker?.querySelector<HTMLElement>('.icon-option[aria-pressed="true"]')
        const group = current?.closest<HTMLElement>('.icon-group')
        if (picker && group) picker.scrollTop = group.offsetTop - picker.offsetTop
      }
    }
  }

  private iconReturn = '.more'

  private closeIconPicker(task: TodoTask): void {
    this.iconPickerId = undefined
    const selector = this.iconOf(task) ? '.task-icon' : this.iconReturn
    this.focusRowButton(task, selector)
  }

  /** A click on the task's text never edits it (that is Edit task, in the menu): it shows or hides the whole note. */
  private toggleNote(task: TodoTask): void {
    if (!task.note) return
    this.expandedId = this.expandedId === task.id ? undefined : task.id
  }

  private startEdit(task: TodoTask): void {
    if (this.readOnly || this.editingId === task.id) return
    this.closePopovers()
    this.editingId = task.id
    this.pendingFocus = () => {
      const input = this.renderRoot.querySelector<HTMLInputElement>('.editor .label-input')
      input?.focus()
      input?.select()
    }
  }

  /** Focus left the editor (a click outside the list, on another row or a menu, Tab away): save and read again. */
  private handleEditorFocusOut(event: FocusEvent, task: TodoTask): void {
    const editor = event.currentTarget as HTMLElement
    if (event.relatedTarget instanceof Node && editor.contains(event.relatedTarget)) return
    this.finishEdit(task, editor)
  }

  /** Saves the name and note in one change and returns to read mode. An empty name keeps the old one. */
  private finishEdit(task: TodoTask, editor: HTMLElement): void {
    if (this.editingId !== task.id) return
    this.editingId = undefined
    const current = this.tasks.find((item) => item.id === task.id)
    if (!current) return
    const label = editor.querySelector<HTMLInputElement>('.label-input')?.value.trim() || current.label
    const note = editor.querySelector<HTMLTextAreaElement>('.note-input')?.value.trim() ?? ''
    const previous = { label: current.label, note: current.note }
    if (label === previous.label && note === (previous.note ?? '')) return
    const edited = this.replaceTask(current, { label, note: note || undefined }, (detail) => new CustomEvent('task-change', { detail }))
    this.showToast(this.msg.t('editedTask', previous.label), () => {
      const latest = this.tasks.find((item) => item.id === edited.id)
      if (latest) this.patchTask(latest, previous)
    })
  }

  private handleEditorKey(event: KeyboardEvent, task: TodoTask): void {
    // Enter while an IME composes confirms the candidate, not the edit.
    if (isComposingKey(event)) return
    const inNote = (event.target as HTMLElement).classList.contains('note-input')
    if (event.key === 'Enter' && (!inNote || event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      this.finishEdit(task, event.currentTarget as HTMLElement)
      this.focusRowButton(task, '.mark')
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      // Cleared before the fields leave the DOM, so the focusout that removal can fire saves nothing.
      this.editingId = undefined
      this.focusRowButton(task, '.mark')
    }
  }

  private handleRowKey(event: KeyboardEvent, task: TodoTask): void {
    const target = event.target as HTMLElement
    if (target.closest('textarea, input, .menu, .icon-popover') || event.metaKey || event.ctrlKey || event.altKey || this.readOnly) return
    const key = event.key.toLowerCase()
    if (key === 'f2') this.startEdit(task)
    else if (key === 'e') this.archiveTask(task)
    else if (key === 'delete' || key === 'backspace') this.removeTask(task)
    else if (key === 'x') this.toggleDropped(task)
    else if (key === 'i') this.openIconPicker(task, '.more')
    else if (key === 'contextmenu' || (event.shiftKey && key === 'f10')) this.openMenu(task, true)
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  /** @internal The arrow keys, Home, End and Escape in a grid of `.icon-option` buttons. */
  protected moveIconFocus(event: KeyboardEvent, close: () => void, columns = ICON_COLUMNS): void {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    const buttons = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.icon-option')]
    const index = buttons.indexOf(event.target as HTMLElement)
    if (index < 0) return
    const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }
    let next: number | undefined
    if (event.key in steps) next = index + steps[event.key]
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = buttons.length - 1
    if (next === undefined || next < 0 || next >= buttons.length) return
    event.preventDefault()
    buttons.forEach((button, position) => (button.tabIndex = position === next ? 0 : -1))
    buttons[next].focus()
  }

  // Render -----------------------------------------------------------------------------------------------------------

  private visibleTasks(): TodoTask[] {
    return this.tasks.filter((task) => !task.archived)
  }

  /** The tasks the selected filter tab lists, in order. */
  private shown(tasks = this.visibleTasks()): TodoTask[] {
    return tasks.filter((task) => (this.filter === 'active' ? !task.done && !task.dropped : this.filter === 'done' ? task.done || task.dropped : true))
  }

  private iconOf(task: TodoTask): TaskIconName | undefined {
    return task.icon && isTaskIconName(task.icon) ? task.icon : undefined
  }

  /** @internal The name the header's icon is worked out from. */
  protected get iconName(): string {
    return this.icon
  }

  /** @internal The progress style in use. */
  protected get progressStyle(): TodoProgress {
    return this.progress
  }

  /** @internal The hand-drawn marks of a done and of a dropped task, as paths. */
  protected get marks(): { done: string; dropped: string } {
    return { done: TICK, dropped: CROSS }
  }

  /** @internal The icon beside the heading. */
  protected get headerIcon(): TaskIconName | undefined {
    const icon = this.iconName
    if (icon === 'none') return undefined
    const listIcon = listIconOf(icon)
    if (listIcon) return listIcon.icon
    if (icon && isTaskIconName(icon)) return icon
    return this.heading ? suggestTaskIcon(this.heading) : undefined
  }

  override render() {
    const active = this.visibleTasks()
    const total = active.length
    const closed = active.filter((task) => task.done || task.dropped).length
    const percent = total ? Math.round((closed / total) * 100) : 0
    const progress = this.progressStyle
    const allDone = total > 0 && closed === total
    const urgent = active.filter((task) => task.urgent && !task.done && !task.dropped).length
    const summary = total === 0 ? this.msg.t('noTasksYet') : allDone ? this.msg.t('allDone') : this.msg.t('done', closed, total)
    const meta = urgent && !allDone ? `${summary} · ${this.msg.t('urgent', urgent)}` : summary
    const classes = {
      container: true,
      [`progress-${progress}`]: true,
      'all-done': allDone,
      readonly: this.readOnly,
    }

    return html`
      <section class=${classMap(classes)} style=${styleMap(this.colorVars())}>
        ${this.renderHeader(progress, percent, closed, total, meta)}
        ${progress === 'bar' ? html`<c2-progress class="bar" value=${percent} label=${this.msg.t('tasksDone', closed, total)}></c2-progress>` : nothing}
        <div class="subheading" part="subheading" ?hidden=${!this.slots.has('subheading')}>
          <slot name="subheading" @slotchange=${this.slots.handleSlotChange}></slot>
        </div>
        <div class="view">
          ${total > 0 ? this.renderFilteredTasks(active, total, closed) : this.renderTasks(active)} ${this.readOnly ? nothing : this.renderAdd()}
          ${this.renderArchive()}
        </div>
        ${this.renderOverlay()}
        ${
          this.toast
            ? html`<div class="toast" role="status">
                <span class="toast-message">${this.toast.message}</span>
                <button class="toast-undo" type="button" @click=${this.undo}>${this.msg.t('undo')}</button>
              </div>`
            : nothing
        }
      </section>
    `
  }

  private renderHeader(progress: TodoProgress, percent: number, closed: number, total: number, meta: string) {
    const ring = progress === 'ring' || progress === 'hero'
    const icon = this.headerIcon
    return html`
      <header class="header">
        ${
          ring
            ? html`<c2-progress class="ring" variant="circular" value=${percent} label=${this.msg.t('tasksDone', closed, total)}>
                <span slot="value" class=${classMap({ 'ring-value': true, 'with-icon': !!icon && progress === 'ring' })} aria-hidden="true">
                  ${
                    total > 0 && closed === total
                      ? html`<svg class="ring-check pen" part="ring-check" viewBox="0 0 24 24"><path d=${TICK}></path></svg>`
                      : progress === 'hero'
                        ? html`${percent}<small>%</small>`
                        : icon
                          ? renderTaskIcon(icon)
                          : percent
                  }
                </span>
              </c2-progress>`
            : nothing
        }
        ${icon && !ring ? html`<span class="list-icon" aria-hidden="true">${renderTaskIcon(icon)}</span>` : nothing}
        <div class="titles">
          ${this.renderHeading()}
          <p class="meta" aria-live="polite">${meta || nothing}</p>
        </div>
        <div class="actions">${this.renderActions()}</div>
      </header>
    `
  }

  /** @internal The controls at the end of the header. */
  protected renderActions(): TemplateResult {
    return html`<slot name="actions"></slot>`
  }

  /** @internal What floats over the list, drawn in its colours. */
  protected renderOverlay(): TemplateResult | typeof nothing {
    return nothing
  }

  /** The heading: plain text, or with `heading-editable` an inline edit that renames the list. */
  private renderHeading() {
    const level = Math.min(6, Math.max(1, Math.round(this.headingLevel) || 2))
    if (this.headingEditable && !this.readOnly) {
      return html`<div class="heading" role="heading" aria-level=${level}>
        <c2-inline-edit
          class="heading-edit"
          label=${this.msg.t('listTitle')}
          maxlength="200"
          .value=${this.heading}
          placeholder=${this.headingPlaceholder || this.msg.t('untitledList')}
          @edit-start=${stopEvent}
          @edit-commit=${stopEvent}
          @edit-cancel=${stopEvent}
          @input=${stopEvent}
          @change=${this.handleHeadingChange}
        ></c2-inline-edit>
      </div>`
    }
    return this.heading ? html`<div class="heading" role="heading" aria-level=${level}>${this.heading}</div>` : nothing
  }

  /** The inline edit committed a new heading. Its own `change` stays inside: the list reports `heading-change`. */
  private handleHeadingChange = (event: Event) => {
    event.stopPropagation()
    const field = event.currentTarget as InlineEdit
    const heading = field.value.trim()
    field.value = heading
    if (heading === this.heading) return
    this.heading = heading
    this.dispatchEvent(new CustomEvent<TodoHeadingChangeEventDetail>('heading-change', { detail: { heading } }))
  }

  /**
   * Opens the heading's editor with its text selected, as a click on it does (a list that was just created, a Rename
   * command). Returns `false` when the heading cannot be edited: `heading-editable` is off or the list is `readonly`.
   */
  async editHeading(): Promise<boolean> {
    if (!this.headingEditable || this.readOnly) return false
    await this.updateComplete
    const field = this.renderRoot.querySelector<InlineEdit>('.heading-edit')
    if (!field) return false
    await field.updateComplete
    return field.edit()
  }

  /**
   * The filter is a `c2-tabs` strip over the list. Each filter has its own panel and only the selected one holds the
   * tasks: `c2-tabs` shows a panel as soon as its tab is clicked, before this element renders again. The slots are
   * written here as well so server-rendered markup shows the strip and the list before `c2-tabs` hydrates.
   */
  private renderFilteredTasks(active: TodoTask[], total: number, closed: number) {
    const counts: Record<TodoFilter, number> = { all: total, active: total - closed, done: closed }
    return html`
      <c2-tabs
        class="filters"
        aria-label=${this.msg.t('filters')}
        selected-tab=${`filter-${this.filter}`}
        @selection-change=${(event: CustomEvent<{ value: string }>) => {
          event.stopPropagation()
          this.filter = event.detail.value.replace('filter-', '') as TodoFilter
          this.persist()
        }}
      >
        ${FILTERS.map(([filter, label]) => html`<c2-tab slot="tab" for=${`filter-${filter}`}>${this.msg.t(label)}<span class="count">${counts[filter]}</span></c2-tab>`)}
        ${FILTERS.map(
          ([filter]) =>
            html`<div class="filter-panel" id=${`filter-${filter}`} slot=${this.filter === filter ? 'tab-content' : nothing}>
              ${this.filter === filter ? this.renderTasks(active) : nothing}
            </div>`,
        )}
      </c2-tabs>
    `
  }

  private renderTasks(active: TodoTask[]) {
    if (active.length === 0) {
      return html`<div class="empty"><slot name="empty">${this.msg.t('emptyList')}</slot></div>`
    }
    const visible = this.shown(active)
    if (visible.length === 0) {
      return html`<p class="empty">${this.filter === 'done' ? this.msg.t('nothingDone') : this.msg.t('everythingDone')}</p>`
    }
    const reorderable = !this.readOnly && visible.length > 1
    return html`
      <c2-reorder-list
        class="tasks"
        aria-label=${this.heading ? this.msg.t('tasksOf', this.heading) : this.msg.t('tasks')}
        ?editable=${reorderable}
        ?swipeable=${!this.readOnly}
        .swipeActions=${this.swipeActions}
        @reorder=${this.handleReorder}
        @swipe-action=${this.handleSwipeAction}
        @change=${(event: Event) => event.stopPropagation()}
      >
        ${repeat(
          visible,
          (task) => task.id,
          (task) => this.renderTask(task, reorderable),
        )}
      </c2-reorder-list>
    `
  }

  private renderMark(task: TodoTask): TemplateResult {
    const { done, dropped } = this.marks
    if (task.done) return html`<svg class="pen stroke" viewBox="0 0 24 24" aria-hidden="true"><path d=${done}></path></svg>`
    if (task.dropped) return html`<svg class="pen stroke dropped" viewBox="0 0 24 24" aria-hidden="true"><path d=${dropped}></path></svg>`
    return html`<svg class="pen open" viewBox="0 0 24 24" aria-hidden="true"><path d=${CIRCLE}></path></svg>`
  }

  private renderTask(task: TodoTask, reorderable: boolean) {
    const id = task.id!
    const icon = this.iconOf(task)
    const closed = !!task.done || !!task.dropped
    const expanded = this.expandedId === id
    const ink = this.colorOf('ink', task.ink)
    const highlight = this.colorOf('highlight', task.highlight)
    const status = task.dropped ? this.msg.t('wontDoTask', task.label) : task.label
    return html`
      <div class="task-slot" data-reorder-key=${id} data-reorder-label=${task.label}>
        <div
          class=${classMap({
            task: true,
            done: !!task.done,
            dropped: !!task.dropped,
            closed,
            active: this.menuId === id || this.iconPickerId === id,
            inked: !!ink,
            highlighted: !!highlight,
          })}
          style=${styleMap(colorStyle(ink, highlight))}
          @keydown=${(event: KeyboardEvent) => this.handleRowKey(event, task)}
          @contextmenu=${(event: MouseEvent) => {
            if (this.readOnly) return
            event.preventDefault()
            this.openMenu(task, false)
          }}
        >
          ${
            reorderable
              ? html`<span class="grip" part="grip" title=${this.msg.t('dragToReorder')} aria-hidden="true"
                  ><svg viewBox="0 0 24 24">
                    <circle cx="9" cy="6" r="1.4"></circle>
                    <circle cx="15" cy="6" r="1.4"></circle>
                    <circle cx="9" cy="12" r="1.4"></circle>
                    <circle cx="15" cy="12" r="1.4"></circle>
                    <circle cx="9" cy="18" r="1.4"></circle>
                    <circle cx="15" cy="18" r="1.4"></circle></svg
                ></span>`
              : nothing
          }
          <button
            class="mark"
            type="button"
            role="checkbox"
            aria-checked=${task.done ? 'true' : 'false'}
            aria-label=${status}
            ?disabled=${this.readOnly}
            @click=${() => this.toggleTask(task)}
          >
            ${this.renderMark(task)}
          </button>
          ${
            icon
              ? this.readOnly
                ? html`<span class="task-icon">${renderTaskIcon(icon)}</span>`
                : html`<button
                    class="task-icon"
                    type="button"
                    aria-label=${this.msg.t('changeIconFor', task.label)}
                    aria-haspopup="dialog"
                    aria-expanded=${this.iconPickerId === id ? 'true' : 'false'}
                    @click=${() => this.openIconPicker(task, '.task-icon')}
                  >
                    ${renderTaskIcon(icon)}
                  </button>`
              : nothing
          }
          <div class="body">
            ${
              this.editingId === id
                ? html`<div
                    class="editor"
                    @pointerdown=${keepFromRow}
                    @focusout=${(event: FocusEvent) => this.handleEditorFocusOut(event, task)}
                    @keydown=${(event: KeyboardEvent) => this.handleEditorKey(event, task)}
                  >
                    <input class="label-input" type="text" aria-label=${this.msg.t('nameOf', task.label)} .value=${task.label} />
                    <textarea
                      class="note-input"
                      aria-label=${this.msg.t('noteFor', task.label)}
                      rows=${Math.max(2, (task.note ?? '').split('\n').length)}
                      placeholder=${this.msg.t('notePlaceholder')}
                      .value=${task.note ?? ''}
                    ></textarea>
                  </div>`
                : html`<span class="label" @click=${() => this.toggleNote(task)}
                      ><span class="label-text"
                        >${task.label}${
                          task.done
                            ? html`<svg class="strike" part="strike" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
                                <path d=${STRIKE} vector-effect="non-scaling-stroke"></path>
                              </svg>`
                            : nothing
                        }</span
                      ></span
                    >
                    ${
                      task.note
                        ? html`<p class=${classMap({ note: true, full: expanded })} @click=${() => this.toggleNote(task)}>
                            <span class="note-text">${expanded ? task.note : task.note.split('\n')[0]}</span>
                          </p>`
                        : nothing
                    }`
            }
          </div>
          ${task.due ? html`<span class=${classMap({ due: true, urgent: !!task.urgent && !closed })}>${task.due}</span>` : nothing}
          ${
            this.readOnly
              ? nothing
              : html`<button
                  class=${classMap({ more: true, open: this.menuId === id })}
                  part="menu-button"
                  type="button"
                  aria-label=${this.msg.t('actionsFor', task.label)}
                  aria-haspopup="menu"
                  aria-expanded=${this.menuId === id ? 'true' : 'false'}
                  @click=${() => this.openMenu(task, false)}
                  @keydown=${(event: KeyboardEvent) => {
                    if (event.key !== 'ArrowDown') return
                    event.preventDefault()
                    this.openMenu(task, true)
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="5.5" cy="12" r="1.5"></circle>
                    <circle cx="12" cy="12" r="1.5"></circle>
                    <circle cx="18.5" cy="12" r="1.5"></circle>
                  </svg>
                </button>`
          }
        </div>
        ${this.menuId === id ? this.renderMenu(task) : nothing} ${this.iconPickerId === id ? this.renderIconPopover(task) : nothing}
      </div>
    `
  }

  private renderMenu(task: TodoTask) {
    const item = (action: MenuAction, label: string, key: string, path: string, classes: Record<string, boolean> = {}) => html`
      <button
        class=${classMap({ 'menu-item': true, ...classes })}
        type="button"
        role="menuitem"
        @mouseenter=${() => (this.submenu = undefined)}
        @click=${() => this.runMenu(task, action)}
      >
        <svg part="menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>
        <span class="menu-label">${label}</span>
        ${key ? html`<kbd>${key}</kbd>` : nothing}
      </button>
    `
    const trigger = (name: Submenu, label: string, index: number | undefined) => html`
      <button
        class=${classMap({ 'menu-item': true, 'has-submenu': true, open: this.submenu === name })}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded=${this.submenu === name ? 'true' : 'false'}
        data-submenu=${name}
        @mouseenter=${() => this.openSubmenu(name, false)}
        @click=${() => this.openSubmenu(name, true)}
      >
        <span
          class=${classMap({
            'menu-swatch': true,
            'highlight-swatch': name === 'highlight',
            'pen-swatch': name === 'ink',
            highlighted: name === 'highlight' && !!index,
            inked: name === 'ink' && !!index,
            none: name === 'highlight' && !index,
            default: name === 'ink' && !index,
          })}
          style=${styleMap(name === 'ink' ? colorStyle(index, undefined) : colorStyle(undefined, index))}
          aria-hidden="true"
        ></span>
        <span class="menu-label">${label}</span>
        <svg class="chevron" part="menu-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>
      </button>
    `
    return html`
      <div
        class="menu"
        role="menu"
        aria-label=${this.msg.t('actionsFor', task.label)}
        @pointerdown=${keepFromRow}
        @keydown=${(event: KeyboardEvent) => this.handleMenuKey(event, task)}
      >
        ${item('edit', this.msg.t('editTask'), 'F2', 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4')}
        ${item('icon', this.iconOf(task) ? this.msg.t('changeIcon') : this.msg.t('addIcon'), 'I', 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z')}
        ${trigger('highlight', this.msg.t('highlight'), this.colorOf('highlight', task.highlight))}
        ${trigger('ink', this.msg.t('textColour'), this.colorOf('ink', task.ink))}
        ${item('drop', task.dropped ? this.msg.t('undoWontDo') : this.msg.t('wontDo'), 'X', 'M6.5 6.5l11 11M17.5 6.5l-11 11')}
        ${item('archive', this.msg.t('archive'), 'E', 'M3.5 4.5h17v4h-17zM5 8.5v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-10M10 12.5h4', { separated: true })}
        ${item(
          'delete',
          this.msg.t('delete'),
          this.msg.t('deleteKey'),
          'M3.5 6.5h17M9 6.5v-2a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5.5 6.5l1 13A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-13',
          {
            danger: true,
          },
        )}
        ${this.submenu ? this.renderSubmenu(task, this.submenu) : nothing}
      </div>
    `
  }

  private renderSubmenu(task: TodoTask, name: Submenu) {
    const choose = (patch: Partial<TodoTask>) => {
      this.patchTask(task, patch)
    }
    const radio = (checked: boolean) => (checked ? 'true' : 'false')
    const currentHighlight = this.colorOf('highlight', task.highlight)
    const currentInk = this.colorOf('ink', task.ink)
    const swatches =
      name === 'highlight'
        ? [
            html`<button
              class="highlight-swatch none"
              type="button"
              role="menuitemradio"
              aria-checked=${radio(!currentHighlight)}
              aria-label=${this.msg.t('noHighlight')}
              title=${this.msg.t('none')}
              @click=${() => choose({ highlight: undefined })}
            ></button>`,
            ...this.colorsOf('highlight').map(
              ({ name }, position) =>
                html`<button
                  class="highlight-swatch highlighted"
                  style=${styleMap(colorStyle(undefined, position + 1))}
                  type="button"
                  role="menuitemradio"
                  aria-checked=${radio(currentHighlight === position + 1)}
                  aria-label=${name}
                  title=${name}
                  @click=${() => choose({ highlight: position + 1 })}
                >
                  <span aria-hidden="true">Aa</span>
                </button>`,
            ),
          ]
        : [
            html`<button
              class="pen-swatch default"
              type="button"
              role="menuitemradio"
              aria-checked=${radio(!currentInk)}
              aria-label=${this.msg.t('defaultTextColour')}
              title=${this.msg.t('default')}
              @click=${() => choose({ ink: undefined })}
            ></button>`,
            ...this.colorsOf('ink').map(
              ({ name }, position) =>
                html`<button
                  class="pen-swatch inked"
                  style=${styleMap(colorStyle(position + 1, undefined))}
                  type="button"
                  role="menuitemradio"
                  aria-checked=${radio(currentInk === position + 1)}
                  aria-label=${this.msg.t('penText', name)}
                  title=${name}
                  @click=${() => choose({ ink: position + 1 })}
                ></button>`,
            ),
          ]
    return html`<div
      class=${`submenu submenu-${name}`}
      role="menu"
      aria-label=${name === 'highlight' ? this.msg.t('highlight') : this.msg.t('textColour')}
      @keydown=${this.handleSubmenuKey}
      @mouseenter=${() => (this.submenu = name)}
    >
      ${swatches}
    </div>`
  }

  private renderIconPopover(task: TodoTask) {
    const pick = (icon: TaskIconName | undefined) => {
      this.patchTask(task, { icon })
      this.closeIconPicker({ ...task, icon })
    }
    const current = this.iconOf(task)
    return html`
      <div
        class=${classMap({ 'icon-popover': true, inked: !!this.colorOf('ink', task.ink) })}
        style=${styleMap(colorStyle(this.colorOf('ink', task.ink), undefined))}
        role="dialog"
        aria-label=${this.msg.t('iconFor', task.label)}
        @pointerdown=${keepFromRow}
        @keydown=${(event: KeyboardEvent) => this.moveIconFocus(event, () => this.closeIconPicker(task))}
      >
        ${this.renderIconChooser(
          current,
          pick,
          html`<button
            class="no-icon"
            type="button"
            aria-label=${this.msg.t('noIcon')}
            title=${this.msg.t('noIcon')}
            aria-pressed=${current ? 'false' : 'true'}
            @click=${() => pick(undefined)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect class="no-icon-box" x="4" y="4" width="16" height="16" rx="4"></rect>
              <path d="M7 17L17 7"></path>
            </svg>
          </button>`,
        )}
      </div>
    `
  }

  /** The searchable, grouped icon grid of a task's icon popover. */
  private renderIconChooser(current: TaskIconName | undefined, pick: (icon: TaskIconName) => void, extras: TemplateResult) {
    const query = this.iconQuery.trim().toLowerCase()
    const matches = (icon: (typeof taskIconCatalog)[number]) =>
      !query || icon.name.includes(query) || icon.title.toLowerCase().includes(query) || icon.keywords.some((keyword) => keyword.startsWith(query))
    const groups = iconGroups.map((group) => ({ ...group, icons: group.icons.filter(matches) })).filter((group) => group.icons.length > 0)
    const names = groups.flatMap((group) => group.icons.map((icon) => icon.name))
    const focusable = current && names.includes(current) ? current : names[0]
    return html`
      <div class="icon-tools">
        <input
          class="icon-search"
          type="search"
          aria-label=${this.msg.t('searchIcons')}
          placeholder=${this.msg.t('searchIconsPlaceholder', taskIconCatalog.length)}
          .value=${this.iconQuery}
          @input=${(event: Event) => (this.iconQuery = (event.target as HTMLInputElement).value)}
        />
        ${extras}
      </div>
      <div class="icon-picker">
        ${groups.map(
          (group) => html`
            <div class="icon-group" role="group" aria-label=${this.msg.t('iconCategory', group.category)}>
              <span class="icon-group-label" aria-hidden="true">${this.msg.t('iconCategory', group.category)}</span>
              <div class="icon-grid">
                ${group.icons.map(
                  ({ name, title }) =>
                    html`<button
                      class="icon-option"
                      type="button"
                      aria-label=${title}
                      title=${title}
                      aria-pressed=${name === current ? 'true' : 'false'}
                      tabindex=${name === focusable ? 0 : -1}
                      @click=${() => pick(name)}
                    >
                      ${renderTaskIcon(name)}
                    </button>`,
                )}
              </div>
            </div>
          `,
        )}
        ${groups.length === 0 ? html`<p class="hint">${this.msg.t('noIconMatches', this.iconQuery)}</p>` : nothing}
      </div>
    `
  }

  /** @internal */
  protected colorsOf(group: Submenu): readonly NamedColor[] {
    return group === 'ink'
      ? colorList(
          this.pens,
          defaultTodoPens,
          (position) => this.msg.t('defaultPen', position),
          (position) => this.msg.t('penN', position),
        )
      : colorList(
          this.highlights,
          defaultTodoHighlights,
          (position) => this.msg.t('defaultHighlight', position),
          (position) => this.msg.t('highlighterN', position),
        )
  }

  /** A task's pen or highlighter position, or `undefined` when it has none or the current list is shorter. */
  private colorOf(group: Submenu, value: unknown): number | undefined {
    const index = todoColorIndex(value, group === 'ink' ? todoPens : todoHighlights)
    return index && index <= this.colorsOf(group).length ? index : undefined
  }

  /**
   * `--_pen-<n>` and `--_highlight-<n>` for every colour of the lists, set on the container, so a new list recolours
   * every task in place. A position the list does not have stays unset.
   *
   * @internal
   */
  protected colorVars(): Record<string, string> {
    const vars: Record<string, string> = {}
    this.colorsOf('ink').forEach(({ value }, position) => (vars[`--_pen-${position + 1}`] = value))
    this.colorsOf('highlight').forEach(({ value }, position) => (vars[`--_highlight-${position + 1}`] = value))
    return vars
  }

  private renderAdd() {
    return html`
      <form class="add" @submit=${this.addTask}>
        <svg class="add-icon" part="add-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>
        <input
          class="add-input"
          type="text"
          aria-label=${this.msg.t('newTask')}
          .value=${this.draft}
          placeholder=${this.placeholder || this.msg.t('addPlaceholder')}
          @input=${(event: Event) => (this.draft = (event.target as HTMLInputElement).value)}
        />
        <button class="add-button" type="submit" ?disabled=${!this.draft.trim()}>${this.msg.t('add')}</button>
      </form>
    `
  }

  private renderArchive() {
    const archived = this.tasks.filter((task) => task.archived)
    if (archived.length === 0) return nothing
    return html`
      <div class="archive">
        <button
          class="archive-toggle"
          type="button"
          aria-expanded=${this.showArchived ? 'true' : 'false'}
          @click=${() => (this.showArchived = !this.showArchived)}
        >
          <svg part="archive-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3.5 4.5h17v4h-17zM5 8.5v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-10M10 12.5h4"></path>
          </svg>
          <span>${this.msg.t('archivedCount', archived.length)}</span>
          <svg class="chevron" part="archive-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>
        </button>
        ${
          this.showArchived
            ? html`<ul class="archived">
                ${archived.map(
                  (task) => html`
                    <li class="archived-task">
                      <span class="archived-label">${task.label}</span>
                      ${
                        this.readOnly
                          ? nothing
                          : html`<button
                                class="text-button"
                                type="button"
                                aria-label=${this.msg.t('restoreTask', task.label)}
                                @click=${() => this.restoreTask(task)}
                              >
                                ${this.msg.t('restore')}
                              </button>
                              <button
                                class="text-button danger"
                                type="button"
                                aria-label=${this.msg.t('deleteTask', task.label)}
                                @click=${() => this.removeTask(task)}
                              >
                                ${this.msg.t('delete')}
                              </button>`
                      }
                    </li>
                  `,
                )}
              </ul>`
            : nothing
        }
      </div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-todo-list': TodoList
  }
}
