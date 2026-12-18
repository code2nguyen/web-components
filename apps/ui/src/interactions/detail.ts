import type { Button } from '@c2n/components/button'
import type { TextField } from '@c2n/components/text-field'
import type { Slider } from '@c2n/components/slider'
import type { Interaction } from '../../../../packages/tools/mcp/src/registry-types.ts'
import { exportInteraction } from '../../../../packages/tools/mcp/src/lib/interaction.ts'

const workspace = document.querySelector<HTMLElement>('[data-interaction]')!
const entry: Interaction = JSON.parse(workspace.querySelector<HTMLElement>('[data-entry]')!.dataset.entry!)
const back = document.querySelector<HTMLAnchorElement>('[data-back]')!
const params = new URLSearchParams(location.search)
const filters = new URLSearchParams()
for (const name of ['q', 'category']) if (params.has(name)) filters.set(name, params.get(name)!)
back.search = filters.toString()
const narrow = workspace.querySelector<Button>('[data-narrow]')!
narrow.addEventListener('click', () => (narrow.selected = workspace.classList.toggle('narrow')))
const source = workspace.querySelector<HTMLElement>('#working-source')!
const toggle = workspace.querySelector<Button>('[data-source]')!
toggle.addEventListener('click', () => {
  source.hidden = !source.hidden
  toggle.setAttribute('aria-expanded', String(!source.hidden))
})
const replay = workspace.querySelector<Button>('[data-replay]')!
function showSource(html: string) {
  source.querySelector('code')!.textContent = html
}

async function setup() {
  if (entry.id === 'seek-events') {
    await import('@c2n/components/slider')
    await import('./seek-events/settings.ts')
    const { getChanges } = await import('../utils/playground.ts')
    const { $configStore } = await import('../store/config-store.ts')
    const uid = workspace.querySelector<HTMLElement>('figure')!.dataset.uid!
    $configStore.subscribe(() => showSource(exportInteraction(entry, getChanges(uid)).source))
    replay.addEventListener('click', () => {
      const demo = workspace.querySelector('seek-events-demo')!
      const slider = demo.querySelector<Slider>('c2-slider')!
      slider.value = slider.min
      demo.parentElement!.append(demo)
    })
    return
  }
  if (entry.id === 'submit-feedback') {
    await Promise.all([import('@c2n/components/form'), import('@c2n/components/form-field'), import('@c2n/components/text-field')])
    await import('../content/patterns/submit-feedback/setup.js')
  } else {
    await Promise.all([import('@c2n/components/switch'), import('@c2n/components/save-bar')])
    await import('../content/patterns/discard-edits/setup.js')
  }
  const container = workspace.querySelector<HTMLElement>('[data-demo]')!
  const fields = Array.from(workspace.querySelectorAll<TextField>('[data-key]'))
  const choices = Array.from(workspace.querySelectorAll<Button>('[data-outcome]'))
  const status = workspace.querySelector<HTMLElement>('.options [role=status]')!
  let scenario = 'Success'
  let fail = false
  const labels = (): Record<string, string> =>
    Object.fromEntries(fields.map((field) => [field.dataset.key!, field.value.trim() || entry.labels![field.dataset.key!].value]))
  function update() {
    const values = labels()
    for (const [name, value] of Object.entries(values)) container.firstElementChild!.setAttribute('data-' + name, value)
    showSource(exportInteraction(entry, undefined, values).source)
    status.textContent = ''
  }
  function simulate() {
    fail = scenario === 'Fail once'
    for (const choice of choices) choice.selected = choice.dataset.outcome === scenario
  }
  function connect() {
    simulate()
    Object.assign(container.firstElementChild!, {
      request(_data: unknown, signal: AbortSignal) {
        const rejectOnce = fail
        fail = false
        return new Promise<void>((resolve, reject) => {
          const abort = () => {
            clearTimeout(timer)
            reject(signal.reason)
          }
          const timer = setTimeout(
            () => {
              signal.removeEventListener('abort', abort)
              if (rejectOnce) reject(new Error('Preview failure'))
              else resolve()
            },
            scenario === 'Slow' ? 2500 : 500,
          )
          signal.addEventListener('abort', abort, { once: true })
        })
      },
    })
    update()
  }
  for (const choice of choices)
    choice.addEventListener('click', () => {
      scenario = choice.dataset.outcome!
      simulate()
    })
  for (const field of fields) field.addEventListener('input', update)
  replay.addEventListener('click', () => {
    container.innerHTML = entry.html
    connect()
  })
  workspace.querySelector('[data-reset]')!.addEventListener('click', () => {
    for (const field of fields) field.value = entry.labels![field.dataset.key!].value
    update()
  })
  for (const action of ['copy', 'agent'])
    workspace.querySelector(`[data-${action}]`)!.addEventListener('click', async () => {
      const result = exportInteraction(entry, undefined, labels())
      try {
        await navigator.clipboard.writeText(action === 'copy' ? result.source : result.prompt)
        status.textContent = action === 'copy' ? 'Working example copied.' : 'AI prompt copied.'
      } catch {
        status.textContent = 'Copy failed. Allow clipboard access and try again.'
      }
    })
  connect()
}
void setup().then(() => {
  workspace.inert = false
})
