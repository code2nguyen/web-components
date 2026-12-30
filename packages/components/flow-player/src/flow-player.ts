import { LitElement, html, isServer, nothing, svg, unsafeCSS, type PropertyValues } from 'lit'
import { state } from 'lit/decorators.js'
import { guard } from 'lit/directives/guard.js'
import type { Flow, FlowPlaybackState, FlowStep } from '@c2n/flow'
import { SlotPresenceController } from '@c2n/core/dom-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { property } from '@c2n/core/lit-helper.js'
import { announce } from '@c2n/core/live-region.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { flowPlayerMessages } from './messages.js'
import styles from './flow-player.scss?inline'

export { flowPlayerMessages } from './messages.js'

/** The speeds the speed button goes through. */
const SPEEDS = [0.5, 1, 2]

/** The elements a player drives. */
const FLOWS = ['c2-flow', 'c2-flow-editor']

const EMPTY: FlowPlaybackState = { time: 0, duration: 0, paused: true, playbackRate: 1, step: -1, steps: [] }

const ICONS = {
  play: svg`<path d="M7 4.5v15l12-7.5z" />`,
  pause: svg`<path d="M6 4h4v16H6zM14 4h4v16h-4z" />`,
  replay: svg`<path d="M12 5V1.5L6.5 6 12 10.5V7a5.5 5.5 0 1 1-5.5 5.5h-2A7.5 7.5 0 1 0 12 5z" />`,
  previous: svg`<path d="M6 5h2.5v14H6zM19 5v14L9.5 12z" />`,
  next: svg`<path d="M15.5 5H18v14h-2.5zM5 5v14l9.5-7z" />`,
}

/** One stop of the player: the messages that leave at the same moment. */
interface Stop {
  start: number
  /** A moment when all of them are on their way, and none of the next stop is. */
  rest: number
  steps: FlowStep[]
}

/** Handed to `renderStep`. */
export interface FlowPlayerStepContext {
  /** A message of the current step, with its times. */
  step: FlowStep
  /** The step's place in the run, from 1. Messages that leave at the same moment are one step. */
  position: number
  /** How many steps the run has. */
  total: number
  /** Label of the node the message leaves. */
  source: string
  /** Label of the node it goes to. */
  target: string
}

/** Returns what shows about the current step: a Lit template, a DOM node or a string. */
export type FlowPlayerStepRenderer = (context: FlowPlayerStepContext) => unknown

