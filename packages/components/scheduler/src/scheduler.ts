import { LitElement, html, isServer, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit'
import { state } from 'lit/decorators.js'
import { styleMap } from 'lit/directives/style-map.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { firstDayOfWeek, formatList, resolveLocale } from '@c2n/core/locale-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
// Registers `c2-button-group` and `c2-button`, the view switch.
import '@c2n/button-group'
import {
  MINUTES_PER_DAY,
  addMonths,
  assignLanes,
  columnAt,
  dayIso,
  firstFree,
  fractionOf,
  fromMinutes,
  isWholeDays,
  localeWeekend,
  minutesAt,
  nowIn,
  parseClock,
  parseClockRange,
  snapMinutes,
  startOfDay,
  toMinutes,
  viewColumns,
  viewRange,
  weekdayOf,
  type SchedulerColumn,
  type SchedulerRange,
  type SchedulerView,
} from './scheduler-model.js'
import { schedulerMessages } from './messages.js'
import styles from './scheduler.scss?inline'

export type { SchedulerView } from './scheduler-model.js'
export { schedulerMessages } from './messages.js'

/** A row of the scheduler: a person, a room, a machine. */
export interface SchedulerResource {
  id: string
  label: string
  /** Resources sharing a group sit together under a collapsible group row. */
  group?: string
  /** A second line under the label ("Product designer", "8 seats"). */
  description?: string
  /** Image URL for the avatar; without one the avatar shows the label's initials. */
  avatar?: string
  /** Colour of the avatar and of the resource's bars that have no colour of their own. */
  color?: string
}

/** A booking: a bar on its resource's row from `start` to `end`. */
export interface SchedulerEvent {
  id: string
  /** The `id` of the resource the booking belongs to. */
  resource: string
  /** Wall-clock start, `YYYY-MM-DDTHH:mm` (or `YYYY-MM-DD` for midnight), read in `time-zone`. */
  start: string
  /** Wall-clock end, same shape, after `start`. */
  end: string
  title: string
  description?: string
  /** Bar colour, any CSS colour. Defaults to the resource's colour, then `--c2-scheduler__event--color`. */
  color?: string
  /** Keeps the bar in place when the scheduler is `editable`. */
  readonly?: boolean
  /** Draws the bar hatched, for a request still to approve, and adds "pending" to its name. */
  pending?: boolean
}

/** A stretch of time shaded under the bars: a public holiday, a shutdown, one resource's non-working days. */
export interface SchedulerBand {
  /** Wall-clock start, `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`. */
  start: string
  /** Wall-clock end, same shape, after `start`. */
  end: string
  /** Read with the slots it covers; a band across every row also shows it as the header's tooltip. */
  label?: string
  /** Shade, any CSS colour. Defaults to `--c2-scheduler__band--color`. */
  color?: string
  /** The `id` of the one resource the band shades; every row when absent. */
  resource?: string
}

/** What {@link Scheduler.renderSummary} is called with, once per column. */
export interface SchedulerSummaryContext {
  /** Start of the column, `YYYY-MM-DDTHH:mm`. */
  start: string
  /** End of the column, `YYYY-MM-DDTHH:mm`. */
  end: string
  /** The column's position, from 0. */
  index: number
  /** The events over the column, on any resource. */
  events: SchedulerEvent[]
  /** Every resource. */
  resources: SchedulerResource[]
}

/** Draws one cell of the summary row: anything Lit renders. */
export type SchedulerSummaryRenderer = (context: SchedulerSummaryContext) => unknown

/** A proposed meeting: a block across every row that the user drags to a time when the attendees are free. */
export interface SchedulerProposal {
  /** Wall-clock start, `YYYY-MM-DDTHH:mm`. */
  start: string
  /** Wall-clock end, same shape, after `start`. */
  end: string
  /** Shown in the block and read first in its name. Defaults to "Proposed time" in the scheduler's language. */
  title?: string /** Shows the proposal without letting the user move it. */
  readonly?: boolean
}

/** What {@link Scheduler.renderProposal} is called with. */
export interface SchedulerProposalContext {
  /** Start of the proposal, `YYYY-MM-DDTHH:mm`. */
  start: string
  /** End of the proposal, `YYYY-MM-DDTHH:mm`. */
  end: string
  title: string
  /** The resources with a booking over the proposal. */
  busy: SchedulerResource[]
  /** The resources with only `pending` bookings over the proposal. */
  tentative: SchedulerResource[]
  /** Every resource. */
  resources: SchedulerResource[]
}

/** Draws the content of the proposal block in the header: anything Lit renders. */
export type SchedulerProposalRenderer = (context: SchedulerProposalContext) => unknown

export interface SchedulerProposalChangeDetail {
  /** New start, `YYYY-MM-DDTHH:mm`. */
  start: string
  /** New end, `YYYY-MM-DDTHH:mm`. */
  end: string
  /** The `id`s of the resources with a booking over the new time. */
  busy: string[]
  /** The `id`s of the resources with only `pending` bookings over it. */
  tentative: string[]
}

export interface SchedulerRangeSelectDetail {
  /** The `id` of the resource. */
  resource: string
  /** `YYYY-MM-DDTHH:mm`. */
  start: string
  /** `YYYY-MM-DDTHH:mm`. */
  end: string
}

export interface SchedulerEventChangeDetail {
  /** The entry from `events`, unchanged. */
  event: SchedulerEvent
  /** New start, `YYYY-MM-DDTHH:mm`. */
  start: string
  /** New end, `YYYY-MM-DDTHH:mm`. */
  end: string
  /** New resource `id` (the same one when only the time changed). */
  resource: string
}

export interface SchedulerEventClickDetail {
  event: SchedulerEvent
}

export interface SchedulerRangeChangeDetail {
  /** The `date` now shown, `YYYY-MM-DD`. */
  date: string
  view: SchedulerView
  /** First day shown, `YYYY-MM-DD`. */
  start: string
  /** Last day shown, `YYYY-MM-DD`. */
  end: string
}

/** Events fired by {@link Scheduler}, keyed for `addEventListener`. */
export interface SchedulerEventMap {
  'range-select': CustomEvent<SchedulerRangeSelectDetail>
  'event-change': CustomEvent<SchedulerEventChangeDetail>
  'event-click': CustomEvent<SchedulerEventClickDetail>
  'date-change': CustomEvent<SchedulerRangeChangeDetail>
  'view-change': CustomEvent<SchedulerRangeChangeDetail>
  'proposal-change': CustomEvent<SchedulerProposalChangeDetail>
}

export interface Scheduler {
  addEventListener: TypedAddEventListener<Scheduler, SchedulerEventMap>
  removeEventListener: TypedRemoveEventListener<Scheduler, SchedulerEventMap>
}

/** An event with its times as minutes. */
interface Booking {
  event: SchedulerEvent
  start: number
  end: number
}

/** An event placed on the grid. */
interface Placed {
  event: SchedulerEvent
  start: number
  end: number
  lane: number
}

/** A row as drawn: a group header or a resource with its placed bars. */
type Row =
  | { kind: 'group'; group: string; count: number; collapsed: boolean }
  | { kind: 'resource'; resource: SchedulerResource; placed: Placed[]; lanes: number }

/** A pointer gesture: a click until it moves past the threshold, then a drag. */
interface Gesture {
  mode: 'move' | 'resize-start' | 'resize-end' | 'create'
  pointerId: number
  x: number
  /** The time under the pointer when it went down. */
  origin: number
  resource: string
  placed?: Placed
  started: boolean
  cancelled: boolean
  /** The element the pointer is measured against: the lane it went down on, or the header for the proposal. */
  track: HTMLElement
}

/** Where a drag would put a bar, or the range a drag on empty time covers. */
interface Preview {
  event?: SchedulerEvent
  resource: string
  start: number
  end: number
}

const DRAG_THRESHOLD = 4

// Stands for the proposal in a gesture and its preview, which are otherwise those of a bar.
const PROPOSAL = { resource: '' } as SchedulerEvent

/** `Intl.DateTimeFormat` is costly to build and a render asks for the same few dozens of times: one per locale and options. */
const formatters = new Map<string, Intl.DateTimeFormat>()
function dateFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  let format = formatters.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options)
    formatters.set(key, format)
  }
  return format
}
const VIEWS: SchedulerView[] = ['day', 'week', 'month']

function initials(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean)
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? '').slice(0, 2)).toUpperCase()
}

