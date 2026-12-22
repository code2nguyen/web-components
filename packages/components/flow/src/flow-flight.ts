import type { FlowMessage, FlowMessageKind } from './flow-types.js'

/** How long a message travels when it names no `duration`, in ms. */
export const MESSAGE_DURATION = 900
/** The longest a timer can wait: past it, it would fire at once. */
const MAX_DURATION = 2 ** 31 - 1
/** Messages alike that leave within this time of each other (ms) share a beam: apart, they would cover one another. */
const JOIN_WINDOW = 120
/** Beams alike on one edge, past which a message joins the last one, if its light covers most of the message's trip. */
const MAX_CHIPS = 6

/** One beam travelling along an edge, carrying one message or several alike. */
export interface FlowChip {
  key: number
  /** Key of the edge it travels on. */
  edge: string
  /** Whether it travels from the edge's target to its source. */
  back: boolean
  kind: FlowMessageKind
  color?: string
  duration: number
  messages: FlowMessage[]
}

interface Beam {
  chip: FlowChip
  start: number
}

interface Trip {
  beam: Beam
  message: FlowMessage
  timer: ReturnType<typeof setTimeout>
  settle: (arrived: boolean) => void
}

const KINDS = new Set<FlowMessageKind>(['event', 'request', 'response', 'error'])

/**
 * The messages on their way. Arrival runs on a timer, not on the end of the animation: a hidden tab, a flow out of
 * view and reduced motion draw no movement, and an application that awaits `send()` must go on all the same. Every
 * message has a timer of its own, whatever beam it is drawn on, and a beam stays until its last message arrives.
 */
export class FlowFlight {
  private beams: Beam[] = []
  private readonly trips = new Set<Trip>()
  private nextKey = 0

  constructor(
    private readonly changed: () => void,
    private readonly arrived: (message: FlowMessage) => void,
  ) {}

  get chips(): FlowChip[] {
    return this.beams.map((beam) => beam.chip)
  }

  /** Label priority is independent of the order of the animated paths, which must stay in place. */
  get chipsByLastSend(): FlowChip[] {
    // A later send can join an earlier beam. Keep the last send still in flight last, so its label wins.
    const chips = new Set<FlowChip>()
    for (const { beam } of this.trips) {
      chips.delete(beam.chip)
      chips.add(beam.chip)
    }
    return [...chips]
  }

  send(message: FlowMessage, edge: string, back: boolean): Promise<boolean> {
    const chip = chipOf(message, this.nextKey, edge, back)
    const { kind, color, duration } = chip
    const start = performance.now()
    const alike = this.beams.filter(({ chip }) => chip.edge === edge && chip.back === back && chip.kind === kind && chip.color === color)
    let beam = alike[alike.length - 1]
    const together = beam && start - beam.start < JOIN_WINDOW && beam.chip.duration === duration
    // Time the message would travel after the light of the last beam is gone.
    const unlit = beam ? start + duration - (beam.start + beam.chip.duration) : 0
    if (beam && (together || alike.length >= MAX_CHIPS) && unlit <= duration / MAX_CHIPS) {
      beam.chip.messages.push(message)
    } else {
      this.nextKey++
      beam = { chip, start }
      this.beams.push(beam)
    }
    return new Promise((settle) => {
      const trip: Trip = { beam, message, settle, timer: setTimeout(() => this.land(trip), duration) }
      this.trips.add(trip)
      this.changed()
    })
  }

  /** Drops the messages on edges that are gone; their promises resolve to `false`. */
  keepOnly(edges: ReadonlySet<string>) {
    this.drop((edge) => !edges.has(edge))
  }

  clear() {
    if (!this.trips.size) return
    this.drop(() => true)
    this.changed()
  }

  private land(trip: Trip) {
    const { beam, message } = trip
    this.trips.delete(trip)
    const { messages } = beam.chip
    messages.splice(messages.indexOf(message), 1)
    if (!messages.length) this.beams = this.beams.filter((other) => other !== beam)
    this.changed()
    this.arrived(message)
    trip.settle(true)
  }

  private drop(gone: (edge: string) => boolean) {
    this.beams = this.beams.filter(({ chip }) => !gone(chip.edge))
    for (const trip of [...this.trips]) {
      if (!gone(trip.beam.chip.edge)) continue
      clearTimeout(trip.timer)
      this.trips.delete(trip)
      trip.settle(false)
    }
  }
}

/** How long `message` travels, in ms: its own `duration` when it is usable. */
export function messageDuration({ duration }: FlowMessage): number {
  const wanted = Number(duration ?? MESSAGE_DURATION)
  return Number.isFinite(wanted) && wanted >= 0 ? Math.min(wanted, MAX_DURATION) : MESSAGE_DURATION
}

/** The beam that draws `message` on `edge`. */
export function chipOf(message: FlowMessage, key: number, edge: string, back: boolean): FlowChip {
  const kind = message.kind && KINDS.has(message.kind) ? message.kind : 'event'
  // It ends up in a style attribute and may come from data: a second declaration does not get through. What a `var()`
  // stands for is unknown here; the style sheet reads the value through `color`, which takes only a colour.
  const color = message.color && CSS.supports('color', message.color) ? message.color : undefined
  return { key, edge, back, kind, color, duration: messageDuration(message), messages: [message] }
}

/** From one beam to the next on the busiest edge, in canvas pixels. */
const MIN_GAP = 44
/** Steps from the densest stream to the sparsest. */
const GAP_STEPS = 6

/** A usable `rate`: a finite number above 0, else 0. */
export const rateOf = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0)

/**
 * Distance between the beams of an edge with `rate`, where `max` is the highest rate of the flow. It follows the square
 * root of the ratio, so an edge with a hundredth of the traffic still shows some. It moves in steps, one each time the
 * traffic halves: a stream jumps when its gap changes, which live rates would otherwise do at every update.
 */
export const trafficGap = (rate: number, max: number): number => Math.round(MIN_GAP * 2 ** (Math.min(GAP_STEPS, Math.round(Math.log2(max / rate))) / 2))
