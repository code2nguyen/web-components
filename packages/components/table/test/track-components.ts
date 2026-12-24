import { Button } from '@c2n/button'
import { Table } from '../src/table'
import { trackComponents, type ComponentUsage } from '@c2n/core/track-components.js'

// The other components, by a path that the type-check does not follow: the table does not depend on them.
const modules = [
  'form/src/form',
  'form-field/src/form-field',
  'text-field/src/text-field',
  'radio/src/radio',
  'radio/src/radio-group',
  'switch/src/switch',
  'tree-select/src/tree-select',
]
modules.push('split-button/src/split-button', 'menu/src/menu-item', 'float-button/src/float-button', 'float-button/src/float-button-action')
await Promise.all(modules.map((path) => import(/* @vite-ignore */ `/packages/components/${path}.ts`)))

export const usages: ComponentUsage[] = []

let stop = () => {}
let closed: ShadowRoot[] = []

/** Tracks from a clean start, on the document and the shadow roots of the elements given. */
function rootOf(selector: string) {
  const host = document.querySelector(selector)!
  return host instanceof HTMLIFrameElement ? host.contentDocument! : host.shadowRoot!
}

export function start(events: string[], ...hosts: string[]) {
  stop()
  usages.length = 0
  const roots = [document, ...closed, ...hosts.map(rootOf)]
  stop = trackComponents({ events, roots, track: (usage) => usages.push(usage) })
}

export const end = () => stop()

/** An application element with components in its shadow root. */
export function appPanel(html: string, mode: ShadowRootMode = 'open') {
  const host = document.createElement('app-panel')
  host.dataset.track = 'panel'
  const root = host.attachShadow({ mode })
  root.innerHTML = html
  closed = mode === 'closed' ? [root] : []
  document.querySelector('main')!.append(host)
}

class AppButton extends Button {}
customElements.define('app-button', AppButton)

class AppTable extends Table {}
customElements.define('app-table', AppTable)
