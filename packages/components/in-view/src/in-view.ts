import { LitElement, html, unsafeCSS, type PropertyValues } from 'lit'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import styles from './in-view.scss?inline'

/** Events fired by {@link InView}, keyed for `addEventListener`. */
export interface InViewEventMap {
  enter: CustomEvent<{ ratio: number }>
  leave: CustomEvent<{ ratio: number }>
}

export interface InView {
  addEventListener: TypedAddEventListener<InView, InViewEventMap>
  removeEventListener: TypedRemoveEventListener<InView, InViewEventMap>
}

/**
 * Reacts when its content scrolls into view, like Web Awesome's intersection observer, Framer Motion's `whileInView`
 * and the "load more" sentinels of feeds: `enter` fires when it comes into view, `leave` when it goes, each with the
 * ratio of it that shows.
 *
 * `threshold` is how much of it must show (0 to 1), `root-margin` grows or shrinks the viewport (`"200px"` to start
 * loading before it shows), and `once` stops watching after the first entry, for a reveal or a one-time load.
 * Content inside a scrolling container (a `c2-scroll-area`) is clipped by it, so it counts as in view only where the
 * container shows it; `root-margin` applies to the page's viewport, not to that container's edge.
 *
 * Its state is a CSS custom state, never a written attribute: style it with `c2-in-view:state(in-view)`, or let the
 * built-in reveal do it: set `--c2-in-view__hidden--opacity: 0` and `--c2-in-view__hidden--transform:
 * translateY(16px)` and the content fades and rises as it enters. There is no motion under `prefers-reduced-motion`.
 *
 * @tag c2-in-view
 *
 * @slot - The content that is watched.
 *
 * @event {CustomEvent<{ ratio: number }>} enter - Fired when it comes into view. Does not bubble.
 * @event {CustomEvent<{ ratio: number }>} leave - Fired when it goes out of view. Does not bubble.
 *
 * @cssproperty {opacity} [--c2-in-view__hidden--opacity=1] - The content's opacity while out of view: 0 makes it fade in.
 * @cssproperty {transform} [--c2-in-view__hidden--transform=none] - Its transform while out of view (`translateY(16px)`, `scale(0.96)`).
 * @cssproperty {duration} [--c2-in-view--transition-duration=500ms]
 * @cssproperty {easing} [--c2-in-view--transition-timing-function=cubic-bezier(0.2, 0.7, 0.2, 1)]
 * @cssproperty {duration} [--c2-in-view--transition-delay=0ms] - Staggers a row of reveals.
 */
@customElement('c2-in-view')
export class InView extends LitElement {
  static override styles = unsafeCSS(styles)

  /** How much of it must show to count as in view, from 0 (any of it) to 1 (all of it). */
  @property({ type: Number }) threshold = 0

  /** Grows or shrinks the viewport, as CSS margins (`"200px"`, `"0px 0px -20% 0px"`). */
  @property({ attribute: 'root-margin' }) rootMargin = '0px'

  /** Stops watching after the first entry. */
  @property({ type: Boolean }) once = false

  /** Stops watching: no `enter` or `leave` fires while it is set, and watching resumes when it is removed. */
  @property({ type: Boolean, reflect: true }) disabled = false

  private readonly internals = this.attachInternals()
  private observer: IntersectionObserver | null = null
  private entered = false
  private seen = false
  private resize: ResizeObserver | null = null
  /** Set for an element the application moves in its own way, which the box cannot undo. */
  private watchesItself = false
  /** In view, its reveal over: it stands where it will be, and is watched itself. */
  private resting = false
  /** How much of the watched box can show at most, where the element cuts it (`overflow: hidden`). */
  private reach = 1

  /** Whether it is in view now. */
  get inView(): boolean {
    return this.entered
  }

