import { messageDuration } from './flow-flight.js'
import type { FlowPlaybackReason, FlowRecordedMessage, FlowStatus, FlowStep } from './flow-types.js'

/** Pause between two messages of a recording that name no `at`, in ms: long enough to see where the message is. */
const REST = 400
/** A timer may fire a moment early: within this of a boundary (ms), it has been reached. */
const SLACK = 5
/** The longest a timer can wait. */
const MAX_WAIT = 2 ** 31 - 1

/**
 * The clock of a recorded run. The time is a function of when it started, so nothing runs between two boundaries (a
 * message leaving or arriving), and a timer, which a hidden tab still fires, takes it from one to the next.
 */
export class FlowPlayback {
  steps: FlowStep[] = []
  duration = 0
  private rate = 1
  /** The time at `startedAt`, or the time itself while paused. */
  private base = 0
  private startedAt: number | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  /** The arrivals up to this time have been reported, or were skipped by a seek. */
  private reported = -1

  constructor(
    private readonly changed: (reason: FlowPlaybackReason) => void,
    private readonly arrived: (message: FlowRecordedMessage) => void,
  ) {}

  get paused(): boolean {
    return this.startedAt === null
  }

  get time(): number {
    return this.startedAt === null ? this.base : Math.min(this.duration, this.base + (performance.now() - this.startedAt) * this.rate)
  }

  /** The last message that has left, or -1 before the first. */
  get step(): number {
    const time = this.time
    let step = -1
    // By time, not by place: messages can overlap, and an entry can leave before the one listed above it.
    for (const { index, start } of this.steps) if (start <= time && (step < 0 || start >= this.steps[step].start)) step = index
    return step
  }

  /** Rewinds to the start of `recording`, paused. */
  load(recording: readonly FlowRecordedMessage[]): void {
    this.stop(0)
    this.reported = -1
    let next = 0
    this.steps = []
    for (const message of recording) {
      if (!message || typeof message !== 'object') continue
      const at = Number(message.at ?? next)
      const start = Number.isFinite(at) && at >= 0 ? at : next
      const end = start + messageDuration(message)
      this.steps.push({ index: this.steps.length, message, start, end })
      next = end + REST
    }
    this.duration = this.steps.reduce((max, { end }) => Math.max(max, end), 0)
  }

  play(): void {
    if (!this.paused || !this.steps.length) return
    if (this.base >= this.duration) {
      this.base = 0
      this.reported = -1
    }
    this.startedAt = performance.now()
    this.schedule()
    this.changed('play')
  }

  pause(): void {
    if (this.paused) return
    this.stop(this.time)
    this.report(this.base >= this.duration ? 'end' : 'pause')
  }

  seek(time: number): void {
    const to = Number.isFinite(time) ? Math.min(this.duration, Math.max(0, time)) : 0
    const ended = !this.paused && to >= this.duration
    this.reported = to || -1
    if (this.paused) this.base = to
    else if (to >= this.duration) this.stop(to)
    else {
      this.base = to
      this.startedAt = performance.now()
      this.schedule()
    }
    this.changed(ended ? 'end' : 'seek')
  }

  /** Reports nothing: the flow does, once it has drawn the new speed. */
  setRate(rate: number): void {
    if (rate === this.rate) return
    if (this.startedAt !== null) {
      this.base = this.time
      this.startedAt = performance.now()
    }
    this.rate = rate
    if (!this.paused) this.schedule()
  }

  /** The messages on their way at this time. */
  active(): FlowStep[] {
    const time = this.time
    return this.steps.filter(({ start, end }) => start <= time && time < end)
  }

  /**
   * The state the run gives each node it touches. A node is `pending` until a message reaches it, `running` while it
   * holds one it will pass on, and `success` once it has; an `error` that reaches it shows until its next message.
   */
  statuses(time = this.time): Map<string, FlowStatus> {
    const moments: { at: number; id: string; status: FlowStatus; sends: boolean }[] = []
    const lastSend = new Map<string, number>()
    const statuses = new Map<string, FlowStatus>()
    for (const { message, start, end } of this.steps) {
      for (const id of [message.source, message.target]) statuses.set(id, 'pending')
      lastSend.set(message.source, Math.max(start, lastSend.get(message.source) ?? 0))
      moments.push({ at: start, id: message.source, status: 'success', sends: true })
      moments.push({ at: end, id: message.target, status: message.kind === 'error' ? 'error' : 'running', sends: false })
    }
    // At the same instant, what a node receives comes before what it sends.
    moments.sort((a, b) => a.at - b.at || Number(a.sends) - Number(b.sends))
    for (const { at, id, status } of moments) {
      if (at > time) break
      statuses.set(id, status === 'running' && (lastSend.get(id) ?? -1) < at ? 'success' : status)
    }
    return statuses
  }

  /** Tells the application where the run is, then what has arrived since the last time. */
  private report(reason: FlowPlaybackReason) {
    // Gathered first: what the application does in answer may load another recording or move the time.
    const { time, reported } = this
    const arrivals = this.steps.filter(({ end }) => end > reported && end <= time).sort((a, b) => a.end - b.end)
    this.reported = time
    this.changed(reason)
    for (const { message } of arrivals) this.arrived(message)
  }

  private stop(time: number) {
    clearTimeout(this.timer)
    this.startedAt = null
    this.base = time
  }

  private schedule() {
    clearTimeout(this.timer)
    const from = this.time
    let next = this.duration
    for (const { start, end } of this.steps) {
      if (start > from && start < next) next = start
      if (end > from && end < next) next = end
    }
    this.timer = setTimeout(() => this.reach(next), Math.min(MAX_WAIT, (next - from) / this.rate))
  }

  private reach(boundary: number) {
    if (this.time < boundary - SLACK * this.rate) return this.schedule()
    // Never short of the boundary, and past it when the timer was late: everything in between has happened too.
    const time = Math.max(boundary, this.time)
    const ended = time >= this.duration
    if (ended) this.stop(this.duration)
    else {
      this.base = time
      this.startedAt = performance.now()
      this.schedule()
    }
    this.report(ended ? 'end' : 'step')
  }
}
