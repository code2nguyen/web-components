/**
 * Tells a reported `invalid` event from a silent one.
 *
 * The browser fires `invalid` on every failing control both when it reports the form (a submit attempt,
 * `form.reportValidity()`, `form.requestSubmit()`) and when a page only asks (`form.checkValidity()`, which a page may
 * run on load or on each edit to enable its submit button). A control that shows its errors on the bare event shows
 * them all on that silent check too; native `:user-invalid` does not. `onReportedInvalid` runs its callback only for a
 * report:
 *
 * - while `reportValidity()` (of a form, a native control or `ElementInternals`, which every form-associated custom
 *   element reports through) or `form.requestSubmit()` runs, until the form's `submit` event (a `novalidate` form's
 *   own `submit` handlers check it themselves, and still count): `observeSubmitAttempts()`
 *   wraps those methods once per page, and the wrappers only count the call before handing it to the original;
 * - after a click on a native submit button, or an Enter that submits a form without one, once that event's dispatch
 *   is over and nothing cancelled it: the browser validates then, after every handler of the page has run (one that
 *   stopped the event's propagation included), until the form's `submit` event (the end of its dispatch, for a
 *   `novalidate` form) or a zero-delay timer, whichever comes first.
 *
 * The listeners are on `window` and on the shadow root of each element that calls `observeSubmitAttempts(this)`, in
 * the capture phase: a page listener on `window` registered earlier that calls `stopImmediatePropagation()` can still
 * hide a gesture in the document. A reference to `requestSubmit` or `reportValidity` saved before the wrapping is not
 * counted.
 *
 * Nothing runs at module load, so the module is safe to import on the server. The listeners and the wrappers are
 * installed once per page and shared by every copy of this module, and are never removed: they belong to the page,
 * not to the element whose `connectedCallback()` happened to install them (the one exception to removing in
 * `disconnectedCallback()` what `connectedCallback()` adds).
 */

import { isComposingKey } from './dom-helper.js'

/**
 * Input types that block implicit submission: Enter in one of them submits a form that has only one. Measured in
 * Chromium, Firefox and WebKit: a native date, time, month, week or datetime-local picker neither submits on Enter nor
 * blocks it, and a type the engine does not support (`month` in Firefox) reads back as `text`.
 */
const IMPLICIT_SUBMIT_TYPES = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number'])

interface Report {
  /** The form reported (`form.reportValidity()`, `requestSubmit()`). */
  form?: HTMLFormElement
  /**
   * The control reported, for a control's own `reportValidity()`: the native control itself, or for
   * `ElementInternals` (which does not know its element) the first one the call fires `invalid` on.
   */
  control?: Element | null
  /** Set once the form's `submit` event fires after the browser validated it: a check from a `submit` handler is silent. */
  done: boolean
}

interface Gesture {
  event: Event
  form: HTMLFormElement
  /** The `keypress` that followed a `keydown`: cancelling it cancels the implicit submission too. */
  keypress?: Event
  /** Set once the page's `keypress` listeners have run: until then, a check they run is silent. */
  keypressHandled?: boolean
  /** The `submit` of a `novalidate` form: the attempt goes on through its handlers, and ends with its dispatch. */
  submit?: Event
}

/** Shared by every copy of `@c2n/core` on the page, so the methods are wrapped and the listeners added once. */
interface State {
  reports: Report[]
  gestures: Gesture[]
  clearing: boolean
  /**
   * Shadow roots this module listens to as well as `window`: `submit` and `invalid` do not leave a shadow root, and
   * nothing in a closed one is on the path `window` sees.
   */
  watched: WeakSet<Node>
  /** Adds the listeners to `window` or a shadow root. */
  listen: (target: Window | ShadowRoot) => void
  /**
   * Forms whose checks are silent for now, whatever the attempt (`whileSilent`), each with the number of reports
   * running when it went silent: a report started since (`form.reportValidity()` in the handler) still counts.
   */
  silent: Map<HTMLFormElement, number>
}

const STATE_KEY = Symbol.for('c2n.submit-attempt')

function state(): State | undefined {
  return (globalThis as { [STATE_KEY]?: State })[STATE_KEY]
}

function formOf(node: Element): HTMLFormElement | null {
  if (node instanceof HTMLFormElement) return node
  // A control with a `form` property says which form owns it, `null` included (a `form` attribute naming none).
  if ('form' in node) return node.form instanceof HTMLFormElement ? node.form : null
  return node.closest('form')
}

/** Whether the control belongs to the form, also when it is tied to it by a `form` attribute and has no `form` getter. */
function inForm(control: Element, form: HTMLFormElement): boolean {
  return formOf(control) === form || Array.prototype.includes.call(form.elements, control)
}