/** Restricts a colour to a CSS colour value: anything with `;`, braces or `url(` is dropped. */
function safeColor(value: string | undefined): string | null {
  return typeof value === 'string' && value && !/[;{}]|url\(/i.test(value) ? value : null
}

/**
 * A resource timeline: people, rooms or machines down the side, time across the top, each booking a bar on its
 * resource's row (the resource view of FullCalendar or Google Calendar's room view).
 *
 * `resources` lists the rows (`{ id, label, group?, description?, avatar?, color? }`); resources sharing a `group`
 * sit under a group row that collapses. `events` lists the bookings (`{ id, resource, start, end, title, color?,
 * readonly? }`) with wall-clock `YYYY-MM-DDTHH:mm` times. Bookings that overlap on one resource stack in lanes and
 * the row grows to fit them.
 *
 * `view` is `day` (one column per `slot-minutes`), `week` or `month` (one column per day) around `date`
 * (`YYYY-MM-DD`, today when empty). `day-start` and `day-end` bound the hours drawn, and `scroll-time` is where the
 * day view opens. In the day view the hours outside `working-hours` are shaded; every view shades the locale's
 * weekend. A line marks the current time in `time-zone`, under the bars. The header holds the range, previous /
 * Today / next buttons and a Day | Week | Month switch; they set `date` and `view` and fire `date-change` and
 * `view-change`. `hide-header` drops it for an app that drives the range from its own toolbar.
 *
 * With `editable` the user arranges bookings, and the scheduler reports what they asked for; it never changes
 * `events` itself, the app does:
 * - Dragging across empty time fires `range-select` with `{ resource, start, end }`, snapped to `snap-minutes`; a
 *   click selects the column under the pointer.
 * - Dragging a bar moves it in time and to another row; dragging either edge resizes it. Both fire `event-change`
 *   with `{ event, start, end, resource }`. A preview follows the pointer, and Escape cancels.
 * - `readonly` bookings stay in place. `event-click` fires on any bar.
 *
 * For an absence calendar, a `pending` event is drawn hatched, `bands` shade holidays or one resource's days off
 * under the bars, and `renderSummary` draws a row under the grid with one cell per column ("2 out", a coverage
 * warning), headed by `summary-heading`.
 *
 * For finding a meeting time, the attendees are the resources and their bookings the events (`pending` ones read as
 * tentative). `proposal` (`{ start, end, title? }`) draws the proposed meeting as a block in the header and a column
 * across every row: the column is red on the rows of the attendees busy then and amber on those only tentative, and
 * the block takes the worst of them. Dragging the block (or its column, unless `editable`) moves it within the range
 * shown, its edges resize it, and on the keyboard Left/Right move it by `snap-minutes` and Shift+Left/Right change its
 * end. Each fires `proposal-change` with `{ start, end, busy, tentative }`, checked against `events` on drop; the app
 * sets `proposal`. A `readonly` proposal stays in place.
 * `findFreeTime(minutes)` returns the first time everyone is free in the range shown, and `renderProposal` draws the
 * block's content.
 *
 * The grid is one Tab stop holding a slot cursor. The arrow keys move it over every slot of a row, booked or free,
 * Up/Down to the same slot of the next row, Home/End to the first and last slot; a booked slot is read with its
 * bookings. Enter (or Space) on a booked slot focuses its first bar; on a free slot, with `editable`, it fires
 * `range-select` for that slot. On a bar, with `editable`, Left/Right move it by `snap-minutes`, Shift+Left/Right
 * change its end and Alt+Up/Down move it to the previous or next resource; Up/Down go to the next row, and Escape goes
 * back to the slot cursor where Enter left it. Each bar is named by its title, resource and time, and moves are
 * announced.
 *
 * @tag c2-scheduler
 *
 * @event {CustomEvent<SchedulerRangeSelectDetail>} range-select - With `editable`, a range of empty time was picked by dragging, clicking or Enter. `detail`: `{ resource, start, end }`.
 * @event {CustomEvent<SchedulerEventChangeDetail>} event-change - With `editable`, a bar was moved or resized. `detail`: `{ event, start, end, resource }`; apply it to `events`.
 * @event {CustomEvent<SchedulerEventClickDetail>} event-click - A bar was clicked or activated with Enter or Space. `detail`: `{ event }`.
 * @event {CustomEvent<SchedulerRangeChangeDetail>} date-change - The header changed the range shown. `detail`: `{ date, view, start, end }`.
 * @event {CustomEvent<SchedulerRangeChangeDetail>} view-change - The view switch changed the view. `detail`: `{ date, view, start, end }`.
 * @event {CustomEvent<SchedulerProposalChangeDetail>} proposal-change - The proposal was moved or resized. `detail`: `{ start, end, busy, tentative }`, with the `id`s of the resources busy or tentative then; apply it to `proposal`.
 *
 * @csspart header - The header with the range, navigation and view switch.
 * @csspart navigation - The group of the previous, today and next buttons in the header. Hide the three with `::part(navigation) { display: none }`.
 * @csspart previous-button - The button that pages back. Hide it with `::part(previous-button) { display: none }`.
 * @csspart today-button - The button that returns to today. Hide it with `::part(today-button) { display: none }`.
 * @csspart next-button - The button that pages forward. Hide it with `::part(next-button) { display: none }`.
 * @csspart views - The day, week and month switch in the header. Hide it with `::part(views) { display: none }`.
 * @csspart grid - The scrolling grid of resources and time.
 * @csspart group-toggle - The button of a resource group's row: its chevron, name and count.
 * @csspart group-icon - The chevron of a group's button. Hide it with `::part(group-icon) { display: none }`.
 * @csspart event - Each booking bar.
 * @csspart summary - The summary row drawn by `renderSummary`.
 * @csspart summary-cell - Each cell of the summary row.
 * @csspart proposal - The proposed meeting's block in the header, which the user drags.
 * @csspart proposal-column - The proposed meeting's column on each resource row.
 *
 * @cssproperty {color} [--c2-scheduler--background-color=#ffffff] - Background of the scheduler and its sticky column.
 * @cssproperty {color} [--c2-scheduler--color=#18181b] - Text colour.
 * @cssproperty {border} [--c2-scheduler--border=1px solid #e4e4e7] - Outer border.
 * @cssproperty {pixel} [--c2-scheduler--border-radius=8px] - Outer corner radius.
 * @cssproperty {length} [--c2-scheduler--max-height=none] - Height past which the grid scrolls, with sticky headers.
 * @cssproperty {length} [--c2-scheduler__header--padding=10px 12px] - Padding of the header.
 * @cssproperty {length} [--c2-scheduler__header--font-size=15px] - Font size of the range label.
 * @cssproperty {pixel} [--c2-scheduler__navigation--border-radius=6px] - Corner radius of the previous, Today and next buttons.
 * @cssproperty {color} [--c2-scheduler__navigation__hover--background-color=#f4f4f5] - Background of those buttons on hover.
 * @cssproperty {color} [--c2-scheduler__line--color=#e4e4e7] - Grid lines and row separators.
 * @cssproperty {color} [--c2-scheduler__muted--color=#71717a] - Scale labels, descriptions and group rows.
 * @cssproperty {length} [--c2-scheduler__resource--width=180px] - Width of the resource column.
 * @cssproperty {length} [--c2-scheduler__row--height=52px] - Least height of a resource row.
 * @cssproperty {length} [--c2-scheduler__lane--height=24px] - Height of each lane when bookings overlap.
 * @cssproperty {length} [--c2-scheduler__slot--width=88px] - Least width of a column in the day view.
 * @cssproperty {length} [--c2-scheduler__day--width=120px] - Least width of a day in the week view.
 * @cssproperty {length} [--c2-scheduler__month-day--width=44px] - Least width of a day in the month view.
 * @cssproperty {color} [--c2-scheduler__group--background-color=#fafafa] - Background of group rows.
 * @cssproperty {color} [--c2-scheduler__off--color=color-mix(in srgb, currentColor 7%, transparent)] - Stripes over non-working hours and the weekend.
 * @cssproperty {color} [--c2-scheduler__today--color=rgb(2, 101, 220)] - Today's header label.
 * @cssproperty {color} [--c2-scheduler__now--color=#dc2626] - The current-time line.
 * @cssproperty {color} [--c2-scheduler__band--color=color-mix(in srgb, currentColor 8%, transparent)] - Shade of `bands` without a colour of their own.
 * @cssproperty {color} [--c2-scheduler__event__pending--stripe-color=color-mix(in srgb, currentColor 16%, transparent)] - Hatching over `pending` bars.
 * @cssproperty {color} [--c2-scheduler__summary--background-color=#fafafa] - Background of the summary row.
 * @cssproperty {color} [--c2-scheduler__proposal--color=#16a34a] - The proposal where every attendee is free.
 * @cssproperty {color} [--c2-scheduler__proposal__tentative--color=#d97706] - The proposal on the rows of tentative attendees, and its block when no one is busy.
 * @cssproperty {color} [--c2-scheduler__proposal__busy--color=#dc2626] - The proposal on the rows of busy attendees, and its block when anyone is.
 * @cssproperty {color} [--c2-scheduler__event--color=rgb(2, 101, 220)] - Bar colour when neither the booking nor its resource has one.
 * @cssproperty {color} [--c2-scheduler__event--text-color=#18181b] - Text on bars.
 * @cssproperty {pixel} [--c2-scheduler__event--border-radius=6px] - Corner radius of bars.
 * @cssproperty {length} [--c2-scheduler__event--font-size=12px] - Font size of bars.
 * @cssproperty {length} [--c2-scheduler__avatar--size=28px] - Size of resource avatars.
 * @cssproperty {color} [--c2-scheduler__avatar--color=#ffffff] - Initials on an avatar drawn in the default event colour (a resource with its own `color` keeps white).
 * @cssproperty {outline} [--c2-scheduler__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Focus ring of bars, the slot cursor and buttons.
 */
@customElement('c2-scheduler')
export class Scheduler extends LitElement {
  static override styles = unsafeCSS(styles)

  /** The rows: `{ id, label, group?, description?, avatar?, color? }`. Accepts a JSON string as an attribute. */
  @property({ converter: jsonPropertyConverter }) resources: SchedulerResource[] = []
  /** The bookings: `{ id, resource, start, end, title, color?, readonly? }`. Accepts a JSON string as an attribute. */
  @property({ converter: jsonPropertyConverter }) events: SchedulerEvent[] = []
  /** A day of the range shown, `YYYY-MM-DD`. Defaults to today in `time-zone`. */
  @property({ reflect: true }) date = ''
  /** `day`, `week` or `month`. */
  @property({ reflect: true }) view: SchedulerView = 'day'
  /** First hour drawn each day, `HH:mm`. */
  @property({ attribute: 'day-start' }) dayStart = '00:00'
  /** Last hour drawn each day, `HH:mm` (`24:00` for midnight). */
  @property({ attribute: 'day-end' }) dayEnd = '24:00'
  /** Where the day view scrolls to when it is first drawn, `HH:mm`. */
  @property({ attribute: 'scroll-time' }) scrollTime = '08:00'
  /** Minutes per column in the day view; also the slot the keyboard cursor and a click select. */
  @property({ type: Number, attribute: 'slot-minutes' }) slotMinutes = 60
  /** Step, in minutes, that drags and keyboard moves snap to. */
  @property({ type: Number, attribute: 'snap-minutes' }) snapMinutes = 15
  /** Working hours, `HH:mm-HH:mm`; the day view shades the hours outside them. Empty shades none. */
  @property({ attribute: 'working-hours' }) workingHours = '09:00-18:00'
  /** IANA time zone the current-time line and Today follow, e.g. `Europe/Paris`. Empty means the browser's own. */
  @property({ attribute: 'time-zone' }) timeZone = ''
  /** Lets the user create, move and resize bookings; see `range-select` and `event-change`. */
  @property({ type: Boolean }) editable = false
  /** Shaded stretches under the bars: `{ start, end, label?, color?, resource? }`. Accepts a JSON string as an attribute. */
  @property({ converter: jsonPropertyConverter }) bands: SchedulerBand[] = []
  /** Draws a summary row under the grid, called once per column with `{ start, end, index, events, resources }`. */
  @property({ attribute: false }) renderSummary?: SchedulerSummaryRenderer
  /** Header of the summary row. Defaults to "Summary" in the scheduler's language. */
  @property({ attribute: 'summary-heading' }) summaryHeading = ''
  /** A proposed meeting across every row, `{ start, end, title?, readonly? }`, checked against `events`. Accepts a JSON string as an attribute. */
  @property({ converter: jsonPropertyConverter }) proposal: SchedulerProposal | null = null
  /** Draws the content of the proposal block, called with `{ start, end, title, busy, tentative, resources }`. */
  @property({ attribute: false }) renderProposal?: SchedulerProposalRenderer
  /** Hides the header for an app that drives `date` and `view` from its own controls. */
  @property({ type: Boolean, attribute: 'hide-header' }) hideHeader = false
  /** Header of the resource column. Defaults to "Resources" in the scheduler's language. */
  @property({ attribute: 'resource-heading' }) resourceHeading = ''
  /** Accessible name of the grid. Defaults to "Schedule" in the scheduler's language. */
  @property() label = ''
  /** Language of dates and built-in text, e.g. `fr` or `en-GB`. Defaults to the nearest `lang`, else the browser's. */
  @property() locale = ''

  /** The wall clock now; unset until the first client render, so a server-rendered grid hydrates unchanged. */
  @state() private now?: number
  @state() private collapsed = new Set<string>()
  @state() private preview?: Preview
  /** The roving focus target: a row's slot cursor, or a bar. */
  @state() private cursor: { resource: string; column: number } | null = null
  @state() private focusedBar = ''
  @state() private cursorVisible = false
  @state() private announcement = ''

  private readonly msg = new LocalizeController(this, schedulerMessages, () => this.locale)
  private clock?: ReturnType<typeof setInterval>
  private gesture?: Gesture
  private suppressClick = false
  /** A bar to focus once the app has applied a keyboard move; dropped as soon as the user does anything else. */
  private refocus = ''
  /** The slot the cursor goes back to when Escape leaves a bar reached with Enter. */
  private barReturn: { resource: string; column: number } | null = null
  /** The range and columns of the last render, which the pointer and keyboard handlers work in. */
  private layout: { range: SchedulerRange; columns: SchedulerColumn[]; rows: Row[] } | null = null
  private scrolledFor = ''
  /** Waits for the scroller to get a size when `scroll-time` was asked for before the grid had any layout. */
  private scrollRetry?: ResizeObserver
  /** The `scroll-time` key the retry is waiting for; an update asking for the same one leaves it in place. */
  private scrollRetryKey = ''
  /** `bands` parsed once per array assigned. */
  private parsedBands?: { source: unknown; list: { start: number; end: number; label?: string; color: string | null; resource?: string }[] }

  override connectedCallback() {
    super.connectedCallback()
    this.clock = setInterval(() => (this.now = nowIn(this.timeZone)), 30_000)
    // A retry for `scroll-time` dropped on disconnect resumes now, not at the next clock tick.
    if (this.hasUpdated && this.scrolledFor !== this.scrollKey) this.requestUpdate()
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    clearInterval(this.clock)
    this.endGesture()
    this.clearRefocus()
    this.stopScrollRetry()
  }

  protected override firstUpdated() {
    this.now = nowIn(this.timeZone)
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    const moved = changed.has('events') || changed.has('resources') || changed.has('date') || changed.has('view') || changed.has('proposal')
    if ((moved || changed.has('editable')) && this.gesture) {
      this.endGesture()
    }
    if (changed.has('timeZone') && this.hasUpdated) this.now = nowIn(this.timeZone)
  }

  protected override updated(changed: PropertyValues<this>) {
    const key = this.scrollKey
    if (this.scrolledFor !== key) {
      // A retry already waiting for this key is kept and watches the grid as drawn now: it scrolls once a target gets
      // its size (a newly observed element reports at once), so this update forces no layout read of its own.
      if (this.scrollRetry && this.scrollRetryKey === key) this.observeScrollTargets()
      else if (this.scrollToTime()) {
        this.scrolledFor = key
        this.stopScrollRetry()
      } else {
        this.stopScrollRetry()
        this.retryScroll(key)
      }
    }
    if (changed.has('events') && this.refocus) {
      const id = this.refocus
      this.clearRefocus()
      // Only while focus is still with the scheduler (or was dropped with the re-rendered bar): never take it back
      // from wherever the user has gone since.
      const active = this.ownerDocument.activeElement
      const inner = this.shadowRoot?.activeElement
      const dropped = !active || active === this.ownerDocument.body
      if (dropped || (active === this && (!inner || inner.classList.contains('event')))) this.focusBar(id)
    }
  }

  private get effectiveLocale(): string {
    return isServer ? resolveLocale(this.locale) : this.msg.locale
  }

  private get snap(): number {
    const snap = Math.round(Number(this.snapMinutes))
    return Number.isFinite(snap) && snap >= 1 ? Math.min(snap, MINUTES_PER_DAY) : 15
  }

  private get slotSize(): number {
    const slot = Math.round(Number(this.slotMinutes))
    return Number.isFinite(slot) && slot >= 5 ? Math.min(slot, MINUTES_PER_DAY) : 60
  }

  private get currentView(): SchedulerView {
    return VIEWS.includes(this.view) ? this.view : 'day'
  }

  /** Midnight of `date`, else of today (the server's or the client's clock until the first render). */
  private get anchorDay(): number {
    const parsed = toMinutes(this.date)
    return startOfDay(parsed ?? this.now ?? nowIn(this.timeZone))
  }

  private get hours(): [number, number] {
    const start = parseClock(this.dayStart) ?? 0
    const end = parseClock(this.dayEnd) ?? MINUTES_PER_DAY
    return end > start ? [start, end] : [0, MINUTES_PER_DAY]
  }

  // ------------------------------------------------------------------------------------------------- formatting

  private format(options: Intl.DateTimeFormatOptions, minutes: number): string {
    try {
      return dateFormat(this.effectiveLocale, { ...options, timeZone: 'UTC' }).format(new Date(minutes * 60_000))
    } catch {
      return fromMinutes(minutes)
    }
  }

  /** `2-digit` hours on a 24-hour clock (`09:00`), `numeric` on a 12-hour one (`9:00 AM`). */
  private get hourStyle(): '2-digit' | 'numeric' {
    try {
      // `hourCycle` (ES2020 Intl) is missing from the library's target typings.
      const cycle = (dateFormat(this.effectiveLocale, { hour: 'numeric' }).resolvedOptions() as { hourCycle?: string }).hourCycle
      return cycle === 'h11' || cycle === 'h12' ? 'numeric' : '2-digit'
    } catch {
      return '2-digit'
    }
  }

  private time(minutes: number): string {
    return this.format({ hour: this.hourStyle, minute: '2-digit' }, minutes)
  }

  /** A range as read aloud: "Monday 9:00 to 10:30", or with both days when it spans several. */
  private spoken(start: number, end: number): string {
    const sameDay = startOfDay(start) === startOfDay(end - 1)
    const day = (minutes: number) => this.format({ weekday: 'long', month: 'long', day: 'numeric' }, minutes)
    if (isWholeDays(start, end)) return sameDay ? day(start) : this.msg.t('range', day(start), day(end - 1))
    if (sameDay) return `${day(start)}, ${this.msg.t('range', this.time(start), this.time(end))}`
    return this.msg.t('range', `${day(start)} ${this.time(start)}`, `${day(end)} ${this.time(end)}`)
  }

  /** A bar's visible time: "09:00–10:30" in one day, "Mon 08:00 – Tue 14:00" across days, "Mon – Tue" for whole days. */
  private shown(start: number, end: number): { full: string; short: string } {
    if (isWholeDays(start, end)) {
      const last = startOfDay(end - 1)
      // From a week on, the same weekday comes twice.
      const day = (minutes: number) =>
        this.format(last - startOfDay(start) < 7 * MINUTES_PER_DAY ? { weekday: 'short' } : { day: 'numeric', month: 'short' }, minutes)
      const text = last === start ? day(start) : `${day(start)} – ${day(last)}`
      return { full: text, short: text }
    }
    if (startOfDay(start) === startOfDay(end - 1)) {
      const onHour = start % 60 === 0 && end % 60 === 0
      const hour = (minutes: number) => this.format({ hour: this.hourStyle }, minutes)
      const short = onHour ? `${hour(start)}–${hour(end)}` : `${this.time(start)}–${this.time(end)}`
      return { full: `${this.time(start)}–${this.time(end)}`, short }
    }
    const day = (minutes: number) => this.format({ weekday: 'short' }, minutes)
    const full = `${day(start)} ${this.time(start)} – ${day(end)} ${this.time(end)}`
    return { full, short: `${day(start)} – ${day(end)}` }
  }

  private rangeTitle(range: SchedulerRange): string {
    const view = this.currentView
    if (view === 'day') return this.format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, range.days[0])
    if (view === 'month') return this.format({ month: 'long', year: 'numeric' }, range.days[0])
    const format = dateFormat(this.effectiveLocale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    const formatRange = (format as Intl.DateTimeFormat & { formatRange?: (from: Date, to: Date) => string }).formatRange
    const [first, last] = [new Date(range.days[0] * 60_000), new Date(range.days[range.days.length - 1] * 60_000)]
    return formatRange ? formatRange.call(format, first, last) : `${format.format(first)} – ${format.format(last)}`
  }

  // ------------------------------------------------------------------------------------------------- model

  private validResources(): SchedulerResource[] {
    return (Array.isArray(this.resources) ? this.resources : []).filter((resource) => resource && typeof resource.id === 'string')
  }

  // The valid `events` of the resources listed, as minutes.
  private bookings(): Booking[] {
    const ids = new Set(this.validResources().map((resource) => resource.id))
    return (Array.isArray(this.events) ? this.events : [])
      .filter((event) => event && ids.has(event.resource))
      .map((event) => ({ event, start: toMinutes(event.start), end: toMinutes(event.end) }))
      .filter((item): item is Booking => item.start !== null && item.end !== null && item.end > item.start)
  }

  // `proposal` as minutes, with its title, or null when it is not a valid range.
  private get proposed(): { start: number; end: number; title: string; readonly: boolean } | null {
    const start = toMinutes(this.proposal?.start)
    const end = toMinutes(this.proposal?.end)
    if (start === null || end === null || end <= start) return null
    const title = this.proposal?.title
    return { start, end, title: typeof title === 'string' && title ? title : this.msg.t('proposal'), readonly: !!this.proposal?.readonly }
  }

  // Keeps a moved or resized proposal in the range shown, where it stays drawn and its block keeps the focus.
  private fit(start: number, end: number, move: boolean): [number, number] {
    const range = this.layout!.range
    if (!move) return [Math.max(range.start, start), Math.min(range.end, end)]
    const shift = start < range.start ? range.start - start : end > range.end ? range.end - end : 0
    return [start + shift, end + shift]
  }

  // The resources with a booking over a stretch of time, and those with only pending bookings over it.
  private availability(start: number, end: number): { busy: SchedulerResource[]; tentative: SchedulerResource[] } {
    const busy = new Set<string>()
    const tentative = new Set<string>()
    for (const item of this.bookings()) if (item.start < end && item.end > start) (item.event.pending ? tentative : busy).add(item.event.resource)
    const resources = this.validResources()
    return {
      busy: resources.filter((resource) => busy.has(resource.id)),
      tentative: resources.filter((resource) => !busy.has(resource.id) && tentative.has(resource.id)),
    }
  }

  // Who cannot come, as read in the proposal's name: "busy: Ana Ruiz, tentative: Ben Carter", else "everyone is free".
  private availabilityText({ busy, tentative }: { busy: SchedulerResource[]; tentative: SchedulerResource[] }): string {
    const locale = this.effectiveLocale
    const names = (list: SchedulerResource[]) =>
      formatList(
        locale,
        list.map((resource) => resource.label),
      )
    const parts = [busy.length ? this.msg.t('busy', names(busy)) : '', tentative.length ? this.msg.t('tentative', names(tentative)) : '']
    return formatList(locale, parts.filter(Boolean)) || this.msg.t('allFree')
  }

  /**
   * The first `{ start, end }` of `minutes` in the range shown, from `after` on, when no resource has a booking
   * (pending ones too), within `working-hours`, off the weekend and on the `snap-minutes` grid; else null.
   */
  findFreeTime(minutes: number, after?: string): { start: string; end: string } | null {
    const length = Math.round(Number(minutes))
    if (!(length > 0)) return null
    const [dayStart, dayEnd] = this.hours
    const range = viewRange(this.currentView, this.anchorDay, this.firstWeekday, dayStart, dayEnd)
    const [open, close] = parseClockRange(this.workingHours) ?? [dayStart, dayEnd]
    const weekend = localeWeekend(this.effectiveLocale)
    const windows = range.days
      .filter((day) => !weekend.includes(weekdayOf(day)))
      .map((day): [number, number] => [day + Math.max(dayStart, open), day + Math.min(dayEnd, close)])
    const busy = this.bookings().map((item): [number, number] => [item.start, item.end])
    const start = firstFree(windows, busy, length, toMinutes(after) ?? range.start, this.snap)
    return start === null ? null : { start: fromMinutes(start), end: fromMinutes(start + length) }
  }

  private computeRows(range: SchedulerRange): Row[] {
    const resources = this.validResources()
    const byResource = new Map<string, Placed[]>()
    for (const event of Array.isArray(this.events) ? this.events : []) {
      if (!event || typeof event.resource !== 'string') continue
      const start = toMinutes(event.start)
      const end = toMinutes(event.end)
      if (start === null || end === null || end <= start || end <= range.start || start >= range.end) continue
      // In a range of separate days (hours drawn only part of the day), a booking entirely in the hidden hours is not drawn.
      if (fractionOf(range, start) === fractionOf(range, end)) continue
      const list = byResource.get(event.resource) ?? []
      list.push({ event, start, end, lane: 0 })
      byResource.set(event.resource, list)
    }
    const resourceRow = (resource: SchedulerResource): Row => {
      const placed = (byResource.get(resource.id) ?? []).sort((a, b) => a.start - b.start || b.end - a.end)
      const { lanes, count } = assignLanes(placed.map((item) => ({ start: fractionOf(range, item.start), end: fractionOf(range, item.end) })))
      placed.forEach((item, index) => (item.lane = lanes[index]))
      return { kind: 'resource', resource, placed, lanes: count }
    }
    // Ungrouped resources first, then each group in the order it first appears.
    const rows: Row[] = resources.filter((resource) => !resource.group).map(resourceRow)
    const groups = new Map<string, SchedulerResource[]>()
    for (const resource of resources) if (resource.group) groups.set(resource.group, [...(groups.get(resource.group) ?? []), resource])
    for (const [group, members] of groups) {
      const collapsed = this.collapsed.has(group)
      rows.push({ kind: 'group', group, count: members.length, collapsed })
      if (!collapsed) rows.push(...members.map(resourceRow))
    }
    return rows
  }

  private resourceRows(): Extract<Row, { kind: 'resource' }>[] {
    return (this.layout?.rows ?? []).filter((row): row is Extract<Row, { kind: 'resource' }> => row.kind === 'resource')
  }

  private resourceOf(id: string): SchedulerResource | undefined {
    return (Array.isArray(this.resources) ? this.resources : []).find((resource) => resource?.id === id)
  }

  private colorOf(event: SchedulerEvent): string | null {
    return safeColor(event.color) ?? safeColor(this.resourceOf(event.resource)?.color)
  }

  // ------------------------------------------------------------------------------------------------- navigation

  private emitRange(type: 'date-change' | 'view-change') {
    const range = viewRange(this.currentView, this.anchorDay, this.firstWeekday, ...this.hours)
    const detail: SchedulerRangeChangeDetail = {
      date: dayIso(this.anchorDay),
      view: this.currentView,
      start: dayIso(range.days[0]),
      end: dayIso(range.days[range.days.length - 1]),
    }
    // Literal names, so the manifest records the two events rather than the parameter.
    const options = { detail, bubbles: true, composed: true }
    this.dispatchEvent(
      type === 'date-change'
        ? new CustomEvent<SchedulerRangeChangeDetail>('date-change', options)
        : new CustomEvent<SchedulerRangeChangeDetail>('view-change', options),
    )
  }

  private page(direction: 1 | -1) {
    const view = this.currentView
    const day = this.anchorDay
    const next = view === 'month' ? addMonths(day, direction) : day + direction * (view === 'week' ? 7 : 1) * MINUTES_PER_DAY
    this.date = dayIso(next)
    this.emitRange('date-change')
  }

  private goToday() {
    const today = dayIso(nowIn(this.timeZone))
    if (today === dayIso(this.anchorDay) && this.date) return
    this.date = today
    this.emitRange('date-change')
  }

  private setView(view: string) {
    if (!VIEWS.includes(view as SchedulerView) || view === this.currentView) return
    this.view = view as SchedulerView
    this.cursor = null
    this.emitRange('view-change')
  }

  private get firstWeekday(): number {
    return firstDayOfWeek(this.effectiveLocale)
  }

  /** What `scroll-time` was last applied for: the view, the day and the time. */
  private get scrollKey(): string {
    return `${this.view}|${this.anchorDay}|${this.scrollTime}`
  }

  /** Scrolls the day to `scroll-time`; false while the grid is not drawn or has no layout yet (hidden, not yet sized). */
  private scrollToTime(): boolean {
    const scroller = this.renderRoot.querySelector<HTMLElement>('.scroller')
    const timeline = this.renderRoot.querySelector<HTMLElement>('.scale')
    // Not drawn yet: try again on the next update, or when the retry sees the grid get a size.
    if (!scroller) return false
    if (this.currentView !== 'day') {
      scroller.scrollLeft = 0
      return true
    }
    const time = parseClock(this.scrollTime)
    if (time === null) return true
    if (!timeline || !this.layout || !scroller.clientWidth || !timeline.offsetWidth) return false
    scroller.scrollLeft = fractionOf(this.layout.range, this.layout.range.days[0] + time) * timeline.offsetWidth
    return true
  }

  /** Scrolls once the scroller is laid out: an island hydrated while its frame measured 0 wide would stay at `day-start`. */
  private retryScroll(key: string) {
    if (typeof ResizeObserver === 'undefined') return
    this.scrollRetryKey = key
    this.scrollRetry = new ResizeObserver(() => {
      if (!this.scrollToTime()) return
      this.scrolledFor = key
      this.stopScrollRetry()
    })
    this.observeScrollTargets()
  }

  /**
   * Watches the scroller and the timeline as drawn now: a re-render may have replaced them, and either may get its
   * width last. An element already watched is left alone; one a re-render replaced is let go.
   */
  private observeScrollTargets() {
    const observer = this.scrollRetry
    if (!observer) return
    const current = ['.scroller', '.scale'].flatMap((selector) => this.renderRoot.querySelector<HTMLElement>(selector) ?? [])
    for (const element of this.scrollTargets) if (!current.includes(element)) observer.unobserve(element)
    for (const element of current) if (!this.scrollTargets.includes(element)) observer.observe(element)
    this.scrollTargets = current
  }

  private stopScrollRetry() {
    this.scrollRetry?.disconnect()
    this.scrollRetry = undefined
    this.scrollRetryKey = ''
    this.scrollTargets = []
  }

  /** The elements the retry watches. */
  private scrollTargets: HTMLElement[] = []

  // ------------------------------------------------------------------------------------------------- pointer

  /** The time under the pointer on a lane, snapped to `snap-minutes`. */
  private timeAt(clientX: number, lane: Element, floor = false): number {
    const rect = lane.getBoundingClientRect()
    const rtl = getComputedStyle(this).direction === 'rtl'
    const fraction = rect.width ? (rtl ? rect.right - clientX : clientX - rect.left) / rect.width : 0
    return snapMinutes(minutesAt(this.layout!.range, Math.min(1, Math.max(0, fraction))), this.snap, floor)
  }

  /** The resource whose lane is under the pointer's height, or the nearest one. */
  private resourceAt(clientY: number): string | undefined {
    let best: string | undefined
    let distance = Infinity
    for (const lane of this.renderRoot.querySelectorAll<HTMLElement>('.lane[data-resource]')) {
      const rect = lane.getBoundingClientRect()
      const gap = clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0
      if (gap < distance) {
        distance = gap
        best = lane.dataset.resource
      }
    }
    return best
  }

  private laneOf(resource: string): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(`.lane[data-resource="${CSS.escape(resource)}"]`)
  }

  private startBarGesture(event: PointerEvent, placed: Placed) {
    const lane = this.laneOf(placed.event.resource)
    if (this.editable && !placed.event.readonly && lane) this.grab(event, placed, lane)
  }

  // Picks up a bar, or the proposal, measured against `track`: by an edge to resize it, else to move it.
  private grab(event: PointerEvent, placed: Placed, track: HTMLElement) {
    if (event.button !== 0 || !event.isPrimary || this.gesture) return
    const handle = (event.target as Element).closest('[data-handle]')?.getAttribute('data-handle')
    this.beginGesture(event, {
      mode: handle === 'start' ? 'resize-start' : handle === 'end' ? 'resize-end' : 'move',
      pointerId: event.pointerId,
      x: event.clientX,
      origin: this.timeAt(event.clientX, track),
      resource: placed.event.resource,
      placed,
      started: false,
      cancelled: false,
      track,
    })
  }

  // The proposal's block in the header or its column on a row: the pointer is measured against that element.
  private startProposalGesture(event: PointerEvent) {
    const proposed = this.proposed
    if (proposed && !proposed.readonly && (event.target as Element).closest(this.editable ? '.proposal' : '.proposal, .proposal-column')) {
      this.grab(event, { event: PROPOSAL, start: proposed.start, end: proposed.end, lane: 0 }, event.currentTarget as HTMLElement)
      return true
    }
    return false
  }

  private startCreateGesture(event: PointerEvent, resource: string) {
    if (this.startProposalGesture(event) || !this.editable || event.button !== 0 || !event.isPrimary || this.gesture) return
    if ((event.target as Element).closest('.event')) return
    const lane = event.currentTarget as HTMLElement
    this.beginGesture(event, {
      mode: 'create',
      pointerId: event.pointerId,
      x: event.clientX,
      origin: this.timeAt(event.clientX, lane, true),
      resource,
      started: false,
      cancelled: false,
      track: lane,
    })
  }

  private beginGesture(event: PointerEvent, gesture: Gesture) {
    this.gesture = gesture
    try {
      ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
    } catch {
      // A synthetic pointer cannot be captured; the gesture still follows the element's own events.
    }
    const doc = this.ownerDocument
    doc.addEventListener('keydown', this.handleGestureKey, true)
    // Followed from the document too: where pointer capture is not kept (WebKit, once the pointer leaves the element),
    // the release lands outside the row and the drag would never end. The row's own handlers then find no gesture.
    doc.addEventListener('pointermove', this.followPointer, true)
    doc.addEventListener('pointerup', this.releasePointer, true)
    doc.addEventListener('pointercancel', this.releasePointer, true)
    // A native drag or text selection started under the pointer cancels it (WebKit drags selected text), ending the drag.
    doc.addEventListener('dragstart', this.preventNative, true)
    doc.addEventListener('selectstart', this.preventNative, true)
    doc.getSelection()?.removeAllRanges()
  }

  private readonly preventNative = (event: Event) => event.preventDefault()
  private readonly followPointer = (event: PointerEvent) => this.moveGesture(event)
  private readonly releasePointer = (event: PointerEvent) => this.endPointer(event, event.type === 'pointerup')

  private moveGesture(event: PointerEvent) {
    const gesture = this.gesture
    if (!gesture || gesture.cancelled || event.pointerId !== gesture.pointerId || !this.layout) return
    if (!gesture.started && Math.abs(event.clientX - gesture.x) < DRAG_THRESHOLD) return
    gesture.started = true
    const lane = gesture.track
    const snap = this.snap
    if (gesture.mode === 'create') {
      const here = this.timeAt(event.clientX, lane)
      const [start, end] = here >= gesture.origin ? [gesture.origin, Math.max(here, gesture.origin + snap)] : [here, gesture.origin + snap]
      this.preview = { resource: gesture.resource, start, end }
      return
    }
    const placed = gesture.placed!
    const delta = this.timeAt(event.clientX, lane) - gesture.origin
    let start = placed.start
    let end = placed.end
    let resource = placed.event.resource
    if (gesture.mode === 'resize-end') end = Math.max(start + snap, end + delta)
    else if (gesture.mode === 'resize-start') start = Math.min(end - snap, start + delta)
    else {
      start += delta
      end += delta
      if (placed.event !== PROPOSAL) resource = this.resourceAt(event.clientY) ?? resource
    }
    if (placed.event === PROPOSAL) [start, end] = this.fit(start, end, gesture.mode === 'move')
    this.preview = { event: placed.event, resource, start, end }
  }

  private endPointer(event: PointerEvent, commit: boolean) {
    const gesture = this.gesture
    if (!gesture || event.pointerId !== gesture.pointerId) return
    const preview = this.preview
    if (gesture.started || gesture.cancelled) {
      // The click that follows a drop belongs to the drag.
      this.suppressClick = true
      setTimeout(() => (this.suppressClick = false))
    }
    this.endGesture()
    if (!commit || gesture.cancelled) return
    if (gesture.mode === 'create') {
      if (gesture.started && preview) this.selectRange(preview.resource, preview.start, preview.end)
      else if (!gesture.started && this.layout) {
        // A click selects the column under the pointer.
        const column = this.layout.columns[columnAt(this.layout.columns, gesture.origin)]
        if (column) this.selectRange(gesture.resource, column.start, column.end)
      }
      return
    }
    if (!gesture.started || !preview?.event) return
    const placed = gesture.placed!
    if (preview.start === placed.start && preview.end === placed.end && preview.resource === placed.event.resource) return
    if (placed.event === PROPOSAL) this.changeProposal(preview.start, preview.end)
    else this.changeEvent(placed.event, preview.start, preview.end, preview.resource)
  }

  private endGesture() {
    this.gesture = undefined
    this.preview = undefined
    const doc = this.ownerDocument
    doc?.removeEventListener('keydown', this.handleGestureKey, true)
    doc?.removeEventListener('pointermove', this.followPointer, true)
    doc?.removeEventListener('pointerup', this.releasePointer, true)
    doc?.removeEventListener('pointercancel', this.releasePointer, true)
    doc?.removeEventListener('dragstart', this.preventNative, true)
    doc?.removeEventListener('selectstart', this.preventNative, true)
  }

  /** Escape drops a drag in progress; the bar stays where it was. */
  private readonly handleGestureKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !this.gesture) return
    event.preventDefault()
    event.stopPropagation()
    this.gesture.cancelled = true
    this.preview = undefined
    this.announce(this.msg.t('cancelled'))
  }

  // ------------------------------------------------------------------------------------------------- reports

  private selectRange(resource: string, start: number, end: number) {
    const detail: SchedulerRangeSelectDetail = { resource, start: fromMinutes(start), end: fromMinutes(end) }
    this.announce(this.msg.t('selected', this.resourceOf(resource)?.label ?? resource, this.spoken(start, end)))
    this.dispatchEvent(new CustomEvent<SchedulerRangeSelectDetail>('range-select', { detail, bubbles: true, composed: true }))
  }

  private changeEvent(event: SchedulerEvent, start: number, end: number, resource: string) {
    const detail: SchedulerEventChangeDetail = { event, start: fromMinutes(start), end: fromMinutes(end), resource }
    this.dispatchEvent(new CustomEvent<SchedulerEventChangeDetail>('event-change', { detail, bubbles: true, composed: true }))
  }

  // Reports a new time for the proposal with who is busy then: the check runs once, on drop.
  private changeProposal(start: number, end: number, title?: string) {
    const status = this.availability(start, end)
    if (title) this.announce(this.msg.t('proposalName', title, this.spoken(start, end), this.availabilityText(status)))
    const ids = (list: SchedulerResource[]) => list.map((resource) => resource.id)
    const detail: SchedulerProposalChangeDetail = { start: fromMinutes(start), end: fromMinutes(end), busy: ids(status.busy), tentative: ids(status.tentative) }
    this.dispatchEvent(new CustomEvent<SchedulerProposalChangeDetail>('proposal-change', { detail, bubbles: true, composed: true }))
  }

  // Left/Right move the proposal by `snap-minutes`, Shift+Left/Right change its end; each move is announced.
  private handleProposalKey(event: KeyboardEvent) {
    const proposed = this.proposed
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
    if (!proposed || proposed.readonly || !horizontal || event.altKey || event.ctrlKey || event.metaKey || !this.layout) return
    event.preventDefault()
    const snap = this.snap
    const step = (event.key === 'ArrowRight') !== (getComputedStyle(this).direction === 'rtl') ? snap : -snap
    const { start, end } = proposed
    const [from, to] = this.fit(event.shiftKey ? start : start + step, event.shiftKey ? Math.max(start + snap, end + step) : end + step, !event.shiftKey)
    const range = this.layout.range
    // At the edge of the range, or into hours not drawn, the key does nothing rather than hide the focused block.
    if ((from === start && to === end) || fractionOf(range, from) >= fractionOf(range, to)) return
    this.changeProposal(from, to, proposed.title)
  }

  private openEvent(event: SchedulerEvent) {
    if (this.suppressClick) return
    this.dispatchEvent(new CustomEvent<SchedulerEventClickDetail>('event-click', { detail: { event }, bubbles: true, composed: true }))
  }

  private announce(text: string) {
    // Clearing first makes a repeated message (two moves to the same slot) read again.
    this.announcement = ''
    void this.updateComplete.then(() => (this.announcement = text))
  }

  // ------------------------------------------------------------------------------------------------- keyboard

  private focusBar(id: string) {
    const bar = [...this.renderRoot.querySelectorAll<HTMLElement>('.event[data-id]')].find((element) => element.dataset.id === id)
    if (!bar) return
    this.focusedBar = id
    this.cursor = null
    bar.focus()
  }

  private focusCell(resource: string, column: number) {
    const columns = this.layout?.columns ?? []
    this.focusedBar = ''
    this.barReturn = null
    this.cursor = { resource, column: Math.min(columns.length - 1, Math.max(0, column)) }
    void this.updateComplete.then(() => this.laneOf(resource)?.focus())
  }

  /** The row `step` rows away from `resource` among the resource rows shown. */
  private neighbour(resource: string, step: number): string | undefined {
    const rows = this.resourceRows()
    const index = rows.findIndex((row) => row.resource.id === resource)
    return rows[index + step]?.resource.id
  }

  private handleLaneKey(event: KeyboardEvent, row: Extract<Row, { kind: 'resource' }>) {
    if (event.target !== event.currentTarget || !this.layout) return
    const columns = this.layout.columns
    const column = this.cursor?.resource === row.resource.id ? this.cursor.column : 0
    const go = (next: number) => {
      event.preventDefault()
      // The cursor walks every slot, those under bars included; Enter is what steps onto a bar.
      const target = Math.min(columns.length - 1, Math.max(0, next))
      this.cursor = { resource: row.resource.id, column: target }
      this.announce(this.slotName(row.resource, target))
    }
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowLeft': {
        const forward = (event.key === 'ArrowRight') !== (getComputedStyle(this).direction === 'rtl')
        go(column + (forward ? 1 : -1))
        return
      }
      case 'Home':
        go(0)
        return
      case 'End':
        go(columns.length - 1)
        return
      case 'ArrowUp':
      case 'ArrowDown': {
        event.preventDefault()
        const next = this.neighbour(row.resource.id, event.key === 'ArrowDown' ? 1 : -1)
        if (next) this.focusCell(next, column)
        return
      }
      case 'Enter':
      case ' ': {
        // A slot with a booking: Enter focuses its first bar. An empty one, with `editable`: a new booking.
        const bar = this.barsIn(row, column)[0]
        if (bar) {
          event.preventDefault()
          this.barReturn = { resource: row.resource.id, column }
          this.focusBar(bar.event.id)
          return
        }
        if (!this.editable) return
        event.preventDefault()
        this.selectRange(row.resource.id, columns[column].start, columns[column].end)
        return
      }
    }
  }

  /** The bars of a row over a column, earliest first. */
  private barsIn(row: Extract<Row, { kind: 'resource' }>, column: number): Placed[] {
    const slot = this.layout?.columns[column]
    if (!slot) return []
    return row.placed.filter((item) => item.start < slot.end && item.end > slot.start).sort((a, b) => a.start - b.start)
  }

  private handleBarKey(event: KeyboardEvent, placed: Placed) {
    if (!this.layout) return
    const columns = this.layout.columns
    const key = event.key
    const resource = placed.event.resource
    const rtl = getComputedStyle(this).direction === 'rtl'
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const forward = (key === 'ArrowRight') !== rtl
    const movable = this.editable && !placed.event.readonly
    if (key === 'Escape') {
      event.preventDefault()
      // Back to the slot Enter came from, else to the slot where the bar starts.
      const back = this.barReturn?.resource === resource ? this.barReturn.column : columnAt(columns, placed.start)
      this.focusCell(resource, back)
      return
    }
    if (horizontal && movable && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      const snap = this.snap
      let { start, end } = placed
      if (event.shiftKey) end = Math.max(start + snap, end + (forward ? snap : -snap))
      else {
        start += forward ? snap : -snap
        end += forward ? snap : -snap
      }
      this.moveFromKeyboard(placed, start, end, resource)
      return
    }
    if (horizontal && !event.shiftKey && !event.altKey) {
      event.preventDefault()
      // A bar that does not move: step off it to the slot before or after.
      const target = forward ? columnAt(columns, placed.end - 1) + 1 : columnAt(columns, placed.start) - 1
      if (target >= 0 && target < columns.length) this.focusCell(resource, target)
      return
    }
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault()
      const next = this.neighbour(resource, key === 'ArrowDown' ? 1 : -1)
      if (!next) return
      if (event.altKey && movable) this.moveFromKeyboard(placed, placed.start, placed.end, next)
      else if (!event.altKey) this.focusCell(next, columnAt(columns, placed.start))
    }
  }

  private readonly clearRefocus = () => {
    this.refocus = ''
    this.ownerDocument.removeEventListener('pointerdown', this.clearRefocus, true)
    this.renderRoot.removeEventListener('focusout', this.handleRefocusOut as EventListener)
  }

  /**
   * Focus moved on to another element than a bar (a re-render that drops the bar's focus has no related target):
   * the move is over. Listened on the shadow root, which sees the real element rather than the host.
   */
  private readonly handleRefocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget
    if (next && !(next instanceof Element && next.classList.contains('event'))) this.clearRefocus()
  }

  private moveFromKeyboard(placed: Placed, start: number, end: number, resource: string) {
    // The app may apply the move, re-render the bar elsewhere and drop its focus; this puts it back. An app that
    // declines leaves `events` alone, and the next pointer press or focus elsewhere forgets it.
    if (!this.refocus) {
      this.ownerDocument.addEventListener('pointerdown', this.clearRefocus, true)
      this.renderRoot.addEventListener('focusout', this.handleRefocusOut as EventListener)
    }
    this.refocus = placed.event.id
    const label = this.resourceOf(resource)?.label ?? resource
    this.announce(this.msg.t('moved', placed.event.title, label, this.spoken(start, end)))
    this.changeEvent(placed.event, start, end, resource)
  }

  private slotName(resource: SchedulerResource, column: number): string {
    const slot = this.layout?.columns[column]
    if (!slot) return resource.label
    const name = this.msg.t('slot', resource.label, this.spoken(slot.start, slot.end))
    const row = this.layout?.rows.find((item): item is Extract<Row, { kind: 'resource' }> => item.kind === 'resource' && item.resource.id === resource.id)
    const titles = row ? this.barsIn(row, column).map((placed) => placed.event.title) : []
    const booked = titles.length ? this.msg.t('slotBookings', name, titles.join(', ')) : name
    const labels = this.bandsOf(resource.id)
      .filter((band) => band.label && band.start < slot.end && band.end > slot.start)
      .map((band) => band.label)
    return labels.length ? this.msg.t('slotBands', booked, labels.join(', ')) : booked
  }

  /** The valid `bands` over `resource` (only those across every row when it is absent), as minutes. */
  private bandsOf(resource?: string): { start: number; end: number; label?: string; color: string | null }[] {
    if (this.parsedBands?.source !== this.bands) {
      const list = []
      for (const band of Array.isArray(this.bands) ? this.bands : []) {
        const start = toMinutes(band?.start)
        const end = toMinutes(band?.end)
        if (start === null || end === null || end <= start) continue
        const label = typeof band.label === 'string' ? band.label : undefined
        list.push({ start, end, label, color: safeColor(band.color), resource: typeof band.resource === 'string' ? band.resource : undefined })
      }
      this.parsedBands = { source: this.bands, list }
    }
    return this.parsedBands.list.filter((band) => !band.resource || band.resource === resource)
  }

  private toggleGroup(group: string) {
    // Rows re-render by position, so a drag in progress would go on measuring another row.
    this.endGesture()
    const collapsed = new Set(this.collapsed)
    if (collapsed.has(group)) collapsed.delete(group)
    else collapsed.add(group)
    this.collapsed = collapsed
  }

  // ------------------------------------------------------------------------------------------------- render

  private renderHeader(range: SchedulerRange) {
    const view = this.currentView
    const previous = view === 'day' ? 'previousDay' : view === 'week' ? 'previousWeek' : 'previousMonth'
    const next = view === 'day' ? 'nextDay' : view === 'week' ? 'nextWeek' : 'nextMonth'
    return html`<div class="header" part="header">
      <h2 class="title" aria-live="polite">${this.rangeTitle(range)}</h2>
      <div class="navigation" part="navigation">
        <button class="nav" part="previous-button" type="button" aria-label=${this.msg.t(previous)} @click=${() => this.page(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <button class="nav today" part="today-button" type="button" @click=${this.goToday}>${this.msg.t('today')}</button>
        <button class="nav" part="next-button" type="button" aria-label=${this.msg.t(next)} @click=${() => this.page(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      </div>
      <c2-button-group
        class="views"
        part="views"
        appearance="segmented"
        size="s"
        aria-label=${this.msg.t('view')}
        .value=${view}
        @change=${(event: CustomEvent<{ value: string }>) => {
          // The group's change is composed; the scheduler reports it as view-change instead.
          event.stopPropagation()
          this.setView(event.detail.value)
        }}
      >
        ${VIEWS.map((option) => html`<c2-button value=${option}>${this.msg.t(option)}</c2-button>`)}
      </c2-button-group>
    </div>`
  }

  private renderScale(range: SchedulerRange, columns: SchedulerColumn[], today: number | undefined, proposal: unknown) {
    const view = this.currentView
    return html`<div
      class="scale"
      role="columnheader"
      aria-label=${this.rangeTitle(range)}
      @pointerdown=${this.startProposalGesture}
      @pointermove=${this.moveGesture}
      @pointerup=${(event: PointerEvent) => this.endPointer(event, true)}
      @pointercancel=${(event: PointerEvent) => this.endPointer(event, false)}
    >
      ${columns.map((column) => {
        const isToday = today !== undefined && startOfDay(column.start) === today
        const label =
          view === 'day'
            ? this.time(column.start)
            : view === 'week'
              ? html`${this.format({ weekday: 'short' }, column.start)} ${this.format({ day: 'numeric' }, column.start)}`
              : html`<span class="weekday">${this.format({ weekday: 'narrow' }, column.start)}</span>${this.format({ day: 'numeric' }, column.start)}`
        return html`<span class="tick ${view !== 'day' && isToday ? 'today' : ''}" aria-hidden="true">${label}</span>`
      })}
      ${this.renderBands(range)} ${this.renderNowMarker(range, 'now-head')} ${proposal}
    </div>`
  }

  private renderNowMarker(range: SchedulerRange, className: string) {
    const now = this.now
    if (now === undefined || now < range.start || now > range.end) return nothing
    const minute = now - startOfDay(now)
    if (minute < range.dayStart || minute > range.dayEnd) return nothing
    return html`<div class=${className} aria-hidden="true" style=${styleMap({ '--at': String(fractionOf(range, now)) })}></div>`
  }

  /** Stripes over non-working hours (day view) and the locale's weekend (every view). */
  private renderOff(range: SchedulerRange): TemplateResult[] {
    const weekend = localeWeekend(this.effectiveLocale)
    const blocks: [number, number][] = []
    const working = parseClockRange(this.workingHours)
    for (const day of range.days) {
      if (weekend.includes(weekdayOf(day))) {
        blocks.push([day + range.dayStart, day + range.dayEnd])
        continue
      }
      if (this.currentView === 'day' && working) {
        if (working[0] > range.dayStart) blocks.push([day + range.dayStart, day + Math.min(working[0], range.dayEnd)])
        if (working[1] < range.dayEnd) blocks.push([day + Math.max(working[1], range.dayStart), day + range.dayEnd])
      }
    }
    return blocks
      .filter(([start, end]) => end > start)
      .map(
        ([start, end]) =>
          html`<div
            class="off"
            aria-hidden="true"
            style=${styleMap({ '--from': String(fractionOf(range, start)), '--to': String(fractionOf(range, end)) })}
          ></div>`,
      )
  }

  /** `bands` under one row (`resource`), or those across every row in the header, where their label is the tooltip. */
  private renderBands(range: SchedulerRange, resource?: string) {
    return this.bandsOf(resource)
      .filter((band) => fractionOf(range, band.start) < fractionOf(range, band.end))
      .map(
        (band) =>
          html`<div
            class="band"
            aria-hidden="true"
            title=${resource === undefined && band.label ? band.label : nothing}
            style=${styleMap({ '--from': String(fractionOf(range, band.start)), '--to': String(fractionOf(range, band.end)), '--band-color': band.color })}
          ></div>`,
      )
  }

  private renderSummaryRow(columns: SchedulerColumn[]) {
    const render = this.renderSummary
    if (typeof render !== 'function') return nothing
    const resources = this.validResources()
    const events = this.bookings()
    return html`<div class="row summary" role="row" part="summary">
      <div class="corner" role="rowheader">${this.summaryHeading || this.msg.t('summary')}</div>
      <div class="summary-cells" role="none">
        ${columns.map(
          (column, index) =>
            html`<div class="summary-cell" role="gridcell" part="summary-cell">
              ${render({
                start: fromMinutes(column.start),
                end: fromMinutes(column.end),
                index,
                events: events.filter((item) => item.start < column.end && item.end > column.start).map((item) => item.event),
                resources,
              })}
            </div>`,
        )}
      </div>
    </div>`
  }

  private renderBar(placed: Placed, row: Extract<Row, { kind: 'resource' }>, range: SchedulerRange, lanes: number, tabbable: boolean) {
    const { event, start, end } = placed
    const movable = this.editable && !event.readonly
    const dragging = this.preview?.event === event
    const time = this.shown(start, end)
    const name =
      this.msg.t('event', event.title, row.resource.label, this.spoken(start, end)) +
      (this.editable && event.readonly ? `, ${this.msg.t('readonly')}` : '') +
      (event.pending ? `, ${this.msg.t('pending')}` : '')
    return html`<button
      class="event ${lanes > 1 ? 'stacked' : ''} ${movable ? 'movable' : ''} ${dragging ? 'dragging' : ''} ${start < range.start ? 'clipped-start' : ''} ${end > range.end ? 'clipped-end' : ''} ${event.pending ? 'pending' : ''}"
      type="button"
      part="event"
      data-id=${event.id}
      tabindex=${tabbable ? '0' : '-1'}
      aria-label=${name}
      title=${event.description ? `${event.title}\n${event.description}` : event.title}
      style=${styleMap({
        '--from': String(fractionOf(range, start)),
        '--to': String(fractionOf(range, end)),
        '--lane': String(placed.lane),
        '--event-color': this.colorOf(event),
      })}
      @click=${() => this.openEvent(event)}
      @focus=${() => {
        this.focusedBar = event.id
        this.cursor = null
      }}
      @keydown=${(keyEvent: KeyboardEvent) => this.handleBarKey(keyEvent, placed)}
      @pointerdown=${(pointer: PointerEvent) => this.startBarGesture(pointer, placed)}
    >
      ${movable ? html`<span class="handle start" data-handle="start" aria-hidden="true"></span>` : nothing}
      <span class="event-title">${event.title}</span>
      <!-- The compact visual times abbreviate the localized range already spoken in the button name. -->
      <span class="event-time" aria-hidden="true" data-full=${time.full} data-short=${time.short}></span>
      ${movable ? html`<span class="handle end" data-handle="end" aria-hidden="true"></span>` : nothing}
    </button>`
  }

  private renderPreview(range: SchedulerRange, resource: string) {
    const preview = this.preview
    if (!preview || preview.event === PROPOSAL || preview.resource !== resource) return nothing
    const time = this.shown(preview.start, preview.end)
    return html`<div
      class="preview"
      aria-hidden="true"
      style=${styleMap({
        '--from': String(fractionOf(range, preview.start)),
        '--to': String(fractionOf(range, preview.end)),
        '--event-color': preview.event ? this.colorOf(preview.event) : null,
      })}
    >
      ${preview.event ? html`<span class="event-title">${preview.event.title}</span>` : nothing}
      <span class="event-time">${time.full}</span>
    </div>`
  }

  private renderResource(resource: SchedulerResource) {
    const color = safeColor(resource.color)
    return html`<span class="avatar ${color ? 'avatar--own' : ''}" aria-hidden="true" style=${styleMap({ '--avatar-color': color })}
        >${resource.avatar ? html`<img src=${resource.avatar} alt="" />` : initials(resource.label)}</span
      ><span class="resource-text" title=${resource.label}
        ><span class="resource-label">${resource.label}</span
        >${resource.description ? html`<span class="resource-description">${resource.description}</span>` : nothing}</span
      >`
  }

  /**
   * A press on an editable row (a bar move, a new booking) or on a movable proposal is a drag, so it starts no text
   * selection: WebKit otherwise selects the row headings it crosses, and the next press on that selection starts a
   * native drag instead of a move.
   */
  private readonly handleLaneSelectStart = (event: Event) => {
    // Text in a field or editable content a renderer draws in a bar stays selectable.
    const origin = event.composedPath()[0]
    const element = origin instanceof Element ? origin : (origin as Node | undefined)?.parentElement
    if (element?.closest('input, textarea, [contenteditable]:not([contenteditable="false"])')) return
    // A press on a movable proposal drags it, in an editable scheduler or not.
    if (this.editable || element?.closest('.proposal:not(.readonly), .proposal-column.grab')) event.preventDefault()
  }

  override render() {
    const view = this.currentView
    const [dayStart, dayEnd] = this.hours
    const range = viewRange(view, this.anchorDay, this.firstWeekday, dayStart, dayEnd)
    const columns = viewColumns(view, range, this.slotSize)
    const rows = this.computeRows(range)
    this.layout = { range, columns, rows }
    const resourceRows = rows.filter((row) => row.kind === 'resource')
    const today = this.now === undefined ? undefined : startOfDay(this.now)
    // The roving Tab stop: the focused bar, else the row holding the cursor, else the first row.
    const barShown = this.focusedBar && resourceRows.some((row) => row.placed.some((item) => item.event.id === this.focusedBar))
    const cursorRow = !barShown && this.cursor && resourceRows.some((row) => row.resource.id === this.cursor!.resource) ? this.cursor.resource : undefined
    const tabRow = barShown ? undefined : (cursorRow ?? resourceRows[0]?.resource.id)
    const off = this.renderOff(range)
    const widthVar = view === 'day' ? 'slot' : view === 'week' ? 'day' : 'month-day'
    // The proposal follows a drag at its preview, uncoloured: who is busy is checked on drop, not on every move.
    const proposed = this.proposed
    const status = proposed ? this.availability(proposed.start, proposed.end) : undefined
    const moving = this.preview?.event === PROPOSAL ? this.preview : undefined
    const at = moving ?? proposed
    const [from, to] = at ? [fractionOf(range, at.start), fractionOf(range, at.end)] : [0, 0]
    const proposalStyle = from < to ? styleMap({ '--from': String(from), '--to': String(to) }) : undefined
    const proposalState = (resource?: string) => {
      if (moving || !status) return 'moving'
      const has = (list: SchedulerResource[]) => (resource === undefined ? list.length > 0 : list.some((item) => item.id === resource))
      return has(status.busy) ? 'busy' : has(status.tentative) ? 'tentative' : ''
    }
    const block =
      proposed && status && proposalStyle
        ? html`<button
            class="proposal ${proposalState()} ${proposed.readonly ? 'readonly' : ''}"
            @selectstart=${this.handleLaneSelectStart}
            type="button"
            part="proposal"
            aria-label=${this.msg.t('proposalName', proposed.title, this.spoken(proposed.start, proposed.end), this.availabilityText(status))}
            style=${proposalStyle}
            @keydown=${this.handleProposalKey}
          >
            ${
              typeof this.renderProposal === 'function'
                ? this.renderProposal({
                    start: fromMinutes(proposed.start),
                    end: fromMinutes(proposed.end),
                    title: proposed.title,
                    ...status,
                    resources: this.validResources(),
                  })
                : proposed.title
            }<span class="handle start" data-handle="start" aria-hidden="true"></span><span class="handle end" data-handle="end" aria-hidden="true"></span>
          </button>`
        : nothing

    return html`<div class="scheduler">
      ${this.hideHeader ? nothing : this.renderHeader(range)}
      <div class="scroller" part="grid">
        <div class="grid ${widthVar}" role="grid" aria-label=${this.label || this.msg.t('schedule')} style=${styleMap({ '--columns': String(columns.length) })}>
          <div class="row head" role="row">
            <div class="corner" role="columnheader">${this.resourceHeading || this.msg.t('resources')}</div>
            ${this.renderScale(range, columns, today, block)}
          </div>
          ${rows.map((row) => {
            if (row.kind === 'group') {
              return html`<div class="row group" role="row">
                <div class="group-cell" role="rowheader">
                  <button
                    class="group-toggle"
                    part="group-toggle"
                    type="button"
                    aria-expanded=${row.collapsed ? 'false' : 'true'}
                    @click=${() => this.toggleGroup(row.group)}
                  >
                    <svg part="group-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>${this.msg.t('group', row.group, row.count)}
                  </button>
                </div>
                <div class="group-band" role="gridcell"></div>
              </div>`
            }
            const id = row.resource.id
            const cursor = this.cursor?.resource === id ? this.cursor.column : undefined
            const slot = cursor !== undefined ? columns[cursor] : undefined
            return html`<div class="row" role="row" style=${styleMap({ '--lanes': String(row.lanes) })}>
              <div class="resource" role="rowheader">${this.renderResource(row.resource)}</div>
              <div
                class="track"
                role="gridcell"
                @selectstart=${this.handleLaneSelectStart}
                @pointerdown=${(event: PointerEvent) => this.startCreateGesture(event, id)}
                @pointermove=${this.moveGesture}
                @pointerup=${(event: PointerEvent) => this.endPointer(event, true)}
                @pointercancel=${(event: PointerEvent) => this.endPointer(event, false)}
              >
                <div
                  class="lane ${this.editable ? 'editable' : ''}"
                  role="group"
                  data-resource=${id}
                  tabindex=${tabRow === id ? '0' : '-1'}
                  aria-label=${slot ? this.slotName(row.resource, cursor!) : row.resource.label}
                  @focus=${(event: FocusEvent) => {
                    if (event.target !== event.currentTarget) return
                    this.cursorVisible = true
                    this.focusedBar = ''
                    if (this.cursor?.resource !== id) this.cursor = { resource: id, column: this.defaultColumn(columns) }
                  }}
                  @blur=${(event: FocusEvent) => event.target === event.currentTarget && (this.cursorVisible = false)}
                  @keydown=${(event: KeyboardEvent) => this.handleLaneKey(event, row)}
                >
                  ${this.renderBands(range, id)} ${off}
                  ${
                    block !== nothing
                      ? html`<div
                          class="proposal-column ${proposalState(id)} ${this.editable || proposed?.readonly ? '' : 'grab'}"
                          part="proposal-column"
                          aria-hidden="true"
                          style=${proposalStyle}
                        ></div>`
                      : nothing
                  }
                  ${this.renderNowMarker(range, 'now')}
                  ${
                    slot && this.cursorVisible
                      ? html`<div
                          class="cursor"
                          aria-hidden="true"
                          style=${styleMap({ '--from': String(fractionOf(range, slot.start)), '--to': String(fractionOf(range, slot.end)) })}
                        ></div>`
                      : nothing
                  }
                </div>
                ${row.placed.map((placed) => this.renderBar(placed, row, range, row.lanes, placed.event.id === this.focusedBar))}
                ${this.renderPreview(range, id)}
              </div>
            </div>`
          })}
          ${this.renderSummaryRow(columns)}
        </div>
      </div>
      <div class="announcement" role="status">${this.announcement}</div>
    </div>`
  }

  /** The column the cursor starts on: the one holding `scroll-time` in the day view, else the first. */
  private defaultColumn(columns: SchedulerColumn[]): number {
    if (this.currentView !== 'day' || !this.layout) return 0
    const time = parseClock(this.scrollTime)
    return time === null ? 0 : columnAt(columns, this.layout.range.days[0] + time)
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-scheduler': Scheduler
  }
}