/**
 * The control bar of a recorded run in a `c2-flow` (or a `c2-flow-editor`): play, pause, step by step, a seek bar and the speed, with a
 * sentence about the current step. Use it to show how an order goes through a pipeline, to walk through an incident or
 * a trace, or to explain an architecture one call at a time.
 *
 * Give the flow its `recording` and name the flow in `for` (its `id`, in the same document or shadow root; it may come
 * later). The player keeps no state of its own: it drives the flow's `play()`, `pause()`, `seek()` and
 * `playbackRate`, and follows it when the application calls them. Without a recording its controls are disabled.
 *
 * The text shows the message's label, the two nodes and its `note`; `renderStep` draws it instead. Messages that leave
 * at the same moment are one step, and show together. Space on the seek
 * bar plays and pauses, the arrow keys go from step to step, Home and End go to the start and the end. A step the user goes to is
 * announced; steps that play by themselves are not.
 *
 * @tag c2-flow-player
 *
 * @references for c2-flow | c2-flow-editor
 *
 * @slot actions - Commands the application adds after the controls, such as a `c2-select` that picks another run.
 *
 * @csspart controls - The row of controls.
 * @csspart play - The play and pause button.
 * @csspart previous - The button that goes back a step. Hide it with `::part(previous) { display: none }`.
 * @csspart next - The button that goes on a step. Hide it with `::part(next) { display: none }`.
 * @csspart seek - The seek bar.
 * @csspart count - The step count, such as "3 / 7".
 * @csspart speed - The speed button. Hide it with `::part(speed) { display: none }`.
 * @csspart step - The text about the current step.
 * @csspart actions - The wrapper of the `actions` slot.
 *
 * @cssproperty {length} [--c2-flow-player--width=100%]
 * @cssproperty {color} [--c2-flow-player--background-color=#ffffff]
 * @cssproperty {border} [--c2-flow-player--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-flow-player--border-radius=8px]
 * @cssproperty {padding} [--c2-flow-player--padding=8px 12px]
 * @cssproperty {length} [--c2-flow-player--gap=8px] - Space between the controls, and between them and the text.
 * @cssproperty {color} [--c2-flow-player--color=#18181b]
 * @cssproperty {length} [--c2-flow-player__play--size=36px] - Width and height of the play button.
 * @cssproperty {color} [--c2-flow-player__play--background-color=rgb(2, 101, 220)]
 * @cssproperty {color} [--c2-flow-player__play--color=#ffffff] - The play and pause icon.
 * @cssproperty {length} [--c2-flow-player__button--size=32px] - Width and height of the previous and next buttons.
 * @cssproperty {color} [--c2-flow-player__button--color=#18181b] - The previous and next icons.
 * @cssproperty {color} [--c2-flow-player__button__hover--background-color=#f4f4f5]
 * @cssproperty {length} [--c2-flow-player__track--height=4px]
 * @cssproperty {color} [--c2-flow-player__track--background-color=#e4e4e7] - The part of the run still to play.
 * @cssproperty {color} [--c2-flow-player__track__played--background-color=rgb(2, 101, 220)] - The part already played.
 * @cssproperty {length} [--c2-flow-player__thumb--size=14px] - Width and height of the thumb.
 * @cssproperty {color} [--c2-flow-player__mark--background-color=#a1a1aa] - The marks where each step starts.
 * @cssproperty {color} [--c2-flow-player__count--color=#71717a]
 * @cssproperty {font-size} [--c2-flow-player__count--font-size=12px]
 * @cssproperty {color} [--c2-flow-player__speed--background-color=#f4f4f5]
 * @cssproperty {color} [--c2-flow-player__speed--color=#18181b]
 * @cssproperty {font-size} [--c2-flow-player__speed--font-size=12px]
 * @cssproperty {font-size} [--c2-flow-player__step--font-size=14px]
 * @cssproperty {length} [--c2-flow-player__step--min-height=42px] - Height kept for the text, so the page does not move from step to step.
 * @cssproperty {color} [--c2-flow-player__route--color=#71717a] - The two nodes of the current message.
 * @cssproperty {outline} [--c2-flow-player__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {opacity} [--c2-flow-player__disabled--opacity=0.38]
 */
@customElement('c2-flow-player')
export class FlowPlayer extends LitElement {
  static override styles = unsafeCSS(styles)

  /** `id` of the `c2-flow` to play, in the same document or shadow root. */
  @property() for = ''

  /** Names the player for screen readers, such as "Order 1042". Empty falls back to "Playback". */
  @property() label = ''

  /** Draws the text about each message of the current step, in place of the label, the two nodes and the note; see {@link FlowPlayerStepRenderer}. */
  @property({ attribute: false }) renderStep: FlowPlayerStepRenderer | undefined = undefined

  @state() private playback: FlowPlaybackState = EMPTY

  private readonly internals = this.attachInternals()
  private readonly msg = new LocalizeController(this, flowPlayerMessages)
  private readonly slots = new SlotPresenceController(this, ['actions'])
  private flow: Flow | null = null
  private observer?: MutationObserver
  private frame = 0