/**
 * The browser validates right after the gesture's dispatch, in the same task; a `submit` ends the gesture sooner. Until
 * then, it lasts until a zero-delay timer: a check the page runs before that (an animation frame of a form that failed
 * to submit) counts too.
 */
function clearAtTaskEnd(current: State) {
  if (current.clearing) return
  current.clearing = true
  setTimeout(() => {
    current.gestures = []
    current.clearing = false
  })
}

function isSubmitButton(node: EventTarget): node is HTMLButtonElement | HTMLInputElement {
  return (node instanceof HTMLButtonElement || node instanceof HTMLInputElement) && (node.type === 'submit' || node.type === 'image')
}

/**
 * A form the browser validated submits, so it is valid: a check its `submit` handlers run is silent again. A
 * `novalidate` form is checked by those handlers themselves, so the attempt goes on through them.
 */
function endAttempt(current: State, event: Event) {
  const form = event.composedPath()[0]
  if (!(form instanceof HTMLFormElement)) return
  const submitter = (event as SubmitEvent).submitter as (HTMLElement & { formNoValidate?: boolean }) | null
  // A `novalidate` form's own handlers do the checking, so the attempt goes on through them (and the microtasks they
  // queue, which run within the dispatch), and ends with the dispatch (`gestureReports`); a `formnovalidate` submitter
  // (Save draft) skips validation altogether, so it ends.
  if (form.noValidate && !submitter?.formNoValidate) {
    for (const gesture of current.gestures) if (gesture.form === form) gesture.submit ??= event
    return
  }
  finish(current, form)
}

function finish(current: State, form: HTMLFormElement) {
  for (const report of current.reports) if (report.form === form) report.done = true
  current.gestures = current.gestures.filter((gesture) => gesture.form !== form)
}

/**
 * Runs `callback` with the form's checks silent, then lets the attempt go on. For the element that handles a form's
 * `submit` itself (`c2-form`), around the event that hands a valid submit to the page: a check its handlers run (after
 * saving and resetting) is no failed submit, while the page's own `submit` handlers of a `novalidate` form still count.
 */
export function whileSilent<T>(form: HTMLFormElement, callback: () => T): T {
  const current = state()
  if (!current) return callback()
  // An older copy of this module may have installed the state without it.
  current.silent ??= new Map()
  if (current.silent.has(form)) return callback()
  current.silent.set(form, current.reports.length)
  try {
    return callback()
  } finally {
    current.silent.delete(form)
  }
}

/** Listens in the node's shadow root too (a closed one included: the node reaches its own root), once. */
function watchRoot(current: State, node: Node) {
  const root = node.getRootNode()
  if (!(root instanceof ShadowRoot) || current.watched.has(root)) return
  current.watched.add(root)
  current.listen(root)
}

function recordGesture(current: State, event: Event, form: HTMLFormElement | null) {
  // `window` and the form's shadow root may both see the event: one gesture.
  if (!form || current.gestures.some((gesture) => gesture.event === event)) return
  watchRoot(current, form)
  current.gestures.push({ event, form })
  clearAtTaskEnd(current)
}

function wrapReport<T extends object>(prototype: T | undefined, name: keyof T & string, current: State) {
  const original = prototype?.[name]
  if (typeof original !== 'function') return
  // A method, not an arrow function: `this` is the form, the control or the internals.
  const counted = {
    [name](this: unknown, ...args: unknown[]) {
      const report: Report = { done: false }
      if (this instanceof HTMLFormElement) {
        report.form = this
        watchRoot(current, this)
      } else if (this instanceof Element) report.control = this
      current.reports.push(report)
      try {
        return original.apply(this, args)
      } finally {
        current.reports.splice(current.reports.indexOf(report), 1)
      }
    },
  }[name]
  // Only the value changes: the property stays as enumerable, writable and configurable as the platform made it.
  Object.defineProperty(prototype, name, { ...Object.getOwnPropertyDescriptor(prototype, name), value: counted })
}

/**
 * Starts watching for submit attempts. Call it from `connectedCallback()` with the element, before any `invalid` event
 * can fire: the element's shadow root, if it is in one, is watched too.
 */
