import type { Switch } from '@c2n/components/switch'
import { notificationSettings } from '../catalog'
import { connectBlock } from '../workspace'
import { defaults, type Preferences } from './model'
import { customize, integrationRequest } from './export'

async function setup() {
  const updateSource = await connectBlock({ id: notificationSettings.id, defaults, customize, integrationRequest })
  const preview = document.querySelector<HTMLElement>('[data-notification-preview]')!
  const panel = document.querySelector<HTMLElement>('#block-settings')!
  let initial = { ...defaults }
  function resetPreview() {
    preview.dispatchEvent(new CustomEvent('reset-preview', { detail: initial }))
  }
  preview.querySelector('[data-reset]')!.addEventListener('click', resetPreview)
  const controls = panel.querySelectorAll<Switch>('[data-initial]')
  for (const control of controls) {
    const name = control.dataset.initial as keyof Preferences
    control.checked = initial[name]
    control.addEventListener('change', () => {
      initial = { ...initial, [name]: control.checked }
      resetPreview()
      updateSource(initial)
    })
  }
  panel.querySelector('[data-defaults]')!.addEventListener('click', () => {
    initial = { ...defaults }
    for (const control of controls) control.checked = initial[control.dataset.initial as keyof Preferences]
    resetPreview()
    updateSource(initial)
  })
}

void setup()
