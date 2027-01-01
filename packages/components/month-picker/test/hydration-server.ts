// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: the calendars as a site that was built on
// 20 January 2026 sends them.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderCalendars(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/month-picker')
  await import('../../date-strip/src/date-strip')
  await import('../../date-selector/src/date-selector')
  const RealDate = globalThis.Date
  const serverNow = new RealDate(2026, 0, 20, 10).getTime()
  globalThis.Date = class extends RealDate {
    constructor(...args: ConstructorParameters<typeof RealDate> | []) {
      if (args.length) super(...(args as ConstructorParameters<typeof RealDate>))
      else super(serverNow)
    }
    static override now() {
      return serverNow
    }
  } as DateConstructor
  try {
    return collectResultSync(
      render(
        html`<c2-month-picker id="month" locale="en-US"></c2-month-picker>
          <c2-date-strip id="strip" locale="en-US"></c2-date-strip>
          <c2-date-selector id="days" locale="en-US" months="1" mode="single"></c2-date-selector>
          <c2-date-selector id="chosen" locale="en-US" months="1" mode="single" value="2026-03-09"></c2-date-selector>`,
      ),
    )
  } finally {
    globalThis.Date = RealDate
  }
}