  override connectedCallback(): void {
    super.connectedCallback()
    // The flow may be added after the player, replaced, or given its id later.
    this.observer = new MutationObserver(() => {
      // Not before the first render: it has to match what a server drew, which knows no flow.
      if (this.hasUpdated) this.connect()
    })
    this.observer.observe(this.getRootNode(), { childList: true, subtree: true, attributeFilter: ['id'] })
    if (this.hasUpdated) this.connect()
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.observer?.disconnect()
    this.release()
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!isServer && changed.has('for')) this.connect()
  }

  protected override updated(): void {
    this.internals.role = 'group'
    this.internals.ariaLabel = this.label || this.msg.t('label')
  }

  /** Follows the flow named by `for`, once it is there and defined. */
  private connect() {
    const root = this.getRootNode() as Document | ShadowRoot
    const named = this.for && this.isConnected ? root.getElementById?.(this.for) : null
    const found = named && FLOWS.includes(named.localName) ? (named as Flow) : null
    if (found === this.flow) return
    this.release()
    if (!found) return
    this.flow = found
    this.flow.addEventListener('playback-change', this.read)
    // Before the element is defined it has no playback: read it once it has, unless another flow took its place.
    void customElements.whenDefined(found.localName).then(() => {
      if (this.flow === found) this.read()
    })
  }

  private release() {
    cancelAnimationFrame(this.frame)
    this.flow?.removeEventListener('playback-change', this.read)
    this.flow = null
    this.playback = EMPTY
  }

  private readonly read = () => {
    cancelAnimationFrame(this.frame)
    this.playback = this.flow?.playback ?? EMPTY
    // Between two events only the seek bar moves.
    if (!this.playback.paused) this.frame = requestAnimationFrame(this.read)
  }

  private get ended() {
    const { paused, time, duration } = this.playback
    return paused && duration > 0 && time >= duration
  }

  private readonly toggle = () => {
    // Its own state, not the last one read: a flow not drawn yet reports nothing.
    if (this.flow?.playback?.paused) this.flow.play()
    else this.flow?.pause()
  }

  private get stops(): Stop[] {
    const stops: Stop[] = []
    for (const step of [...this.playback.steps].sort((a, b) => a.start - b.start || a.index - b.index)) {
      const last = stops[stops.length - 1]
      if (last?.start === step.start) last.steps.push(step)
      else stops.push({ start: step.start, rest: step.start, steps: [step] })
    }
    stops.forEach((stop, index) => {
      stop.rest = (stop.start + Math.min(stops[index + 1]?.start ?? Infinity, ...stop.steps.map(({ end }) => end))) / 2
    })
    return stops
  }

  /** The place of the current stop, or -1 before the first message leaves. */
  private placeIn(stops: Stop[]): number {
    const next = stops.findIndex(({ start }) => start > this.playback.time)
    return next < 0 ? stops.length - 1 : next - 1
  }

  /** Goes to the step before or after the current one, or past them to the start or the end of the run. */
  private go(by: 1 | -1) {
    const { paused, duration } = this.playback
    const stops = this.stops
    if (!stops.length || (by > 0 && this.ended)) return
    const place = this.placeIn(stops)
    // The step before the end of the run is the last one.
    const next = by < 0 && this.ended && stops[place].rest < duration ? place : place + by
    const stop = stops[next]
    if (!stop) {
      this.flow?.seek(by < 0 ? 0 : duration)
      return
    }
    // At rest a message shows halfway along its edge; a run that plays goes on from the step's start.
    this.flow?.seek(paused ? stop.rest : stop.start)
    this.say(stop, next + 1, stops.length)
  }

  private readonly cycleSpeed = () => {
    if (!this.flow) return
    this.flow.playbackRate = SPEEDS.find((speed) => speed > this.playback.playbackRate) ?? SPEEDS[0]
  }

  private readonly handleSeek = (event: Event) => {
    this.flow?.seek(Number((event.target as HTMLInputElement).value))
  }

  private readonly handleSeekKey = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const rtl = getComputedStyle(this).direction === 'rtl'
    const keys: Record<string, () => void> = {
      ' ': this.toggle,
      ArrowUp: () => this.go(1),
      ArrowDown: () => this.go(-1),
      ArrowRight: () => this.go(rtl ? -1 : 1),
      ArrowLeft: () => this.go(rtl ? 1 : -1),
      Home: () => this.flow?.seek(0),
      End: () => this.flow?.seek(this.playback.duration),
    }
    const act = keys[event.key]
    if (!act) return
    event.preventDefault()
    // Held down, Space would play and pause in turn.
    if (event.key === ' ' && event.repeat) return
    act()
  }

  /** The label of a node, or its id when the flow has no such node. */
  private nameOf(id: string): string {
    return this.flow?.nodes?.find((node) => node.id === id)?.label ?? id
  }

  /** Reads out the step the user has just gone to. */
  private say({ steps }: Stop, position: number, total: number) {
    const texts = steps.flatMap(({ message: { label, source, target, note } }) => [label, this.msg.t('route', this.nameOf(source), this.nameOf(target)), note])
    announce([this.msg.t('position', position, total), ...texts].filter(Boolean).join('. '))
  }

  private icon(name: keyof typeof ICONS) {
    return html`<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`
  }

  private renderMessage(step: FlowStep, position: number, total: number) {
    const { label, note } = step.message
    const source = this.nameOf(step.message.source)
    const target = this.nameOf(step.message.target)
    if (this.renderStep) return this.renderStep({ step, position, total, source, target })
    return html`<div class="title">
        ${label ? html`<strong>${label}</strong>` : nothing}
        <span class="route" aria-hidden="true">${this.msg.t('drawnRoute', source, target)}</span>
        <span class="hidden">${this.msg.t('route', source, target)}</span>
      </div>
      ${note ? html`<div class="note">${note}</div>` : nothing}`
  }

  override render() {
    const { time, duration, paused, playbackRate, steps } = this.playback
    const stops = this.stops
    const off = !stops.length
    const place = this.placeIn(stops) + 1
    const total = stops.length
    const name = !paused ? 'pause' : this.ended ? 'replay' : 'play'
    const played = duration ? (time / duration) * 100 : 0
    const speed = this.msg.t('rate', new Intl.NumberFormat(this.msg.locale).format(playbackRate))
    // The text is drawn once per step, not on every frame: `renderStep` may return an element of its own.
    // At either end a step button is `aria-disabled`: a disabled one would lose the focus of the user who got there with it.
    return html`<div class="player">
      <div class="controls" part="controls">
        <button
          class="button"
          part="previous"
          type="button"
          aria-label=${this.msg.t('previous')}
          ?disabled=${off}
          aria-disabled=${!off && time === 0 ? 'true' : nothing}
          @click=${() => this.go(-1)}
        >
          ${this.icon('previous')}
        </button>
        <button class="play" part="play" type="button" aria-label=${this.msg.t(name)} ?disabled=${off} @click=${this.toggle}>${this.icon(name)}</button>
        <button
          class="button"
          part="next"
          type="button"
          aria-label=${this.msg.t('next')}
          ?disabled=${off}
          aria-disabled=${this.ended ? 'true' : nothing}
          @click=${() => this.go(1)}
        >
          ${this.icon('next')}
        </button>
        <div class="seek" part="seek" style=${`--_played: ${played}%`}>
          ${stops.map(({ start }) => html`<span class="mark" style=${`--_at: ${duration ? start / duration : 0}`}></span>`)}
          <input
            type="range"
            min="0"
            max=${duration || 1}
            step="any"
            .value=${String(time)}
            ?disabled=${off}
            aria-label=${this.msg.t('seek')}
            aria-valuetext=${this.msg.t('position', place, total)}
            @input=${this.handleSeek}
            @keydown=${this.handleSeekKey}
          />
        </div>
        <span class="count" part="count" aria-hidden="true">${this.msg.t('count', place, total)}</span>
        <button class="speed" part="speed" type="button" aria-label=${this.msg.t('speed', speed)} ?disabled=${off} @click=${this.cycleSpeed}>${speed}</button>
        <div class="actions" part="actions" ?hidden=${!this.slots.has('actions')}>
          <slot name="actions" @slotchange=${this.slots.handleSlotChange}></slot>
        </div>
      </div>
      <div class="step" part="step">
        ${guard([steps, place, this.renderStep, this.flow?.nodes, this.msg.t('route', '', ''), this.msg.t('drawnRoute', '', '')], () => stops[place - 1]?.steps.map((step) => this.renderMessage(step, place, total)))}
      </div>
    </div>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-flow-player': FlowPlayer
  }
}
