import { nothing } from 'lit'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { RecurrenceEditor, type MonthMode, type RecurrenceEditorEventMap } from './recurrence-editor'
import { FREQUENCIES, occurrences, type RecurrenceFrequency, type RecurrenceRule, type WallClock } from './recurrence.js'
import { CRON_INTERVALS, formatCron, parseCron } from './cron.js'

export { CRON_INTERVALS, formatCron, parseCron } from './cron.js'

/** Events fired by {@link CronEditor}, keyed for `addEventListener`. */
export type CronEditorEventMap = RecurrenceEditorEventMap

export interface CronEditor {
  addEventListener: TypedAddEventListener<CronEditor, CronEditorEventMap>
  removeEventListener: TypedRemoveEventListener<CronEditor, CronEditorEventMap>
}

/**
 * Edits the schedule of a job without typing cron: a `c2-recurrence-editor` whose `value` is a five-field cron
 * expression (`30 9 * * 1-5`). It offers only what cron can say: a time of day, which always shows (`with-time` has no effect), steps that divide
 * their range, no end and no "third Tuesday". A sentence sums the schedule up and the next runs show under it.
 *
 * `frequencies` defaults to every frequency but `none`: minute, hour, day, week, month and year. An empty value without
 * `none` shows, and takes, a weekly schedule on the start's weekday. The `@daily`-style macros are read too. An
 * expression of another shape (`0 9 1,15 * *`) cannot be shown: the default schedule shows in its place, and `value`
 * keeps the text until the user edits it.
 *
 * It is a form control: under a `name` the form receives the expression. `toRRule()` gives the same rule as an RRULE,
 * and `parseCron` and `formatCron` are exported for tables and servers.
 *
 * ```html
 * <c2-cron-editor name="schedule" value="30 9 * * 1-5"></c2-cron-editor>
 * ```
 *
 * @tag c2-cron-editor
 *
 * @internalcomponent c2-select
 * @internalcomponent c2-number-input
 * @internalcomponent c2-time-input
 */
@customElement('c2-cron-editor')
export class CronEditor extends RecurrenceEditor {
  /** The schedule as an object, `null` for "Does not repeat". Setting one cron cannot say is ignored, with a warning. */
  override get rule(): RecurrenceRule | null {
    return super.rule
  }
  override set rule(rule: RecurrenceRule | null) {
    if (rule && formatCron(rule) === null) {
      console.warn('c2-cron-editor: cron cannot say this rule (an end, an nth weekday, an uneven step); it was not applied.')
      return
    }
    super.rule = rule
  }

  protected override get defaultFrequencies(): readonly RecurrenceFrequency[] {
    return FREQUENCIES
  }

  protected override get timed() {
    return true
  }

  protected override get monthModes(): readonly MonthMode[] {
    return ['day']
  }

  protected override lastDay(rule: RecurrenceRule) {
    // A schedule on day 31 would skip the short months.
    return rule.freq === 'monthly' ? 28 : super.lastDay(rule)
  }

  protected override write(rule: RecurrenceRule | null) {
    return (rule && formatCron(rule)) ?? ''
  }

  protected override read(value: string) {
    return parseCron(value)
  }

  protected override fit(rule: RecurrenceRule) {
    const start = this.startClock()
    if (!CRON_INTERVALS[rule.freq]?.includes(rule.interval)) rule.interval = 1
    if (rule.freq !== 'minutely' && rule.freq !== 'hourly') rule.hour ??= start.hour
    if (rule.freq !== 'minutely') rule.minute ??= start.minute
  }

  /**
   * A cron step counts from the top of its range (minute 0, midnight, January), not from the start: the steps are laid
   * out from there and the ones before `start` skipped.
   */
  protected override upcoming(rule: RecurrenceRule, limit: number): WallClock[] {
    if (rule.interval === 1) return super.upcoming(rule, limit)
    const start = this.startClock()
    const anchor: WallClock = { ...start, hour: rule.hour ?? 0, minute: rule.minute ?? 0 }
    if (rule.freq === 'monthly') Object.assign(anchor, { month: 1, day: 1 })
    return occurrences(rule, { start: anchor, after: start, limit })
  }

  protected override renderInterval(rule: RecurrenceRule) {
    const intervals = CRON_INTERVALS[rule.freq] ?? [1]
    if (intervals.length < 2) return nothing
    return this.row(
      this.msg.t('everyLabel'),
      this.renderSelect(
        'interval',
        this.msg.t('intervalName'),
        String(rule.interval),
        intervals.map((n) => [String(n), `${n} ${this.unit(rule, n)}`]),
        (next) => this.edit((draft) => (draft.interval = Number(next))),
      ),
    )
  }

  // Cron has no end.
  protected override renderEnd() {
    return nothing
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-cron-editor': CronEditor
  }
}
