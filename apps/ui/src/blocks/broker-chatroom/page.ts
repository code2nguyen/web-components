import type { Switch } from '@c2n/components/switch'
import type { BrokerChatroom } from './targets/broker-chatroom'
import { brokerChatroom } from '../catalog'
import { connectBlock } from '../workspace'
import { defaults, sample } from './model'
import { customize, integrationRequest } from './export'

async function setup() {
  const updateSource = await connectBlock({ id: brokerChatroom.id, defaults, customize, integrationRequest })
  const preview = document.querySelector<HTMLElement>('[data-broker-preview]')!
  const conversation = preview.querySelector<InstanceType<typeof BrokerChatroom>>('app-broker-chatroom')!
  const panel = document.querySelector<HTMLElement>('#block-settings')!
  let options = { ...defaults }

  function reset() {
    preview.querySelector<Switch>('[data-fail]')!.checked = false
    conversation.initial = options.history ? [...sample] : []
  }

  preview.querySelector('[data-reset]')!.addEventListener('click', reset)
  const controls = panel.querySelectorAll<Switch>('[data-initial]')
  for (const control of controls) {
    const key = control.dataset.initial as keyof typeof defaults
    control.checked = options[key]
    control.addEventListener('change', () => {
      options = { ...options, [key]: control.checked }
      if (key === 'history') reset()
      conversation.showTimes = options.timestamps
      conversation.leftOnly = options.leftOnly
      updateSource(options)
    })
  }
  panel.querySelector('[data-defaults]')!.addEventListener('click', () => {
    options = { ...defaults }
    for (const control of controls) control.checked = options[control.dataset.initial as keyof typeof defaults]
    conversation.showTimes = options.timestamps
    conversation.leftOnly = options.leftOnly
    reset()
    updateSource(options)
  })
}

void setup()
