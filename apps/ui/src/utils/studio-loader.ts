import type { IconStudioTarget } from './playground'

let studio: Promise<typeof import('./playground')> | undefined
let latestRequest = 0

function loadStudio() {
  return (studio ??= Promise.all([
    import('./playground'),
    import('./studio'),
    import('../components/configuration/ComponentConfigurationPanel'),
    import('../components/MdxCodeBlockScript'),
  ])
    .then(([playground, { installStudio }]) => {
      const container = document.querySelector('.docs__panel')
      if (container && !container.querySelector('demo-component-configuration-panel')) {
        container.append(document.createElement('demo-component-configuration-panel'))
      }
      installStudio(document.querySelector('.docs'))
      return playground
    })
    .catch((error) => {
      studio = undefined
      throw error
    }))
}

/** Load the studio and its selected element's metadata only in response to a customization action. */
async function openStudio(
  tag: string,
  action: (playground: typeof import('./playground')) => void,
  target?: HTMLElement & { updateComplete?: Promise<unknown> },
) {
  const request = ++latestRequest
  try {
    const [playground] = await Promise.all([loadStudio(), import('../store/studio-manifests').then(({ loadStudioManifest }) => loadStudioManifest(tag))])
    // The toolbar can become interactive before a large example finishes hydrating. Read authored values only once it is ready.
    await customElements.whenDefined(tag)
    await target?.updateComplete
    if (request === latestRequest) action(playground)
  } catch (error) {
    console.error('The customization studio could not load', error)
  }
}

export function installStudioTrigger() {
  document.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLElement>('.mdx-code-block-setting-btn')
    const uid = button?.dataset.uid
    if (!uid) return
    const target = document.querySelector<HTMLElement>(`[data-target-uid="${CSS.escape(uid)}"]`)
    if (target) void openStudio(target.localName, (playground) => playground.toggleExample(uid), target)
  })
}

export function openIconInStudio(target: IconStudioTarget) {
  void openStudio(target.tagName, (playground) => playground.openIconInStudio(target))
}
