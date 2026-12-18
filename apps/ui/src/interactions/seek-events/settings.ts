import '../../content/patterns/seek-events/setup.js'
import { exportInteraction } from '../../../../../packages/tools/mcp/src/lib/interaction.ts'
import type { Interaction } from '../../../../../packages/tools/mcp/src/registry-types.ts'
import type { Button } from '@c2n/components/button'
import type { Slider } from '@c2n/components/slider'
import type { Switch } from '@c2n/components/switch'
import { $configStore } from '../../store/config-store.ts'
import { ensureConfig, getChanges, patchExample, resetExample } from '../../utils/playground.ts'

class ScrubberSettings extends HTMLElement {
  private lifecycle?: AbortController

  async connectedCallback() {
    const lifecycle = (this.lifecycle = new AbortController())
    const { signal } = lifecycle
    const entry: Interaction = JSON.parse(this.dataset.entry!)
    const {
      dots: { css: markerSize },
      time: { attribute },
    } = entry.controls!
    const frame = this.closest<HTMLElement>('figure.example')!
    const uid = frame.dataset.uid!
    const slider = frame.querySelector<Slider>('c2-slider')!
    const dots = this.querySelectorAll<Button>('[data-size]')
    const custom = this.querySelector<HTMLElement>('[data-custom]')!
    const time = this.querySelector<Switch>('c2-switch')!
    const status = this.querySelector<HTMLElement>('[role=status]')!

    await Promise.all(['c2-slider', 'c2-switch', 'c2-button'].map((tag) => customElements.whenDefined(tag)))
    await Promise.all([slider.updateComplete, time.updateComplete])
    if (signal.aborted || !ensureConfig(uid)) return

    const unsubscribe = $configStore.subscribe(({ configs }) => {
      const config = configs?.get(uid)
      if (!config) return
      const size = config.allCssProperties.find((prop) => prop.cssVariable === markerSize)?.value
      custom.hidden = false
      for (const dot of dots) {
        dot.selected = dot.dataset.size === size
        if (dot.selected) custom.hidden = true
      }
      time.checked = config.attributes.find((attr) => attr.name === attribute)?.value === 'true'
      status.textContent = ''
    })
    signal.addEventListener('abort', unsubscribe)

    for (const dot of dots) {
      dot.addEventListener('click', () => patchExample(uid, { css: { [markerSize]: dot.dataset.size! } }), { signal })
    }
    time.addEventListener('change', () => patchExample(uid, { css: {}, attributes: { [attribute]: String(time.checked) } }), { signal })
    this.querySelector('[data-reset]')!.addEventListener('click', () => resetExample(uid), { signal })
    for (const action of ['copy', 'agent']) {
      this.querySelector(`[data-${action}]`)!.addEventListener(
        'click',
        async () => {
          try {
            const { source, prompt } = exportInteraction(entry, getChanges(uid))
            await navigator.clipboard.writeText(action === 'agent' ? prompt : source)
            status.textContent = action === 'agent' ? 'AI prompt copied.' : 'Working example copied.'
          } catch {
            status.textContent = 'Copy failed. Allow clipboard access and try again.'
          }
        },
        { signal },
      )
    }
  }

  disconnectedCallback() {
    this.lifecycle?.abort()
  }
}

customElements.define('scrubber-settings', ScrubberSettings)
