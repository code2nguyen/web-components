import { html, render, nothing } from 'lit'
import '@c2n/components/tabs'
import '@c2n/components/button-group'
import '@c2n/components/code-viewer'
import '@c2n/feather-icons/icons/eye.js'
import type { Button } from '@c2n/components/button'
import type { CodeViewer } from '@c2n/components/code-viewer'
import type { Select } from '@c2n/components/select'
import { targets, type BlockFile, type BlockSource, type Framework } from './catalog'

interface BlockOptions<Settings> {
  id: string
  defaults: Settings
  customize: (files: BlockFile[], settings: Settings) => BlockFile[]
  integrationRequest: (framework: Framework, settings: Settings, url: string) => string
}

const key = 'c2n.blocks.framework'

function renderFiles(files: BlockFile[], request?: string) {
  return html`
    ${
      request
        ? html`<div data-request tabindex="-1">
            <c2-code-viewer theme="github-light-high-contrast" dark-theme="github-dark-default" language="plaintext" .code=${request} wrap>
              <span slot="title">AI Prompt</span>
            </c2-code-viewer>
          </div>`
        : nothing
    }
    <c2-tabs aria-label="Source files" overflow="scroll">
      ${files.map((file, i) => html`<c2-tab for="block-file-${i}" label=${file.label}></c2-tab>`)}
      ${files.map(
        (file, i) => html`
          <c2-code-viewer
            id="block-file-${i}"
            data-source
            .language=${file.language}
            .code=${file.source}
            theme="github-light-high-contrast"
            dark-theme="github-dark-default"
            wrap
            copyable
          >
            <span slot="title">${file.filename}</span>
          </c2-code-viewer>
        `,
      )}
    </c2-tabs>
  `
}

function isFramework(value: unknown): value is Framework {
  return targets.some((id) => value === id)
}

function startFramework() {
  const requested = new URL(location.href).searchParams.get('framework')
  if (isFramework(requested)) return requested
  try {
    const remembered = localStorage.getItem(key)
    if (isFramework(remembered)) return remembered
  } catch {
    /* Storage is optional. */
  }
  return 'html'
}

// The page owns its preview and settings. Both copy actions use the same settings snapshot.
export async function connectBlock<Settings>({ id, defaults, customize, integrationRequest }: BlockOptions<Settings>) {
  await Promise.all(['c2-select', 'c2-button'].map((tag) => customElements.whenDefined(tag)))
  const base = `${import.meta.env.BASE_URL}/blocks/${id}/`
  const panel = document.querySelector<HTMLElement>('[data-block-workspace]')!
  const picker = panel.querySelector<Select>('[data-framework]')!
  const ai = panel.querySelector<Button>('[data-ai]')!
  const retry = panel.querySelector<Button>('[data-retry]')!
  const filenames = document.querySelector<HTMLElement>('[data-filenames]')!
  const feedback = panel.querySelector<HTMLElement>('[data-feedback]')!
  const instructions = document.querySelector<HTMLElement>('[data-setup]')!
  const usage = document.querySelector<CodeViewer>('[data-usage]')!
  const views = panel.querySelector('c2-button-group')!
  const example = panel.querySelector<HTMLElement>('#block-preview')!
  const codePanel = panel.querySelector<HTMLElement>('#block-file')!

  function showView(value: string) {
    views.value = value
    example.hidden = value !== 'preview'
    codePanel.hidden = value !== 'source'
  }
  views.addEventListener('change', () => showView(views.value))
  let baseSource: BlockSource | undefined
  let selected: BlockFile[] | undefined
  let initial = defaults
  let loading: AbortController | undefined

  function updateSource(data: BlockSource) {
    selected = customize(data.files, initial)
    feedback.textContent = ''
    render(renderFiles(selected), codePanel)
  }

  async function load(framework: Framework) {
    loading?.abort()
    loading = new AbortController()
    const { signal } = loading
    baseSource = selected = undefined
    retry.hidden = true
    ai.disabled = true
    render('Loading source…', filenames)
    instructions.textContent = feedback.textContent = ''
    usage.hidden = true
    render(html`<p>Loading source…</p>`, codePanel)
    try {
      const response = await fetch(`${base}${framework}.json`, { signal })
      if (!response.ok) throw new Error('Unavailable source')
      const data: BlockSource = await response.json()
      if (signal.aborted) return
      if (data.id !== id || data.framework !== framework || !data.files.length) throw new Error('Unexpected block or framework')
      updateSource(data)
      baseSource = data
      render(html`${data.files.map((file) => html`<code data-filename>${file.filename}</code> `)}`, filenames)
      instructions.textContent = `${data.setup} Tested with ${data.fixture}.`
      usage.language = data.usageLanguage
      usage.code = data.usage
      usage.hidden = false
      ai.disabled = false
    } catch {
      if (signal.aborted) return
      render(nothing, codePanel)
      render(nothing, filenames)
      feedback.textContent = 'Could not load the source.'
      retry.hidden = false
    }
  }

  async function copyRequest() {
    if (!selected || !baseSource) return
    const snapshot = selected
    const url = `${import.meta.env.SITE}${base}${baseSource.framework}.json`
    const text = integrationRequest(baseSource.framework, initial, url)
    try {
      await navigator.clipboard.writeText(text)
      if (snapshot !== selected) return
      render(renderFiles(snapshot), codePanel)
      feedback.textContent = 'Prompt copied. Paste it into your AI assistant to customize this block.'
    } catch {
      if (snapshot !== selected) return
      feedback.textContent = 'Clipboard unavailable. Select and copy the text below.'
      render(renderFiles(snapshot, text), codePanel)
      showView('source')
      // A box around the viewer: `tabindex="-1"` on the viewer itself would keep Tab from its scrolling body.
      codePanel.querySelector<HTMLElement>('[data-request]')!.focus()
    }
  }
  ai.addEventListener('click', copyRequest)
  retry.addEventListener('click', () => load(picker.selectedValue as Framework))
  picker.addEventListener('selection-change', () => {
    const choice = picker.selectedValue
    if (!isFramework(choice)) return
    const url = new URL(location.href)
    url.searchParams.set('framework', choice)
    history.replaceState(history.state, '', url)
    try {
      localStorage.setItem(key, choice)
    } catch {
      /* Keep the URL usable in private browsing. */
    }
    void load(choice)
  })
  const framework = startFramework()
  picker.selectedValue = framework
  void load(framework)
  return (settings: Settings) => {
    initial = settings
    if (baseSource) updateSource(baseSource)
  }
}
