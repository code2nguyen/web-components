import { isServer, type ReactiveController } from 'lit'
import type { SlotReplayHost } from '../lit-helper.js'

const iso = (date: Date) =>
  `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/**
 * The day a calendar calls today, on a page that may have been drawn on another one: a server in another time zone, or a
 * site that was built last month. The first render in the browser must write what the server wrote, so `today` is the
 * server's day until the component has hydrated. Then it is the visitor's, and the component renders again.
 *
 * Write `data-clock=${this.clock.today}` on an element of the shadow root, which is how the browser learns the server's
 * day, and take every "today" of a render from `today`. Construct it as a class field, like `SlotReplayController`.
 *
 * ```ts
 * private readonly clock = new ClockController(this, () => this.showToday())
 * ```
 */
export class ClockController implements ReactiveController {
  readonly #host: SlotReplayHost
  readonly #onTurn: (() => void) | undefined
  #drawn: string | undefined

  /** `onTurn`: called once when the server's day was not the visitor's, to bring a view that starts at today to the right place. */
  constructor(host: SlotReplayHost, onTurn?: () => void) {
    this.#host = host
    this.#onTurn = onTurn
    if (!isServer) this.#drawn = host.shadowRoot?.querySelector<HTMLElement>('[data-clock]')?.dataset.clock
    host.addController(this)
  }

  /** Today as `YYYY-MM-DD`. */
  get today(): string {
    return this.#drawn ?? iso(new Date())
  }

  hostUpdated(): void {
    const drawn = this.#drawn
    if (drawn === undefined) return
    void this.#host.updateComplete.then(() => {
      if (this.#drawn === undefined) return
      this.#drawn = undefined
      if (drawn === this.today) return
      this.#onTurn?.()
      this.#host.requestUpdate()
    })
  }
}