export function observeSubmitAttempts(host?: Element): void {
  if (typeof window === 'undefined') return
  const installed = state()
  if (installed) {
    if (host) watchRoot(installed, host)
    return
  }
  const current: State = { reports: [], gestures: [], clearing: false, watched: new WeakSet(), listen: () => {}, silent: new Map() }
  ;(globalThis as { [STATE_KEY]?: State })[STATE_KEY] = current
  // Capture phase, so a handler below `window` (or below the root) that stops the event's propagation cannot hide it;
  // whether it counts is read later, once its dispatch is over (see `gestureReports`).
  const handleClick = (event: Event) => {
    // The innermost submit button with a form: a plain `<button>` inside a component's shadow root has none.
    const submitter = event.composedPath().find((node) => isSubmitButton(node) && node.form)
    if (submitter) recordGesture(current, event, (submitter as HTMLButtonElement).form)
  }
  // A form with a submit button submits on Enter by clicking it, which the click above records. Without one, Enter
  // submits a form whose only text-like input it is: as the default action of the `keypress` in Chromium and WebKit,
  // within the dispatch of the `keypress` in Firefox. Cancelling either one cancels the attempt.
  const handleEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || isComposingKey(event)) return
    const input = event.composedPath()[0]
    if (!(input instanceof HTMLInputElement) || !IMPLICIT_SUBMIT_TYPES.has(input.type) || !input.form) return
    const elements = [...input.form.elements]
    if (elements.some(isSubmitButton)) return
    // `form.elements` leaves image buttons out: look for them in the form's tree.
    const images = (input.form.getRootNode() as ParentNode).querySelectorAll('input[type=image]')
    if ([...images].some((image) => (image as HTMLInputElement).form === input.form)) return
    if (elements.filter((element) => element instanceof HTMLInputElement && IMPLICIT_SUBMIT_TYPES.has(element.type)).length !== 1) return
    if (event.type === 'keypress')
      for (const gesture of current.gestures) if (gesture.event.type === 'keydown' && gesture.form === input.form) gesture.keypress ??= event
    recordGesture(current, event, input.form)
  }
  // An `ElementInternals` report does not know its element: the first `invalid` it fires is on that element, which a
  // capture listener sees before any listener of the page runs.
  const handleInvalid = (event: Event) => {
    const target = event.composedPath()[0]
    if (target instanceof Element) for (const report of current.reports) if (!report.form && report.control === undefined) report.control = target
  }
  // The browser fires `invalid` before it moves the focus: a report still unbound by then (its element in a tree
  // nothing watches) covers no control, not one a check run on the focus move reaches.
  window.addEventListener(
    'focusout',
    () => {
      for (const report of current.reports) if (!report.form && report.control === undefined) report.control = null
    },
    true,
  )
  current.listen = (target) => {
    target.addEventListener('click', handleClick, true)
    target.addEventListener('keydown', handleEnter as EventListener, true)
    target.addEventListener('keypress', handleEnter as EventListener, true)
    // Ahead of every `submit` handler of a form in that tree, `c2-form`'s included.
    target.addEventListener('submit', (event) => endAttempt(current, event), true)
    // A reset form starts over: a check its handlers run next (to disable the submit button again) is silent.
    target.addEventListener(
      'reset',
      (event) => {
        const form = event.composedPath()[0]
        if (form instanceof HTMLFormElement) finish(current, form)
      },
      true,
    )
    target.addEventListener('invalid', handleInvalid, true)
  }
  // The last listener of the page's `keypress` dispatch (`window`, bubble phase): Firefox submits after it, within
  // the same dispatch, so the `keydown` gesture counts from there on. A handler that stops the `keypress` from
  // propagating keeps it silent in Firefox, and a check in a window `keypress` listener the page adds later counts.
  window.addEventListener('keypress', (event) => {
    for (const gesture of current.gestures) if (gesture.keypress === event) gesture.keypressHandled = true
  })
  current.listen(window)
  if (host) watchRoot(current, host)
  wrapReport(HTMLFormElement.prototype, 'reportValidity', current)
  wrapReport(HTMLFormElement.prototype, 'requestSubmit', current)
  wrapReport(globalThis.ElementInternals?.prototype, 'reportValidity', current)
  for (const control of [HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement, HTMLButtonElement]) wrapReport(control.prototype, 'reportValidity', current)
}

const FIELDS_KEY = Symbol.for('c2n.implicit-submit-fields')

/** The form-associated text fields on the page, shared by every copy of this module. */
function implicitSubmitFields(): WeakSet<Element> {
  const store = globalThis as { [FIELDS_KEY]?: WeakSet<Element> }
  return (store[FIELDS_KEY] ??= new WeakSet())
}

/**
 * Counts a form-associated custom element as a single-line text field of its form, as a native `<input type=text>`
 * is: a form without a submit button submits on Enter only while it has exactly one such field. Call it from the
 * constructor or `connectedCallback()` of each element that calls `submitImplicitly()`.
 */
export function blocksImplicitSubmission(host: Element): void {
  implicitSubmitFields().add(host)
}

function isFormAssociated(element: Element): boolean {
  return (element.constructor as { formAssociated?: boolean }).formAssociated === true
}

