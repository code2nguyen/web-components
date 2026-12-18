const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`

export function mount(root) {
  const slider = root.querySelector('c2-slider')
  const output = root.querySelector('output')
  const button = (action) => root.querySelector(`[data-action="${action}"]`)
  const play = button('play')
  const speedButton = button('speed')
  const controller = new AbortController()
  const events = { signal: controller.signal }
  let speed = 1
  let timer

  slider.formatValue = clock
  function show() {
    output.textContent = `${clock(slider.value)} / ${clock(slider.max)}`
  }
  function stop() {
    clearInterval(timer)
    timer = undefined
    play.selected = false
  }
  function toggle() {
    if (timer !== undefined) return stop()
    if (slider.value >= slider.max) slider.value = slider.min
    show()
    play.selected = true
    timer = setInterval(() => {
      slider.value = Math.min(slider.max, slider.value + speed)
      show()
      if (slider.value >= slider.max) stop()
    }, 250)
  }
  function setSpeed(next) {
    speed = next
    speedButton.textContent = `${speed}×`
    speedButton.setAttribute('aria-label', `Speed ${speed}×`)
  }
  function seek(direction) {
    const marker = slider.seekMarker(direction)
    show()
    if (marker?.label) output.textContent += ` · ${marker.label}`
  }

  slider.addEventListener('input', show, events)
  play.addEventListener('click', toggle, events)
  button('previous').addEventListener('click', () => seek(-1), events)
  button('next').addEventListener('click', () => seek(1), events)
  speedButton.addEventListener('click', () => setSpeed(speed === 4 ? 1 : speed * 2), events)
  setSpeed(1)
  show()
  return () => {
    controller.abort()
    stop()
  }
}

class SeekEventsDemo extends HTMLElement {
  async connectedCallback() {
    const run = (this.run = new AbortController())
    await Promise.all(['c2-slider', 'c2-button'].map((tag) => customElements.whenDefined(tag)))
    await Promise.all(Array.from(this.querySelectorAll('c2-slider, c2-button'), (element) => element.updateComplete))
    if (!run.signal.aborted) this.dispose = mount(this)
  }

  disconnectedCallback() {
    this.run.abort()
    this.dispose?.()
  }
}

if (!customElements.get('seek-events-demo')) customElements.define('seek-events-demo', SeekEventsDemo)
