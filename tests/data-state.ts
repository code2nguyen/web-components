import { expect, type Locator } from '@playwright/test'

/** Change the public inputs in batches so an intermediate empty state would be observable. */
export async function checkDataState(host: Locator) {
  const events = await host.evaluate(async (element) => {
    const control = element as HTMLElement & { dataState: string; updateComplete: Promise<boolean> }
    const seen: string[] = []
    control.addEventListener('data-state-change', (event) => {
      const { previous, state } = (event as CustomEvent<{ previous: string; state: string }>).detail
      seen.push(`${previous}>${state}:${control.dataState}:${event.bubbles}`)
    })
    for (const props of [{ loading: true }, { error: 'Offline' }, { error: 'Still offline' }, { error: '', loading: false }]) {
      Object.assign(control, props)
      await control.updateComplete
    }
    return seen
  })
  expect(events).toEqual(['empty>loading:loading:false', 'loading>error:error:false', 'error>empty:empty:false'])
}