/** Whether Enter in a field may press the button: not one that asks for more than a press, by `static implicitActivation = false`. */
function pressedByEnter(button: Element): boolean {
  return (button.constructor as { implicitActivation?: boolean }).implicitActivation !== false
}

/** The form's default button: its first submit button, native or a form-associated element of `type` `submit`. */
function defaultButton(form: HTMLFormElement): Element | undefined {
  return [...form.elements].find(
    (element) => isSubmitButton(element) || (isFormAssociated(element) && (element as Element & { type?: unknown }).type === 'submit'),
  )
}

/**
 * Implicit submission for a form-associated text field whose `<input>` sits in its shadow root, where the browser does
 * not see a form: Enter submits the field's form by the native rules. Call it from the inner input's `keydown`
 * listener with the field's form (`internals.form`).
 *
 * - With a default button (the form's first submit button), Enter clicks it, so its `click` listeners run and it is
 *   the submitter; nothing happens while it is disabled. A form-associated custom submit button (`c2-button
 *   type="submit"`) is clicked the same way: its `click()` activates it as a native button's does, so it submits with
 *   its own `name` and `value` and does nothing while it is busy (`running`). One whose class has
 *   `static implicitActivation = false` (`c2-hold-button`, which is to be held) is left alone, and the form is not sent.
 * - Without one, Enter submits the form only when it holds a single text field (native text-like inputs and the
 *   elements registered with `blocksImplicitSubmission()`).
 *
 * The decision waits until the `keydown` has gone through every listener of the page: a listener that cancels it
 * (`preventDefault()`, as for a native input) keeps the form from submitting. An Enter that composes text (IME) never
 * submits.
 */
export function submitImplicitly(host: Element, form: HTMLFormElement | null, event: KeyboardEvent): void {
  if (event.key !== 'Enter' || isComposingKey(event) || event.defaultPrevented || !form) return
  // A request can finish before the deferred click. Ignore Enter pressed while the submitter was busy.
  const submitter = defaultButton(form)
  if (submitter && 'running' in submitter && submitter.running === true) return
  setTimeout(() => {
    if (event.defaultPrevented || !host.isConnected || !form.isConnected || !inForm(host, form)) return
    const button = defaultButton(form)
    if (button) {
      if (!pressedByEnter(button) || button.matches(':disabled') || (button as Element & { disabled?: boolean }).disabled === true) return
      ;(button as HTMLElement).click()
      return
    }
    const registered = implicitSubmitFields()
    const fields = [...form.elements].filter(
      (element) => (element instanceof HTMLInputElement && IMPLICIT_SUBMIT_TYPES.has(element.type)) || registered.has(element),
    )
    if (fields.length === 1 && fields[0] === host) form.requestSubmit()
  })
}

/** A gesture counts once its dispatch is over and nothing cancelled it: a check its own handlers ran is silent. */
function gestureReports(gesture: Gesture, control: Element): boolean {
  const { event, keypress } = gesture
  // A `novalidate` form submitted: its handlers have run, and the attempt is over.
  if (gesture.submit?.eventPhase === Event.NONE) return false
  // While the page's `keypress` listeners run, the Enter may still be cancelled: a check they run is silent.
  const keypressPending = keypress !== undefined && keypress.eventPhase !== Event.NONE && !gesture.keypressHandled
  return event.eventPhase === Event.NONE && !event.defaultPrevented && !keypress?.defaultPrevented && !keypressPending && inForm(control, gesture.form)
}

function reportCovers(entry: Report, control: Element): boolean {
  if (entry.done) return false
  if (entry.form) return inForm(control, entry.form)
  // Bound by a capture `invalid` listener, or else here by the first `invalid` it fires, on its own element.
  if (entry.control === undefined) entry.control = control
  return entry.control === control
}

/**
 * Runs `report`, synchronously, when this `invalid` event belongs to a report (a submit attempt, `reportValidity()`,
 * `requestSubmit()`), and not when it comes from a silent `checkValidity()`. Call it from the control's `invalid`
 * listener.
 */
export function onReportedInvalid(event: Event, report: () => void): void {
  const control = event.target
  observeSubmitAttempts(control instanceof Element ? control : undefined)
  const current = state()
  if (!current || !(control instanceof Element)) return
  // While the control's form is silent, only a report started since counts: no gesture, no earlier report.
  let from = 0
  for (const [form, depth] of current.silent ?? []) if (inForm(control, form)) from = Math.max(from, depth)
  const silent = current.silent?.size ? [...current.silent.keys()].some((form) => inForm(control, form)) : false
  const reported =
    current.reports.some((entry, at) => at >= from && reportCovers(entry, control)) ||
    (!silent && current.gestures.some((gesture) => gestureReports(gesture, control)))
  if (reported) report()
}
