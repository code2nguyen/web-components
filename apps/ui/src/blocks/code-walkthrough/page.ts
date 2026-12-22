import '@c2n/components/switch'
import type { Switch } from '@c2n/components/switch'
import { codeWalkthrough } from '../catalog'
import { connectBlock } from '../workspace'
import { defaultDisplay, type WalkthroughDisplay } from './model'
import { customize, integrationRequest } from './export'
import type { CodeWalkthrough } from './targets/code-walkthrough'

async function setup() {
  const updateSource = await connectBlock({ id: codeWalkthrough.id, defaults: defaultDisplay, customize, integrationRequest })
  const preview = document.querySelector<InstanceType<typeof CodeWalkthrough>>('#block-preview app-code-walkthrough')!
  const panel = document.querySelector<HTMLElement>('#block-settings')!
  const controls = panel.querySelectorAll<Switch>('[data-display]')
  let current = defaultDisplay
  function apply(display: WalkthroughDisplay) {
    current = display
    for (const control of controls) control.checked = display[control.dataset.display as keyof WalkthroughDisplay]
    preview.display = display
    updateSource(display)
  }
  for (const control of controls) control.addEventListener('change', () => apply({ ...current, [control.dataset.display as string]: control.checked }))
  panel.querySelector('[data-defaults]')!.addEventListener('click', () => apply(defaultDisplay))
}

void setup()
