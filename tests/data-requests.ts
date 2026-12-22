import { expect, type Locator } from '@playwright/test'

interface RequestHost extends HTMLElement {
  refresh(): void
  retry(): void
  cancelLoad(): void
  updateComplete: Promise<boolean>
}

/** The first source ignores abort, the second fails, and only the third may populate the component. */
export async function checkDataRequests(host: Locator) {
  await host.evaluate((node) => {
    const element = node as RequestHost
    const tag = element.localName
    let calls = 0
    const request = async ({ signal }: { signal: AbortSignal }) => {
      const call = ++calls
      element.dataset.calls = String(call)
      if (call === 1) {
        signal.addEventListener('abort', () => (element.dataset.aborted = 'yes'), { once: true })
        await new Promise<void>((resolve) => element.addEventListener('release-first', () => resolve(), { once: true }))
        throw new Error('stale failure')
      }
      if (call === 2) throw new Error('offline')
      if (tag === 'c2-line-chart')
        return {
          data: [
            [1, 2],
            [4, 5],
          ],
        }
      if (tag === 'c2-autocomplete') return ['Ada']
      if (tag === 'c2-chat-message-list') return [{ id: 'a', text: 'Ada' }]
      if (tag === 'c2-virtual-list') return { items: ['Ada'], total: 1 }
      return { rows: [{ name: 'Ada' }], total: 1 }
    }
    if (tag === 'c2-autocomplete') {
      Object.assign(element, { value: 'Ada', dataSource: (_query: string, signal: AbortSignal) => request({ signal }) })
      element.refresh()
    } else {
      Object.assign(element, { dataSource: { getRows: request, getItems: request, getWindow: request, total: 1 } })
    }
  })
  await expect(host).toHaveAttribute('data-calls', '1')
  await expect(host).toHaveJSProperty('dataState', 'loading')
  await host.evaluate(async (node) => {
    const control = node as RequestHost
    control.cancelLoad()
    await control.updateComplete
  })
  await expect(host).toHaveAttribute('data-aborted', 'yes')
  await expect(host).not.toHaveJSProperty('dataState', 'loading')
  await expect(host).toHaveAttribute('data-calls', '1')
  await host.evaluate((node) => (node as RequestHost).refresh())
  await expect(host).toHaveJSProperty('dataState', 'error')
  await host.evaluate((node) => (node as RequestHost).retry())
  await expect(host).toHaveJSProperty('dataState', 'ready')
  await host.evaluate(async (node) => {
    node.dispatchEvent(new Event('release-first'))
    await new Promise((resolve) => requestAnimationFrame(resolve))
    ;(node as RequestHost).retry()
    await (node as RequestHost).updateComplete
  })
  await expect(host).toHaveAttribute('data-calls', '3')
  await expect(host).toHaveJSProperty('dataState', 'ready')
}
