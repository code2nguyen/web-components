import { LitElement, html, css, unsafeCSS } from 'lit'
import { createRef, ref } from 'lit/directives/ref.js'
import '@c2n/components/code-viewer'
import '@c2n/components/sticky'
import '@c2n/components/table-of-contents'
import type { CodeViewer } from '@c2n/components/code-viewer'
import type { TableOfContents } from '@c2n/components/table-of-contents'
import {
  contents,
  defaultDisplay,
  defaults,
  excerpt,
  fileCode,
  headingId,
  reveal,
  stepAt,
  waitUntilShown,
  type Walkthrough,
  type WalkthroughDisplay,
  type WalkthroughOptions,
} from '../model'
import styles from '../code-walkthrough.css?inline'

class CodeWalkthroughElement extends LitElement {
  static override properties = {
    initial: { attribute: false },
    display: { attribute: false },
    offset: { type: Number },
    onStepChange: { attribute: false },
    current: { state: true },
  }
  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    ${unsafeCSS(styles)}
  `
  declare initial: Walkthrough
  declare display: WalkthroughDisplay
  declare offset: number
  declare onStepChange?: WalkthroughOptions['onStepChange']
  declare private current: string | null
  private toc = createRef<TableOfContents>()
  private reported?: string
  private viewer = createRef<CodeViewer>()

  constructor() {
    super()
    this.initial = defaults
    this.display = defaultDisplay
    this.offset = 24
    this.current = null
  }
  private follow() {
    const next = this.toc.value?.activeId ?? null
    const step = stepAt(this.initial.steps, 'step', next)
    this.current = next
    if (!step || step.id === this.reported || waitUntilShown(this.toc.value, () => this.follow())) return
    this.reported = step.id
    this.onStepChange?.(step)
  }
  override willUpdate() {
    this.reported ??= this.initial.steps[0]?.id
  }
  override updated() {
    void reveal(this.viewer.value, stepAt(this.initial.steps, 'step', this.current)?.id)
  }
  override render() {
    const { title, intro, steps, files } = this.initial
    const active = stepAt(steps, 'step', this.current)
    return html`<section class="code-walkthrough" id="walkthrough" style="--walkthrough-offset: ${this.offset}px">
      <h2>${title}</h2>
      <p>${intro}</p>
      <div class="walkthrough-columns">
        <div>
          ${steps.map(
            (step) =>
              html`<div class="walkthrough-step" ?data-active=${step === active}>
                <h3 id=${headingId('step', step)}>${step.title}</h3>
                <p>${step.body}</p>
                <c2-code-viewer
                  class="walkthrough-excerpt"
                  .language=${files[step.file].language}
                  theme="github-light-high-contrast"
                  dark-theme="github-dark-default"
                  raw
                  .code=${excerpt(this.initial, step)}
                  .startLine=${step.lines[0]}
                  ?line-numbers=${this.display.lineNumbers}
                  ?wrap=${this.display.wrap}
                  ><span slot="title">${step.file}</span></c2-code-viewer
                >
              </div>`,
          )}
        </div>
        <c2-sticky class="walkthrough-panel">
          <div>
            <c2-table-of-contents
              ${ref(this.toc)}
              for="walkthrough"
              label="Steps"
              keep-url
              .offset=${this.offset}
              .items=${contents(steps, 'step')}
              @active-change=${this.follow}
            ></c2-table-of-contents>
            ${
              active
                ? html`<c2-code-viewer
                    ${ref(this.viewer)}
                    .language=${files[active.file].language}
                    theme="github-light-high-contrast"
                    dark-theme="github-dark-default"
                    raw
                    .code=${fileCode(this.initial, active)}
                    .highlightLines=${active.lines.join('-')}
                    ?line-numbers=${this.display.lineNumbers}
                    ?wrap=${this.display.wrap}
                    ><span slot="title">${active.file}</span></c2-code-viewer
                  >`
                : ''
            }
          </div>
        </c2-sticky>
      </div>
    </section>`
  }
}
const tag = 'app-code-walkthrough'
if (!customElements.get(tag)) customElements.define(tag, CodeWalkthroughElement)
export const CodeWalkthrough = customElements.get(tag) as typeof CodeWalkthroughElement