  override connectedCallback(): void {
    super.connectedCallback()
    // The first observe runs after the first update; this one is for an element moved in the page.
    if (this.hasUpdated) this.observe()
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.observer?.disconnect()
    this.observer = null
    this.resize?.disconnect()
    this.resize = null
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has('threshold') || changed.has('rootMargin') || changed.has('disabled') || changed.has('once')) {
      this.watchesItself = false
      this.observe()
    }
  }

  /**
   * The box to watch: the element, or the one in it that stands still while a reveal moves the element. `null` for a
   * move that cannot be undone, or that takes the box out of an element that cuts its content.
   */
  private stillBox(): HTMLElement | null {
    const { states } = this.internals
    const still = this.renderRoot.querySelector<HTMLElement>('.still')
    this.reach = 1
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Nothing moves then.
      states.delete('moves')
      return null
    }
    states.add('moves')
    let matrix = new DOMMatrix()
    if (still) {
      // As large as the element, its border included: a percentage counts in that size. Read from the box itself, which
      // takes its place at once, without a transition.
      const frame = getComputedStyle(this)
      still.style.inset = ['Top', 'Right', 'Bottom', 'Left'].map((side) => `-${frame[`border${side}Width` as 'borderTopWidth']}`).join(' ')
      still.style.transition = 'none'
      still.style.transform = 'var(--c2-in-view__hidden--transform)'
      matrix = new DOMMatrix(getComputedStyle(still).transform)
      still.style.transform = ''
    }
    const inverse = matrix.inverse()
    // A shape of its own (`clip-path`) says nothing of how much of the box it leaves.
    if (!still || matrix.isIdentity || Number.isNaN(inverse.a) || getComputedStyle(this).clipPath !== 'none') {
      states.delete('moves')
      if (still) still.style.transition = ''
      return null
    }
    still.style.setProperty('--_still', inverse.toString())
    void getComputedStyle(still).transform
    still.style.transition = ''
    const { overflowX, overflowY, contain, contentVisibility } = getComputedStyle(this)
    if (overflowX !== 'visible' || overflowY !== 'visible' || contentVisibility === 'auto' || /paint|content|strict/.test(contain)) {
      const { offsetWidth: width, offsetHeight: height } = this
      const moved = matrix.transformPoint(new DOMPoint(0, 0))
      const end = matrix.transformPoint(new DOMPoint(width, height))
      const overlap = (from: number, to: number, room: number) => Math.max(0, Math.min(to, room) - Math.max(from, 0)) / (room || 1)
      // It cuts at the inner edge of its border.
      const { clientLeft: left, clientTop: top } = this
      this.reach =
        overlap(moved.x + left, end.x - (width - left - this.clientWidth), width) * overlap(moved.y + top, end.y - (height - top - this.clientHeight), height)
      if (this.reach < 0.05) {
        states.delete('moves')
        this.reach = 1
        return null
      }
    }
    return still
  }

  /** Whether the box undoes the move of the element at this moment. */
  private standsStill(box: Element): boolean {
    const move = new DOMMatrix(getComputedStyle(this).transform).multiply(new DOMMatrix(getComputedStyle(box).transform))
    const near = (value: number, wanted: number, by: number) => Math.abs(value - wanted) < by
    return near(move.a, 1, 0.01) && near(move.d, 1, 0.01) && near(move.b, 0, 0.01) && near(move.c, 0, 0.01) && near(move.e, 0, 1) && near(move.f, 0, 1)
  }

  private get reveals(): Animation[] {
    return this.getAnimations().filter((animation) => animation instanceof CSSTransition && animation.transitionProperty === 'transform')
  }

  /** Once the reveal has run, the box is not needed until it leaves. */
  private async rest(): Promise<void> {
    for (let running = this.reveals; running.length; running = this.reveals) await Promise.allSettled(running.map((reveal) => reveal.finished))
    if (!this.entered || this.resting) return
    this.resting = true
    if (this.observer) this.observe()
    else this.internals.states.delete('moves')
  }

  private get usedThreshold(): number {
    const threshold = Number.isFinite(this.threshold) ? Math.min(1, Math.max(0, this.threshold)) : 0
    return this.reach < 1 ? Math.min(threshold, this.reach * 0.95) : threshold
  }

  private observe(): void {
    this.observer?.disconnect()
    this.observer = null
    this.resize?.disconnect()
    this.resize = null
    const watching = !this.disabled && !(this.once && this.seen) && typeof IntersectionObserver !== 'undefined'
    // Not watched, and never seen: the reveal must not leave the content hidden for good.
    if (!watching && !this.entered) this.internals.states.add('unwatched')
    else this.internals.states.delete('unwatched')
    const target = (watching && !this.watchesItself && !this.resting && this.stillBox()) || this
    // Positioned only while its own box is watched: at rest its content is placed as in any other element.
    if (target === this) this.internals.states.delete('moves')
    if (!watching) return
    const threshold = this.usedThreshold
    let rootMargin = this.rootMargin || '0px'
    try {
      this.observer = new IntersectionObserver((entries) => this.handle(entries), { threshold, rootMargin })
    } catch {
      // A malformed margin: watch with none rather than not at all.
      rootMargin = '0px'
      this.observer = new IntersectionObserver((entries) => this.handle(entries), { threshold, rootMargin })
    }
    this.observer.observe(target)
    if (target === this) return
    // A percentage of the size, and the centre a scale turns around, change with the size.
    let first = true
    this.resize = new ResizeObserver(() => {
      if (first) first = false
      // Another box, or less of it to show: the observer is made anew.
      else if ((this.stillBox() ?? this) !== target || this.usedThreshold !== threshold) this.observe()
    })
    this.resize.observe(this)
  }

  private handle(entries: IntersectionObserverEntry[]): void {
    const entry = entries[entries.length - 1]
    if (!entry) return
    // The transform came later (a stylesheet, a class), or the element had no box to measure it in (a closed tab).
    if (entry.target === this && !this.watchesItself && !this.entered && this.stillBox()) {
      this.observe()
      return
    }
    // While the reveal runs, the two moves can be a frame apart, and that frame says nothing: ask again.
    if (entry.target !== this && !this.standsStill(entry.target)) {
      if (!this.reveals.length) {
        // The move is another one by now (a class, a window unit), or not the one of the variable at all (an animation
        // of the application).
        this.stillBox()
        if (!this.standsStill(entry.target)) this.watchesItself = true
        this.observe()
        return
      }
      this.observer?.unobserve(entry.target)
      this.observer?.observe(entry.target)
      return
    }
    const threshold = this.usedThreshold
    // isIntersecting is true for a zero-area touch; with a threshold, the ratio has to reach it.
    const inside = entry.isIntersecting && entry.intersectionRatio >= threshold
    if (inside === this.entered) return
    this.entered = inside
    if (!inside && this.resting) {
      // While it is still at rest: the box then moves together with the element, and it can enter again at any moment.
      this.resting = false
      this.observe()
    }
    if (inside) this.internals.states.add('in-view')
    else this.internals.states.delete('in-view')
    const ratio = Math.round(entry.intersectionRatio * 1000) / 1000
    // Not bubbling: an in-view nested in another does not fire the outer one's listeners.
    const options = { detail: { ratio } }
    this.dispatchEvent(inside ? new CustomEvent('enter', options) : new CustomEvent('leave', options))
    if (inside && this.once) {
      this.seen = true
      this.observer?.disconnect()
      this.observer = null
      this.resize?.disconnect()
      this.resize = null
    }
    if (inside) void this.rest()
  }

  override render() {
    return html`<span class="still" aria-hidden="true"></span><slot></slot>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-in-view': InView
  }
}
