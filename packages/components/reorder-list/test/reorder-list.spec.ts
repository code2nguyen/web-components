import { test, expect, accessible } from '../../../../tests/component-fixture'
import { readFileSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'

const rows = `
  <div id="first" data-reorder-key="first" data-reorder-label="First task" style="height:60px">First</div>
  <div id="second" data-reorder-key="second" data-reorder-label="Second task" style="height:60px">Second</div>
  <div id="third" data-reorder-key="third" data-reorder-label="Third task" style="height:60px">Third</div>
`

async function visualIds(host: import('@playwright/test').Locator): Promise<string[]> {
  return host.evaluate((element) =>
    [...element.shadowRoot!.querySelectorAll<HTMLElement>('.list-item[data-assignment-id]')].map(
      (wrapper) => (wrapper.querySelector('slot') as HTMLSlotElement).assignedElements()[0]?.id ?? '',
    ),
  )
}

async function drag(page: import('@playwright/test').Page, from: string, to: string): Promise<void> {
  const source = await page.locator(from).boundingBox()
  const destination = await page.locator(to).boundingBox()
  if (!source || !destination) throw new Error('Missing drag geometry')
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(source.x + source.width / 2 + 16, source.y + source.height / 2 + 8, { steps: 3 })
  await page.mouse.move(destination.x + destination.width / 2, destination.y + destination.height - 4, { steps: 8 })
  await page.mouse.up()
}

async function startPointerDrag(page: import('@playwright/test').Page, from = '#first'): Promise<void> {
  const source = await page.locator(from).boundingBox()
  if (!source) throw new Error('Missing drag source geometry')
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(source.x + source.width / 2 + 18, source.y + source.height / 2 + 12, { steps: 3 })
}

async function startSyntheticPointerDrag(host: import('@playwright/test').Locator, pointerId: number): Promise<void> {
  await host.evaluate((element, id) => {
    const container = element.shadowRoot!.querySelector<HTMLElement>('.c2-reorder-list-container')!
    const source = element.shadowRoot!.querySelector<HTMLElement>('.list-item[data-assignment-id]')!
    const capturedPointers = new Set<number>()
    Object.defineProperties(container, {
      setPointerCapture: { configurable: true, value: (pointerId: number) => capturedPointers.add(pointerId) },
      releasePointerCapture: { configurable: true, value: (pointerId: number) => capturedPointers.delete(pointerId) },
      hasPointerCapture: { configurable: true, value: (pointerId: number) => capturedPointers.has(pointerId) },
    })
    const rect = source.getBoundingClientRect()
    source.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        composed: true,
        pointerId: id,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        clientX: rect.left + 4,
        clientY: rect.top + 4,
      }),
    )
    container.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        composed: true,
        pointerId: id,
        pointerType: 'mouse',
        isPrimary: true,
        button: 0,
        clientX: rect.left + 24,
        clientY: rect.top + 24,
      }),
    )
  }, pointerId)
  await expect(host.locator('[part="placeholder"]')).toBeVisible()
}

async function expectCleanPointerState(host: import('@playwright/test').Locator, pointerId = 1): Promise<void> {
  await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
  await expect(host.locator('[part="dragging-item"]')).not.toBeVisible()
  await expect
    .poll(() =>
      host.evaluate((element, id) => {
        const container = element.shadowRoot!.querySelector<HTMLElement>('.c2-reorder-list-container')!
        const preview = element.shadowRoot!.querySelector<HTMLElement>('[part="dragging-item"]')!
        return {
          captured: container.hasPointerCapture(id),
          left: preview.style.left,
          top: preview.style.top,
          width: preview.style.width,
          height: preview.style.height,
        }
      }, pointerId),
    )
    .toEqual({ captured: false, left: '', top: '', width: '', height: '' })
}

async function installLifecycleProbe(page: import('@playwright/test').Page, host: import('@playwright/test').Locator): Promise<void> {
  await host.evaluate((element) => {
    const probeWindow = window as Window & {
      __reorderLifecycleProbe?: {
        capturedIds: Set<number>
        container: HTMLElement
        documentKeydownListeners: number
        pendingFrames: Set<number>
        scrollListeners: number
        restore(): void
      }
    }
    probeWindow.__reorderLifecycleProbe?.restore()
    const container = element.shadowRoot!.querySelector<HTMLElement>('.c2-reorder-list-container')!
    const scroller = element.parentElement!
    const capturedIds = new Set<number>()
    const pendingFrames = new Set<number>()
    const originalSetPointerCapture = container.setPointerCapture.bind(container)
    const originalDocumentAdd = document.addEventListener.bind(document)
    const originalDocumentRemove = document.removeEventListener.bind(document)
    const originalScrollerAdd = scroller.addEventListener.bind(scroller)
    const originalScrollerRemove = scroller.removeEventListener.bind(scroller)
    const originalRequestFrame = window.requestAnimationFrame.bind(window)
    const originalCancelFrame = window.cancelAnimationFrame.bind(window)
    const probe = {
      capturedIds,
      container,
      documentKeydownListeners: 0,
      pendingFrames,
      scrollListeners: 0,
      restore() {
        container.setPointerCapture = originalSetPointerCapture
        document.addEventListener = originalDocumentAdd
        document.removeEventListener = originalDocumentRemove
        scroller.addEventListener = originalScrollerAdd
        scroller.removeEventListener = originalScrollerRemove
        window.requestAnimationFrame = originalRequestFrame
        window.cancelAnimationFrame = originalCancelFrame
        delete probeWindow.__reorderLifecycleProbe
      },
    }
    container.setPointerCapture = (pointerId: number) => {
      capturedIds.add(pointerId)
      originalSetPointerCapture(pointerId)
    }
    document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean) => {
      if (type === 'keydown') probe.documentKeydownListeners++
      originalDocumentAdd(type, listener, options)
    }) as typeof document.addEventListener
    document.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: EventListenerOptions | boolean) => {
      if (type === 'keydown') probe.documentKeydownListeners--
      originalDocumentRemove(type, listener, options)
    }) as typeof document.removeEventListener
    scroller.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean) => {
      if (type === 'scroll') probe.scrollListeners++
      originalScrollerAdd(type, listener, options)
    }) as typeof scroller.addEventListener
    scroller.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: EventListenerOptions | boolean) => {
      if (type === 'scroll') probe.scrollListeners--
      originalScrollerRemove(type, listener, options)
    }) as typeof scroller.removeEventListener
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      let frame = 0
      frame = originalRequestFrame((time) => {
        pendingFrames.delete(frame)
        callback(time)
      })
      pendingFrames.add(frame)
      return frame
    }
    window.cancelAnimationFrame = (frame: number) => {
      pendingFrames.delete(frame)
      originalCancelFrame(frame)
    }
    probeWindow.__reorderLifecycleProbe = probe
  })
}

async function lifecycleProbeSnapshot(page: import('@playwright/test').Page): Promise<{
  captured: number
  capturedIds: number[]
  documentKeydownListeners: number
  pendingFrames: number
  scrollListeners: number
}> {
  return page.evaluate(() => {
    const probe = (
      window as Window & {
        __reorderLifecycleProbe?: {
          capturedIds: Set<number>
          container: HTMLElement
          documentKeydownListeners: number
          pendingFrames: Set<number>
          scrollListeners: number
        }
      }
    ).__reorderLifecycleProbe
    if (!probe) throw new Error('Lifecycle probe is not installed')
    return {
      captured: [...probe.capturedIds].filter((pointerId) => probe.container.hasPointerCapture(pointerId)).length,
      capturedIds: [...probe.capturedIds],
      documentKeydownListeners: probe.documentKeydownListeners,
      pendingFrames: probe.pendingFrames.size,
      scrollListeners: probe.scrollListeners,
    }
  })
}

async function restoreLifecycleProbe(page: import('@playwright/test').Page): Promise<void> {
  await page.evaluate(() =>
    (
      window as Window & {
        __reorderLifecycleProbe?: { restore(): void }
      }
    ).__reorderLifecycleProbe?.restore(),
  )
}

test('initializes from authored ordinary children without success events or public numeric slots', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list aria-label="Tasks">
      <div id="first">First</div>
      <div id="placeholder" slot="placeholder">Place here</div>
      <div id="second">Second</div>
      <div id="preview" slot="dragging-item">Preview</div>
    </c2-reorder-list>
  `)
  const host = page.locator('c2-reorder-list')
  expect(await visualIds(host)).toEqual(['first', 'second'])
  await expect(host.locator('[part="container"]')).toHaveAttribute('role', 'list')
  await expect(host.locator('[role="listitem"]')).toHaveCount(2)
  // React reported the `slot` the list used to write on each item as a hydration mismatch.
  await expect(page.locator('#first')).not.toHaveAttribute('slot')
  await expect(page.locator('#second')).not.toHaveAttribute('slot')
})

test('items added later are placed without writing slot on them', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list aria-label="Tasks"><div id="first">First</div></c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await host.evaluate((element) => {
    const item = document.createElement('div')
    item.id = 'added'
    item.textContent = 'Added'
    element.prepend(item)
  })
  await expect.poll(() => visualIds(host)).toEqual(['added', 'first'])
  await expect(page.locator('#added')).toBeVisible()
  await expect(page.locator('#added')).not.toHaveAttribute('slot')
})

// Declarative shadow DOM (server rendering) always yields a named-mode shadow root, where `assign()` does nothing:
// the list then falls back to writing `slot` on its items.
test('a server-rendered shadow root falls back to slot attributes', async ({ page, renderScenario }) => {
  await renderScenario('<div id="mount"></div>')
  await page
    .locator('#mount')
    .evaluate((mount) =>
      mount.setHTMLUnsafe(
        '<c2-reorder-list aria-label="Tasks"><template shadowrootmode="open"></template><div id="first">First</div><div id="second">Second</div></c2-reorder-list>',
      ),
    )
  const host = page.locator('c2-reorder-list')
  await expect(page.locator('#first')).toHaveAttribute('slot', /^c2-reorder-item-/)
  await expect.poll(() => visualIds(host)).toEqual(['first', 'second'])
  await expect(page.locator('#second')).toBeVisible()
})

test('reconciles inserted, removed, and externally reordered children without firing success events', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await host.evaluate((element) => {
    let count = 0
    element.addEventListener('reorder', () => count++)
    const fourth = document.createElement('div')
    fourth.id = 'fourth'
    fourth.textContent = 'Fourth'
    element.insertBefore(fourth, element.firstElementChild)
    element.append(element.querySelector('#second')!)
    element.querySelector('#third')!.remove()
    ;(element as HTMLElement).dataset.reorderCount = String(count)
  })
  await expect.poll(() => visualIds(host)).toEqual(['fourth', 'first', 'second'])
  await expect(host).toHaveAttribute('data-reorder-count', '0')
})

test('commits the displayed pointer destination once and publishes canonical and legacy details', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await host.evaluate((element) => {
    element.addEventListener('reorder', (event) => {
      const detail = (event as CustomEvent).detail
      element.setAttribute(
        'data-reorder-result',
        JSON.stringify({
          id: detail.item.element.id,
          key: detail.item.key,
          from: detail.fromIndex,
          to: detail.toIndex,
          order: detail.order.map((item: { element: HTMLElement }) => item.element.id),
          input: detail.inputMethod,
          bubbles: event.bubbles,
          composed: event.composed,
          cancelable: event.cancelable,
        }),
      )
    })
    element.addEventListener('change', (event) => element.setAttribute('data-change-result', JSON.stringify((event as CustomEvent).detail)))
  })
  await drag(page, '#first', '#third')
  await expect.poll(() => visualIds(host)).toEqual(['second', 'third', 'first'])
  await expect(host).toHaveAttribute(
    'data-reorder-result',
    JSON.stringify({
      id: 'first',
      key: 'first',
      from: 0,
      to: 2,
      order: ['second', 'third', 'first'],
      input: 'mouse',
      bubbles: true,
      composed: true,
      cancelable: false,
    }),
  )
  await expect(host).toHaveAttribute('data-change-result', '[2,0,1]')
})

test('keeps threshold, no-op, readonly, and nested-control interactions event-free', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list aria-label="Tasks">
      <div id="first" style="height:60px">First <button id="action" type="button">Open</button></div>
      <div id="second" style="height:60px">Second</div>
    </c2-reorder-list>
  `)
  const host = page.locator('c2-reorder-list')
  await host.evaluate((element) => {
    element.dataset.events = '0'
    element.addEventListener('reorder', () => (element.dataset.events = String(Number(element.dataset.events) + 1)))
  })
  await page.locator('#action').click()
  const first = await page.locator('#first').boundingBox()
  if (!first) throw new Error('Missing row')
  await page.mouse.move(first.x + 10, first.y + 10)
  await page.mouse.down()
  await page.mouse.move(first.x + 14, first.y + 12)
  await page.mouse.up()
  await expect(host).toHaveAttribute('data-events', '0')
  expect(await visualIds(host)).toEqual(['first', 'second'])
})

test('cancels pointer reorder on Escape and clears transient feedback', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  const first = await page.locator('#first').boundingBox()
  if (!first) throw new Error('Missing row')
  await page.mouse.move(first.x + 20, first.y + 20)
  await page.mouse.down()
  await page.mouse.move(first.x + 40, first.y + 40, { steps: 3 })
  await expect(host.locator('[part="placeholder"]')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
  await expect(host.locator('[part="dragging-item"]')).not.toBeVisible()
  expect(await visualIds(host)).toEqual(['first', 'second', 'third'])
})

test('keeps the drag preview under the pointer inside an ancestor that contains fixed elements', async ({ page, renderScenario }) => {
  // A transformed ancestor becomes the containing block of the fixed preview, as a size container does in Safari.
  await renderScenario(
    `<div style="margin:120px 0 0 80px;transform:translateZ(0)"><c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list></div>`,
  )
  const host = page.locator('c2-reorder-list')
  const first = await page.locator('#first').boundingBox()
  if (!first) throw new Error('Missing row')
  await page.mouse.move(first.x + 20, first.y + 20)
  await page.mouse.down()
  await page.mouse.move(first.x + 30, first.y + 70, { steps: 4 })
  const preview = await host.locator('[part="dragging-item"]').boundingBox()
  await page.mouse.up()
  expect(preview).not.toBeNull()
  // The pointer stays over the preview, at the point where it picked the row up.
  expect(preview!.x).toBeLessThanOrEqual(first.x + 30)
  expect(preview!.x + preview!.width).toBeGreaterThanOrEqual(first.x + 30)
  expect(preview!.y).toBeLessThanOrEqual(first.y + 70)
  expect(preview!.y + preview!.height).toBeGreaterThanOrEqual(first.y + 70)
})

test('supports keyboard pickup, movement, commit, focus retention, and cancellation', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  const firstWrapper = host.locator('.list-item[data-assignment-id]').first()
  const firstAssignmentId = await firstWrapper.getAttribute('data-assignment-id')
  if (!firstAssignmentId) throw new Error('Missing stable assignment id')
  const movedItemWrapper = host.locator(`.list-item[data-assignment-id="${firstAssignmentId}"]`)
  await firstWrapper.focus()
  await firstWrapper.press('Space')
  await movedItemWrapper.press('ArrowDown')
  await movedItemWrapper.press('End')
  await movedItemWrapper.press('Space')
  await expect.poll(() => visualIds(host)).toEqual(['second', 'third', 'first'])
  await expect(host.locator('.list-item[data-assignment-id]').last()).toBeFocused()
  await expect(host.locator('[role="status"]')).toContainText('moved from position 1 to 3')

  await movedItemWrapper.press('Space')
  await movedItemWrapper.press('Home')
  await movedItemWrapper.press('Escape')
  expect(await visualIds(host)).toEqual(['second', 'third', 'first'])
  await expect(host.locator('[role="status"]')).toContainText('returned to position 3')
})

test('announces and describes keyboard reordering in the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr"><c2-reorder-list editable aria-label="Tâches">${rows}</c2-reorder-list></div>`)
  const host = page.locator('c2-reorder-list')
  const firstWrapper = host.locator('.list-item[data-assignment-id]').first()
  await expect(firstWrapper).toHaveAccessibleDescription(/^Appuyez sur Espace pour saisir un élément/)
  await firstWrapper.focus()
  await firstWrapper.press('Space')
  await expect(host.locator('[role="status"]')).toContainText('First task saisi, position 1 sur 3.')
  await page.keyboard.press('Escape')
  await expect(host.locator('[role="status"]')).toContainText('First task revenu à la position 1.')
})

test('keeps fixed rows at absolute positions while movable rows cross them', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list editable aria-label="Tasks">
      <div id="a">A</div><div id="fixed" data-fixed>Fixed</div><div id="b">B</div><div id="c">C</div>
    </c2-reorder-list>
  `)
  const host = page.locator('c2-reorder-list')
  const first = host.locator('.list-item[data-assignment-id]').first()
  await first.focus()
  await first.press('Space')
  await first.press('End')
  await first.press('Space')
  expect(await visualIds(host)).toEqual(['b', 'fixed', 'c', 'a'])
  await expect(host.locator('.list-item[data-assignment-id]').nth(1)).toHaveAttribute('tabindex', '-1')
})

test('treats data-fixed false and zero as movable', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list editable aria-label="Tasks">
      <div id="a" data-fixed="false">A</div><div id="b" data-fixed="0">B</div><div id="fixed" data-fixed>Fixed</div>
    </c2-reorder-list>
  `)
  const wrappers = page.locator('c2-reorder-list').locator('.list-item[data-assignment-id]')
  await expect(wrappers.nth(0)).toHaveAttribute('tabindex', '0')
  await wrappers.nth(1).focus()
  await expect(wrappers.nth(1)).toHaveAttribute('tabindex', '0')
  await expect(wrappers.nth(2)).toHaveAttribute('tabindex', '-1')
})

test('rejects duplicate keys with one actionable error and no success event', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list editable aria-label="Tasks">
      <div data-reorder-key="same">A</div><div data-reorder-key="same">B</div>
    </c2-reorder-list>
  `)
  const host = page.locator('c2-reorder-list')
  await host.evaluate((element) => {
    element.dataset.errors = '0'
    element.dataset.success = '0'
    element.addEventListener('reorder-error', (event) => {
      element.dataset.errors = String(Number(element.dataset.errors) + 1)
      element.dataset.errorKey = (event as CustomEvent).detail.key
    })
    element.addEventListener('reorder', () => (element.dataset.success = String(Number(element.dataset.success) + 1)))
  })
  const first = host.locator('.list-item[data-assignment-id]').first()
  await first.focus()
  await first.press('Space')
  await expect(host).toHaveAttribute('data-errors', '1')
  await expect(host).toHaveAttribute('data-error-key', 'same')
  await expect(host).toHaveAttribute('data-success', '0')
  await expect(host.locator('[role="status"]')).toContainText('used more than once')
})

test('maps touch and pen pointer contracts to canonical input methods', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  for (const pointerType of ['touch', 'pen']) {
    await host.evaluate(async (element, type) => {
      const container = element.shadowRoot!.querySelector<HTMLElement>('.c2-reorder-list-container')!
      const wrappers = element.shadowRoot!.querySelectorAll<HTMLElement>('.list-item[data-assignment-id]')
      Object.defineProperties(container, {
        setPointerCapture: { configurable: true, value: () => undefined },
        hasPointerCapture: { configurable: true, value: () => false },
      })
      const source = wrappers[0].getBoundingClientRect()
      const emit = (targetElement: Element, name: string, x: number, y: number) =>
        targetElement.dispatchEvent(
          new PointerEvent(name, { bubbles: true, composed: true, pointerId: 42, pointerType: type, isPrimary: true, button: 0, clientX: x, clientY: y }),
        )
      element.addEventListener(
        'reorder',
        (event) => {
          element.setAttribute('data-input-method', (event as CustomEvent).detail.inputMethod)
        },
        { once: true },
      )
      emit(wrappers[0], 'pointerdown', source.left + 5, source.top + 5)
      // A pen picks the row up as it moves, a finger by holding it for a moment.
      if (type === 'pen') emit(container, 'pointermove', source.left + 24, source.top + 24)
      while (!element.shadowRoot!.querySelector('[part="placeholder"]')) await new Promise(requestAnimationFrame)
      const target = container.getBoundingClientRect()
      emit(container, 'pointermove', target.left + 5, target.bottom - 2)
      emit(container, 'pointerup', target.left + 5, target.bottom - 2)
    }, pointerType)
    await expect(host).toHaveAttribute('data-input-method', pointerType)
    // Re-appending the same children in the same order keeps the committed order, so reset through `value`.
    await host.evaluate((element) => ((element as HTMLElement & { value: string[] }).value = ['first', 'second', 'third']))
    await expect.poll(() => visualIds(host)).toEqual(['first', 'second', 'third'])
  }
})

test('auto-scrolls the nearest eligible ancestor and honors auto-scroll-disabled', async ({ page, renderScenario }) => {
  await renderScenario(`
    <div id="scroller" style="height:150px;overflow-y:auto;margin-top:80px">
      <c2-reorder-list editable aria-label="Tasks">
        ${Array.from({ length: 8 }, (_, index) => `<div id="row-${index}" style="height:${44 + (index % 3) * 12}px">Row ${index}</div>`).join('')}
      </c2-reorder-list>
    </div>
  `)
  const scroller = page.locator('#scroller')
  const first = await page.locator('#row-0').boundingBox()
  const box = await scroller.boundingBox()
  if (!first || !box) throw new Error('Missing scroll geometry')
  await page.mouse.move(first.x + 10, first.y + 10)
  await page.mouse.down()
  await page.mouse.move(first.x + 30, first.y + 30)
  await page.mouse.move(box.x + 20, box.y + box.height - 2)
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
  await page.mouse.up()

  await scroller.evaluate((element) => (element.scrollTop = 0))
  await page.locator('c2-reorder-list').evaluate((element) => element.setAttribute('auto-scroll-disabled', ''))
  const resetFirst = await page.locator('#row-0').boundingBox()
  if (!resetFirst) throw new Error('Missing reset row')
  await page.mouse.move(resetFirst.x + 10, resetFirst.y + 10)
  await page.mouse.down()
  await page.mouse.move(resetFirst.x + 30, resetFirst.y + 30)
  await page.mouse.move(box.x + 20, box.y + box.height - 2)
  await page.waitForTimeout(100)
  expect(await scroller.evaluate((element) => element.scrollTop)).toBe(0)
  await page.mouse.up()
})

test('cancels cleanly when children mutate or editing becomes unavailable', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  const start = async () => {
    const first = await page.locator('#first').boundingBox()
    if (!first) throw new Error('Missing active row')
    await page.mouse.move(first.x + 10, first.y + 10)
    await page.mouse.down()
    await page.mouse.move(first.x + 30, first.y + 30)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
  }

  await start()
  await host.evaluate((element) => element.append(document.createElement('div')))
  await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
  await page.mouse.up()
  expect((await visualIds(host)).filter(Boolean)).toEqual(['first', 'second', 'third'])

  await start()
  await host.evaluate(async (element) => {
    ;(element as HTMLElement & { editable: boolean; updateComplete: Promise<boolean> }).editable = false
    await (element as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete
  })
  await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
  await page.mouse.up()
  expect((await visualIds(host)).filter(Boolean)).toEqual(['first', 'second', 'third'])
})

test('keeps event cardinality exact across 100 completed, canceled, and no-op keyboard attempts', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const result = await page.locator('c2-reorder-list').evaluate(async (element) => {
    const host = element as HTMLElement & { updateComplete: Promise<boolean> }
    let reorders = 0
    let changes = 0
    host.addEventListener('reorder', () => reorders++)
    host.addEventListener('change', () => changes++)
    const key = async (wrapper: HTMLElement, value: string, code = value) => {
      wrapper.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: value, code }))
      await host.updateComplete
    }
    for (let attempt = 0; attempt < 100; attempt++) {
      const wrapper = host.shadowRoot!.querySelector<HTMLElement>('.list-item[data-assignment-id][tabindex="0"]')!
      if (attempt % 3 === 0) {
        const atEnd = wrapper.getAttribute('aria-posinset') === wrapper.getAttribute('aria-setsize')
        await key(wrapper, ' ', 'Space')
        await key(wrapper, atEnd ? 'Home' : 'End')
        await key(wrapper, ' ', 'Space')
      } else if (attempt % 3 === 1) {
        await key(wrapper, ' ', 'Space')
        await key(wrapper, 'Escape')
      } else {
        await key(wrapper, ' ', 'Space')
        await key(wrapper, ' ', 'Space')
      }
    }
    return { reorders, changes }
  })
  expect(result).toEqual({ reorders: 34, changes: 34 })
})

test('moves an item across a 20-item list by keyboard within the success budget', async ({ page, renderScenario }) => {
  const twenty = Array.from({ length: 20 }, (_, index) => `<div id="item-${index}" data-reorder-key="${index}">Item ${index}</div>`).join('')
  await renderScenario(`<c2-reorder-list editable aria-label="Twenty tasks">${twenty}</c2-reorder-list>`)
  const elapsed = await page.locator('c2-reorder-list').evaluate(async (element) => {
    const host = element as HTMLElement & { updateComplete: Promise<boolean> }
    const wrapper = host.shadowRoot!.querySelector<HTMLElement>('.list-item[data-assignment-id][tabindex="0"]')!
    const key = async (value: string, code = value) => {
      wrapper.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, composed: true, key: value, code }))
      await host.updateComplete
    }
    const started = performance.now()
    await key(' ', 'Space')
    await key('End')
    await key(' ', 'Space')
    return performance.now() - started
  })
  expect(elapsed).toBeLessThan(10_000)
  await expect.poll(() => visualIds(page.locator('c2-reorder-list'))).toEqual([...Array.from({ length: 19 }, (_, index) => `item-${index + 1}`), 'item-0'])
})

test('resolves aria-labelledby into a shadow-list accessible name', async ({ page, renderScenario }) => {
  await renderScenario(`<h2 id="queue-title">Release priorities</h2><c2-reorder-list editable aria-labelledby="queue-title">${rows}</c2-reorder-list>`)
  // The heading is referenced (`ariaLabelledByElements`); a browser without element reflection gets its text instead.
  const name = () =>
    page
      .locator('c2-reorder-list')
      .locator('[part="container"]')
      .evaluate((container) => {
        const labels = (container as HTMLElement & { ariaLabelledByElements?: Element[] | null }).ariaLabelledByElements ?? []
        return labels.map((label) => label.textContent).join(' ') || container.getAttribute('aria-label')
      })
  await expect.poll(name).toBe('Release priorities')
})

test('exposes public parts, variables, default feedback, and reduced-motion behavior', async ({ page, renderScenario }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await expect(host.locator('[part="container"]')).toBeVisible()
  await expect(host.locator('[part="item"]')).toHaveCount(3)
  await page.addStyleTag({
    content: `c2-reorder-list { --c2-reorder-list__item__focus--outline-color: rgb(1, 2, 3); --c2-reorder-list__placeholder--border-color: rgb(4, 5, 6); }`,
  })
  const wrapper = host.locator('[part="item"]').first()
  await wrapper.focus()
  await expect(wrapper).toHaveCSS('outline-color', 'rgb(1, 2, 3)')
  await expect(wrapper).toHaveCSS('transition-duration', '0s')
  await startSyntheticPointerDrag(host, 61)
  const placeholder = host.locator('[part="placeholder"]')
  await expect(placeholder).toHaveCSS('border-bottom-width', '2px')
  await expect(placeholder).toHaveCSS('border-bottom-style', 'dashed')
  await expect(placeholder).toHaveCSS('border-bottom-color', 'rgb(4, 5, 6)')
})

test('has no representative WCAG A/AA violations and preserves nested controls', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list editable aria-label="Task priority">
      <div data-reorder-label="Review task">Review <button type="button">Open details</button></div>
      <div data-reorder-label="Publish task">Publish</div>
    </c2-reorder-list>
  `)
  await accessible(page)
  await page.getByRole('button', { name: 'Open details' }).focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Open details' })).toBeFocused()
  expect(await visualIds(page.locator('c2-reorder-list'))).toEqual(['', ''])
})

test('reads drag-start-threshold and auto-scroll-disabled, and forwards the lowercase spellings with a warning', async ({ page, renderScenario }) => {
  const read = () =>
    page.locator('c2-reorder-list').evaluate((element) => {
      const host = element as HTMLElement & { dragStartThreshold: number; autoScrollDisabled: boolean }
      return { threshold: host.dragStartThreshold, disabled: host.autoScrollDisabled }
    })

  await renderScenario(`<c2-reorder-list editable drag-start-threshold="24" auto-scroll-disabled aria-label="Tasks">${rows}</c2-reorder-list>`)
  expect(await read()).toEqual({ threshold: 24, disabled: true })
  await page.locator('c2-reorder-list').evaluate((element) => {
    element.setAttribute('drag-start-threshold', '4')
    element.removeAttribute('auto-scroll-disabled')
  })
  await expect.poll(read).toEqual({ threshold: 4, disabled: false })

  const warnings: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text())
  })
  await renderScenario(`<c2-reorder-list editable dragstartthreshold="18" autoscrolldisabled aria-label="Tasks">${rows}</c2-reorder-list>`)
  expect(await read()).toEqual({ threshold: 18, disabled: true })
  await expect.poll(() => warnings.join('\n')).toContain('"drag-start-threshold"')
  expect(warnings.join('\n')).toContain('"auto-scroll-disabled"')
})

test('keeps generated manifest property and attribute defaults literal and synchronized', () => {
  const manifest = JSON.parse(readFileSync(new URL('../custom-elements.json', import.meta.url), 'utf8')) as {
    modules: Array<{
      declarations: Array<{
        tagName?: string
        members?: Array<{ name: string; default?: string }>
        attributes?: Array<{ name: string; default?: string }>
      }>
    }>
  }
  const declaration = manifest.modules.flatMap((module) => module.declarations).find((candidate) => candidate.tagName === 'c2-reorder-list')
  expect(declaration?.members?.find((member) => member.name === 'dragStartThreshold')?.default).toBe('10')
  expect(declaration?.attributes?.find((attribute) => attribute.name === 'drag-start-threshold')?.default).toBe('10')
  expect(declaration?.attributes?.find((attribute) => attribute.name === 'auto-scroll-disabled')?.default).toBe('false')
  expect(declaration?.attributes?.map((attribute) => attribute.name)).not.toContain('dragstartthreshold')
  expect(declaration?.attributes?.map((attribute) => attribute.name)).not.toContain('autoscrolldisabled')
})

test('keeps interactive custom feedback inert and outside the focus order', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list editable aria-label="Tasks">
      ${rows}
      <button id="placeholder-action" slot="placeholder" type="button">Choose destination</button>
      <a id="preview-action" slot="dragging-item" href="#preview">Preview details</a>
    </c2-reorder-list>
  `)
  const host = page.locator('c2-reorder-list')
  await host.evaluate((element) => {
    element.dataset.activations = '0'
    for (const child of element.querySelectorAll('#placeholder-action, #preview-action')) {
      child.addEventListener('click', () => (element.dataset.activations = String(Number(element.dataset.activations) + 1)))
    }
  })
  await startSyntheticPointerDrag(host, 52)
  await expect(host.locator('[part="placeholder"]')).toBeVisible()
  await expect(host.locator('[part="placeholder"]')).toHaveAttribute('inert', '')
  await expect(host.locator('[part="dragging-item"]')).toHaveAttribute('inert', '')

  for (const selector of ['#placeholder-action', '#preview-action']) {
    await page.locator(selector).evaluate((element) => (element as HTMLElement).focus())
    await expect(page.locator(selector)).not.toBeFocused()
  }

  const activeTargets = await Promise.all(['#placeholder-action', '#preview-action'].map((selector) => page.locator(selector).boundingBox()))
  for (const target of activeTargets) {
    if (!target) throw new Error('Missing active feedback geometry')
    await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2)
  }
  await expect(host).toHaveAttribute('data-activations', '0')
  expect(page.url()).not.toContain('#preview')

  await host.locator('[part="container"]').dispatchEvent('pointercancel', { pointerId: 52, pointerType: 'mouse', isPrimary: true })
  await expectCleanPointerState(host, 52)
  for (const target of activeTargets) {
    if (!target) continue
    await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2)
  }
  await expect(host).toHaveAttribute('data-activations', '0')
  expect(page.url()).not.toContain('#preview')
})

test('cancels pointer and keyboard sessions for hidden and zero-sized required regions', async ({ page, renderScenario }) => {
  const cases = ['host', 'container', 'item', 'wrapper'] as const
  const states = ['hidden', 'zero-sized'] as const
  const inputs = ['pointer', 'keyboard'] as const

  for (const input of inputs) {
    for (const target of cases) {
      for (const state of states) {
        await test.step(`${input} ${target} ${state}`, async () => {
          await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
          const host = page.locator('c2-reorder-list')
          await host.evaluate((element) => {
            element.dataset.successes = '0'
            element.addEventListener('reorder', () => (element.dataset.successes = String(Number(element.dataset.successes) + 1)))
          })
          if (input === 'pointer') await startPointerDrag(page)
          else {
            const wrapper = host.locator('.list-item[data-assignment-id]').first()
            await wrapper.focus()
            await wrapper.press('Space')
          }

          await host.evaluate(
            (element, value) => {
              const [targetName, stateName, inputName] = value as [typeof target, typeof state, typeof input]
              const activeItem = element.querySelector<HTMLElement>('#first')!
              const container = element.shadowRoot!.querySelector<HTMLElement>('[part="container"]')!
              const activeWrapper = element.shadowRoot!.querySelector<HTMLElement>(
                inputName === 'pointer' ? '[part="placeholder"]' : '.list-item[data-assignment-id]',
              )!
              const targetElement =
                targetName === 'host' ? (element as HTMLElement) : targetName === 'container' ? container : targetName === 'item' ? activeItem : activeWrapper
              if (stateName === 'hidden') targetElement.style.visibility = 'hidden'
              else {
                targetElement.style.width = '0px'
                targetElement.style.height = '0px'
                targetElement.style.padding = '0px'
                targetElement.style.border = '0px'
                targetElement.style.overflow = 'hidden'
              }
            },
            [target, state, input],
          )
          await expect
            .poll(() =>
              host.evaluate((element) => ({
                status: element.shadowRoot!.querySelector('[role="status"]')?.textContent ?? '',
                placeholders: element.shadowRoot!.querySelectorAll('[part="placeholder"]').length,
              })),
            )
            .toEqual({
              status: 'Reordering canceled because the item or list is not visible.',
              placeholders: 0,
            })
          await host.evaluate((element) => {
            for (const targetElement of [
              element as HTMLElement,
              element.querySelector<HTMLElement>('#first')!,
              element.shadowRoot!.querySelector<HTMLElement>('[part="container"]')!,
              element.shadowRoot!.querySelector<HTMLElement>('.list-item[data-assignment-id]')!,
            ]) {
              targetElement.removeAttribute('style')
            }
          })
          if (input === 'pointer') await page.mouse.up()
          await expectCleanPointerState(host)
          expect(await visualIds(host)).toEqual(['first', 'second', 'third'])
          await expect(host).toHaveAttribute('data-successes', '0')
        })
      }
    }
  }
})

test('stops active auto-scroll when invalid visibility cancels a pointer session', async ({ page, renderScenario }) => {
  await renderScenario(`
    <div id="visibility-scroller" style="height:150px;overflow-y:auto">
      <c2-reorder-list editable aria-label="Tasks">
        ${Array.from({ length: 8 }, (_, index) => `<div id="visibility-${index}" style="height:54px">Row ${index}</div>`).join('')}
      </c2-reorder-list>
    </div>
  `)
  const host = page.locator('c2-reorder-list')
  const scroller = page.locator('#visibility-scroller')
  await host.evaluate((element) => {
    element.dataset.successes = '0'
    element.addEventListener('reorder', () => (element.dataset.successes = String(Number(element.dataset.successes) + 1)))
  })
  await installLifecycleProbe(page, host)
  try {
    await startPointerDrag(page, '#visibility-0')
    const box = await scroller.boundingBox()
    if (!box) throw new Error('Missing visibility scroll geometry')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 1)
    await expect.poll(() => lifecycleProbeSnapshot(page)).toMatchObject({ captured: 1, documentKeydownListeners: 1, pendingFrames: 1 })
    await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)

    await page.locator('#visibility-0').evaluate((element) => (element.style.visibility = 'hidden'))
    await expect
      .poll(() => lifecycleProbeSnapshot(page))
      .toMatchObject({
        captured: 0,
        documentKeydownListeners: 0,
        pendingFrames: 0,
        scrollListeners: 0,
      })
    const settledScrollTop = await scroller.evaluate((element) => element.scrollTop)
    await page.waitForTimeout(100)
    expect(await scroller.evaluate((element) => element.scrollTop)).toBe(settledScrollTop)

    await page.locator('#visibility-0').evaluate((element) => element.style.removeProperty('visibility'))
    await page.mouse.up()
    await expectCleanPointerState(host)
    expect(await visualIds(host)).toEqual(Array.from({ length: 8 }, (_, index) => `visibility-${index}`))
    await expect(host).toHaveAttribute('data-successes', '0')
  } finally {
    await restoreLifecycleProbe(page)
  }
})

test('cleans up outside release, pointercancel, and unexpected lost capture', async ({ page, renderScenario }) => {
  const hostMarkup = `<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`

  await renderScenario(hostMarkup)
  let host = page.locator('c2-reorder-list')
  await startPointerDrag(page)
  await page.mouse.move(0, 0)
  await page.mouse.up()
  await expectCleanPointerState(host)

  await renderScenario(hostMarkup)
  host = page.locator('c2-reorder-list')
  await startSyntheticPointerDrag(host, 42)
  await host.locator('[part="container"]').dispatchEvent('pointercancel', { pointerId: 42, pointerType: 'mouse', isPrimary: true })
  await expectCleanPointerState(host, 42)

  await renderScenario(hostMarkup)
  host = page.locator('c2-reorder-list')
  await startSyntheticPointerDrag(host, 43)
  await host.locator('[part="container"]').dispatchEvent('lostpointercapture', { pointerId: 43, pointerType: 'mouse', isPrimary: true })
  await expectCleanPointerState(host, 43)
})

test('releases observable resources on every pointer cancellation path', async ({ page, renderScenario }) => {
  const cancellationCases = ['outside release', 'pointercancel', 'lost capture', 'active item removal', 'empty list', 'disconnect'] as const

  for (const cancellation of cancellationCases) {
    await test.step(cancellation, async () => {
      await renderScenario(`
        <div id="lifecycle-scroller" style="height:150px;overflow-y:auto">
          <c2-reorder-list editable aria-label="Tasks">
            ${Array.from({ length: 8 }, (_, index) => `<div id="lifecycle-${index}" style="height:54px">Row ${index}</div>`).join('')}
          </c2-reorder-list>
        </div>
      `)
      const host = page.locator('c2-reorder-list')
      await installLifecycleProbe(page, host)
      try {
        await startPointerDrag(page, '#lifecycle-0')
        const scroller = page.locator('#lifecycle-scroller')
        const box = await scroller.boundingBox()
        if (!box) throw new Error('Missing lifecycle scroll geometry')
        await page.mouse.move(box.x + box.width / 2, box.y + box.height - 1)
        await expect
          .poll(() => lifecycleProbeSnapshot(page))
          .toMatchObject({
            captured: 1,
            documentKeydownListeners: 1,
            pendingFrames: 1,
            scrollListeners: 0,
          })
        const pointerId = (await lifecycleProbeSnapshot(page)).capturedIds[0]
        if (pointerId === undefined) throw new Error('Missing captured pointer id')

        if (cancellation === 'outside release') {
          await page.mouse.move(0, 0)
          await page.mouse.up()
        } else if (cancellation === 'pointercancel') {
          await host.locator('[part="container"]').dispatchEvent('pointercancel', { pointerId, pointerType: 'mouse', isPrimary: true })
          await page.mouse.up()
        } else if (cancellation === 'lost capture') {
          await host.locator('[part="container"]').dispatchEvent('lostpointercapture', { pointerId, pointerType: 'mouse', isPrimary: true })
          await page.mouse.up()
        } else if (cancellation === 'active item removal') {
          await page.locator('#lifecycle-0').evaluate((element) => element.remove())
          await page.mouse.up()
        } else if (cancellation === 'empty list') {
          await host.evaluate((element) => {
            for (const child of [...element.children]) if (!['placeholder', 'dragging-item'].includes((child as HTMLElement).slot)) child.remove()
          })
          await page.mouse.up()
        } else {
          await host.evaluate((element) => element.remove())
          await page.mouse.up()
        }

        await expect
          .poll(() => lifecycleProbeSnapshot(page))
          .toMatchObject({
            captured: 0,
            documentKeydownListeners: 0,
            pendingFrames: 0,
            scrollListeners: 0,
          })
      } finally {
        await restoreLifecycleProbe(page)
      }
    })
  }
})

test('cancels on active-item removal, emptying, and disconnect with surviving content intact', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="mount"><c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list></div>`)
  let host = page.locator('c2-reorder-list')
  await startPointerDrag(page)
  await page.locator('#first').evaluate((element) => element.remove())
  await expectCleanPointerState(host)
  expect(await visualIds(host)).toEqual(['second', 'third'])
  await page.mouse.up()

  await startPointerDrag(page, '#second')
  await host.evaluate((element) => {
    for (const child of [...element.children]) if (!['placeholder', 'dragging-item'].includes((child as HTMLElement).slot)) child.remove()
  })
  await expectCleanPointerState(host)
  expect(await visualIds(host)).toEqual([])
  await page.mouse.up()

  await renderScenario(`<div id="mount"><c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list></div>`)
  await startPointerDrag(page)
  await page.evaluate(() => {
    const component = document.querySelector('c2-reorder-list')!
    ;(window as Window & { detachedReorderList?: Element }).detachedReorderList = component
    component.remove()
  })
  await page.evaluate(() => document.querySelector('#mount')!.append((window as Window & { detachedReorderList?: Element }).detachedReorderList!))
  host = page.locator('c2-reorder-list')
  await expectCleanPointerState(host)
  expect(await visualIds(host)).toEqual(['first', 'second', 'third'])
  await page.mouse.up()
})

test('tracks destinations through page and ancestor scroll, transforms, RTL, and live height changes', async ({ page, renderScenario }) => {
  await renderScenario(`
    <div style="height:320px"></div>
    <div id="scroller" dir="rtl" style="height:360px;overflow-y:auto;transform:translateX(18px);margin:24px">
      <c2-reorder-list editable aria-label="Tasks">
        <div id="geo-0" style="height:52px">Zero</div>
        <div id="geo-1" style="height:74px">One</div>
        <div id="geo-2" style="height:46px">Two</div>
        <div id="geo-3" style="height:82px">Three</div>
        <div id="geo-4" style="height:120px">Four</div>
      </c2-reorder-list>
    </div>
    <div style="height:400px"></div>
  `)
  await page.evaluate(() => {
    window.scrollTo(0, 240)
    document.querySelector<HTMLElement>('#scroller')!.scrollTop = 24
  })
  await startPointerDrag(page, '#geo-0')
  // The grab point sits in the scroller's top edge zone, so it auto-scrolls to the start: measure once that settled.
  // The drop point below stays inside the scroller and out of its bottom edge zone, so nothing scrolls under the
  // pointer between the move and the release, however slow the runner.
  const scroller = page.locator('#scroller')
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBe(0)
  await page.locator('#geo-2').evaluate((element) => (element.style.height = '96px'))
  const destination = await page.locator('#geo-3').boundingBox()
  if (!destination) throw new Error('Missing transformed destination geometry')
  await page.mouse.move(destination.x + destination.width / 2, destination.y + destination.height - 4, { steps: 6 })
  await page.mouse.up()
  await expect.poll(() => visualIds(page.locator('c2-reorder-list'))).toEqual(['geo-1', 'geo-2', 'geo-3', 'geo-0', 'geo-4'])
})

test('stops auto-scroll at a boundary and leaves no work after cancellation', async ({ page, renderScenario }) => {
  await renderScenario(`
    <div id="scroller" style="height:150px;overflow-y:auto">
      <c2-reorder-list editable aria-label="Tasks">
        ${Array.from({ length: 8 }, (_, index) => `<div id="boundary-${index}" style="height:54px">Row ${index}</div>`).join('')}
      </c2-reorder-list>
    </div>
  `)
  const scroller = page.locator('#scroller')
  await scroller.evaluate((element) => (element.scrollTop = element.scrollHeight))
  const maximum = await scroller.evaluate((element) => element.scrollHeight - element.clientHeight)
  await startPointerDrag(page, '#boundary-7')
  const box = await scroller.boundingBox()
  if (!box) throw new Error('Missing boundary geometry')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 1)
  await page.waitForTimeout(100)
  expect(await scroller.evaluate((element) => element.scrollTop)).toBe(maximum)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  const settled = await scroller.evaluate((element) => element.scrollTop)
  await page.waitForTimeout(100)
  expect(await scroller.evaluate((element) => element.scrollTop)).toBe(settled)
  await expectCleanPointerState(page.locator('c2-reorder-list'))
})

test('coalesces 100-item destination renders and keeps one auto-scroll frame pending', async ({ page, renderScenario }) => {
  await renderScenario(`
    <div id="performance-scroller" style="height:220px;overflow-y:auto">
      <c2-reorder-list editable auto-scroll-disabled aria-label="One hundred tasks">
        ${Array.from({ length: 100 }, (_, index) => `<div id="performance-${index}" style="height:32px">Row ${index}</div>`).join('')}
      </c2-reorder-list>
    </div>
  `)
  const result = await page.locator('c2-reorder-list').evaluate(async (element) => {
    const host = element as HTMLElement & {
      autoScrollDisabled: boolean
      requestUpdate(): void
      updateComplete: Promise<boolean>
      updated(changedProperties: unknown): void
    }
    const container = host.shadowRoot!.querySelector<HTMLElement>('.c2-reorder-list-container')!
    const wrappers = host.shadowRoot!.querySelectorAll<HTMLElement>('.list-item[data-assignment-id]')
    Object.defineProperties(container, {
      setPointerCapture: { configurable: true, value: () => undefined },
      hasPointerCapture: { configurable: true, value: () => false },
    })
    const originalDocumentAdd = document.addEventListener.bind(document)
    const originalDocumentRemove = document.removeEventListener.bind(document)
    let documentKeydownListeners = 0
    document.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean) => {
      if (type === 'keydown') documentKeydownListeners++
      originalDocumentAdd(type, listener, options)
    }) as typeof document.addEventListener
    document.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: EventListenerOptions | boolean) => {
      if (type === 'keydown') documentKeydownListeners--
      originalDocumentRemove(type, listener, options)
    }) as typeof document.removeEventListener
    const emit = (target: Element, name: string, x: number, y: number) =>
      target.dispatchEvent(
        new PointerEvent(name, { bubbles: true, composed: true, pointerId: 77, pointerType: 'mouse', isPrimary: true, button: 0, clientX: x, clientY: y }),
      )
    const source = wrappers[0].getBoundingClientRect()
    emit(wrappers[0], 'pointerdown', source.left + 4, source.top + 4)
    emit(container, 'pointermove', source.left + 24, source.top + 24)
    await host.updateComplete

    const originalUpdated = host.updated.bind(host)
    let renders = 0
    host.updated = (changedProperties: unknown) => {
      renders++
      originalUpdated(changedProperties)
    }
    const destination = wrappers[50].getBoundingClientRect()
    for (let index = 0; index < 12; index++) emit(container, 'pointermove', destination.left + 4, destination.top + destination.height / 2)
    await host.updateComplete
    const destinationRenders = renders

    const originalRequestFrame = window.requestAnimationFrame.bind(window)
    const originalCancelFrame = window.cancelAnimationFrame.bind(window)
    const pending = new Set<number>()
    let maximumPendingFrames = 0
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      let frame = 0
      frame = originalRequestFrame((time) => {
        pending.delete(frame)
        callback(time)
      })
      pending.add(frame)
      maximumPendingFrames = Math.max(maximumPendingFrames, pending.size)
      return frame
    }
    window.cancelAnimationFrame = (frame: number) => {
      pending.delete(frame)
      originalCancelFrame(frame)
    }
    host.autoScrollDisabled = false
    const scrollRect = document.querySelector<HTMLElement>('#performance-scroller')!.getBoundingClientRect()
    for (let index = 0; index < 6; index++) emit(container, 'pointermove', scrollRect.left + 8, scrollRect.bottom - 1)
    await new Promise((resolve) => setTimeout(resolve, 100))
    emit(container, 'pointercancel', scrollRect.left + 8, scrollRect.bottom - 1)
    const pendingFramesAfterCancel = pending.size
    window.requestAnimationFrame = originalRequestFrame
    window.cancelAnimationFrame = originalCancelFrame
    document.addEventListener = originalDocumentAdd
    document.removeEventListener = originalDocumentRemove
    return { destinationRenders, maximumPendingFrames, pendingFramesAfterCancel, documentKeydownListeners }
  })
  expect(result.destinationRenders).toBe(1)
  expect(result.maximumPendingFrames).toBeLessThanOrEqual(1)
  expect(result.pendingFramesAfterCancel).toBe(0)
  expect(result.documentKeydownListeners).toBe(0)
  await expectCleanPointerState(page.locator('c2-reorder-list'))
})

// Swipe ------------------------------------------------------------------------------------------------------------

async function swipeItem(page: import('@playwright/test').Page, selector: string, distance: number): Promise<void> {
  const box = await page.locator(selector).boundingBox()
  if (!box) throw new Error('Missing swipe geometry')
  const viewport = page.viewportSize()!
  // Start in the middle, or at the far edge when a long swipe from the middle would leave the window, and keep the end
  // inside it: Firefox stops reporting the pointer at the window's edge and never delivers the release, so a swipe that
  // leaves the window falls short and never ends. A narrow (touch) window shortens it to the room there is.
  const middle = box.x + box.width / 2
  const x = middle + distance < 1 ? box.x + box.width - 8 : middle + distance > viewport.width - 1 ? box.x + 8 : middle
  distance = Math.max(1 - x, Math.min(viewport.width - 1 - x, distance))
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + distance / 3, y, { steps: 3 })
  await page.mouse.move(x + distance, y, { steps: 6 })
  await page.mouse.up()
}

async function recordSwipeActions(host: import('@playwright/test').Locator, cancel = false): Promise<void> {
  await host.evaluate((element, prevent) => {
    const log: string[] = []
    element.addEventListener('swipe-action', (event) => {
      const { action, item, trigger } = (event as CustomEvent).detail
      log.push(`${action.id}:${item.key}:${trigger}`)
      ;(element as HTMLElement).dataset.swipeLog = log.join(' ')
      if (prevent) event.preventDefault()
    })
  }, cancel)
}

const swipeActions = JSON.stringify([
  { id: 'archive', label: 'Archive', tone: 'warning', key: 'e' },
  { id: 'delete', label: 'Delete', tone: 'danger', key: 'Delete' },
  { id: 'done', label: 'Done', side: 'start', tone: 'success', icon: 'check' },
])

test('is not swipeable unless asked', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list aria-label="Tasks">${rows}</c2-reorder-list>`)
  await swipeItem(page, '#first', -160)
  await expect(page.locator('c2-reorder-list').locator('[part="swipe-actions"]')).toHaveCount(0)
})

test('swipes an item to reveal the default Delete, which removes it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list swipeable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await recordSwipeActions(host)

  await swipeItem(page, '#first', -110)
  const remove = host.getByRole('button', { name: 'Delete' })
  await expect(remove).toBeVisible()
  await expect(host.locator('[part="swipe-content"]').first()).toHaveAttribute('style', /translateX\(-76px\)/)
  await remove.click()

  await expect(page.locator('#first')).toHaveCount(0)
  await expect(host).toHaveAttribute('data-swipe-log', 'delete:first:button')
  expect(await visualIds(host)).toEqual(['second', 'third'])
})

test('a canceled swipe action leaves the item to the application', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list swipeable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await recordSwipeActions(host, true)

  await swipeItem(page, '#second', -110)
  await host.getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('#second')).toHaveCount(1)
  await expect(host).toHaveAttribute('data-swipe-log', 'delete:second:button')
  await expect(host.locator('[part="swipe-actions"]:not([hidden])')).toHaveCount(0)
})

test('custom actions reveal on both sides and a full swipe runs the outermost one', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list swipeable swipe-actions='${swipeActions}' aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await recordSwipeActions(host, true)

  await swipeItem(page, '#first', -170)
  await expect(host.getByRole('button', { name: 'Archive' })).toBeVisible()
  await expect(host.getByRole('button', { name: 'Delete' })).toBeVisible()
  const archiveBox = (await host.getByRole('button', { name: 'Archive' }).boundingBox())!
  const deleteBox = (await host.getByRole('button', { name: 'Delete' }).boundingBox())!
  expect(archiveBox.x).toBeGreaterThan(deleteBox.x)

  await page.mouse.click(10, 10)
  await swipeItem(page, '#second', 120)
  await expect(host.getByRole('button', { name: 'Done' })).toBeVisible()

  await swipeItem(page, '#third', -620)
  await expect(host).toHaveAttribute('data-swipe-log', 'archive:third:full-swipe')
})

test('closes an open item by tapping it, swiping back, tapping elsewhere or pressing Escape', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-reorder-list swipeable aria-label="Tasks">${rows.replace('>First<', '><button type="button" id="open-first">First</button><')}</c2-reorder-list>`,
  )
  const host = page.locator('c2-reorder-list')
  const visible = host.locator('[part="swipe-actions"]:not([hidden])')
  await host.evaluate((element) => {
    element.querySelector('#second')!.addEventListener('click', () => ((element as HTMLElement).dataset.clicked = 'second'))
  })

  await swipeItem(page, '#second', -110)
  await expect(visible).toHaveCount(1)
  await page.locator('#second').click({ position: { x: 200, y: 20 } })
  await expect(visible).toHaveCount(0)
  await expect(host).not.toHaveAttribute('data-clicked', 'second')

  await swipeItem(page, '#second', -110)
  await swipeItem(page, '#second', 110)
  await expect(visible).toHaveCount(0)

  await swipeItem(page, '#second', -110)
  await page.mouse.click(5, 5)
  await expect(visible).toHaveCount(0)

  await swipeItem(page, '#second', -110)
  await page.keyboard.press('Escape')
  await expect(visible).toHaveCount(0)
})

test('runs swipe actions from the keyboard on a focused item', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list swipeable swipe-actions='${swipeActions}' aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await recordSwipeActions(host)
  const wrappers = host.locator('[part="item"]')

  await wrappers.first().focus()
  await expect(wrappers.first()).toHaveAttribute('aria-describedby', /swipe-instructions/)
  await page.keyboard.press('e')
  await expect(host).toHaveAttribute('data-swipe-log', 'archive:first:key')
  await page.keyboard.press('Delete')
  await expect(page.locator('#first')).toHaveCount(0)
  await expect(wrappers.first()).toBeFocused()
  await expect(host).toHaveAttribute('data-swipe-log', 'archive:first:key delete:first:key')
})

test('reorders vertically and swipes horizontally in the same list', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable swipeable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')

  await drag(page, '#first', '#third')
  await expect.poll(() => visualIds(host)).toEqual(['second', 'third', 'first'])

  await swipeItem(page, '#second', -110)
  await expect(host.getByRole('button', { name: 'Delete' })).toBeVisible()
})

test('skips items marked data-swipe="false"', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list swipeable aria-label="Tasks">${rows.replace('id="first"', 'id="first" data-swipe="false"')}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await swipeItem(page, '#first', -110)
  await expect(host.locator('[part="swipe-actions"]')).toHaveCount(2)
  await expect(host.locator('[part="swipe-actions"]:not([hidden])')).toHaveCount(0)
})

test('has no detectable accessibility violations with swipe actions revealed', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list swipeable swipe-actions='${swipeActions}' aria-label="Tasks">${rows}</c2-reorder-list>`)
  await swipeItem(page, '#first', -170)
  await expect(page.locator('c2-reorder-list').getByRole('button', { name: 'Archive' })).toBeVisible()
  await accessible(page)
})

test('a child that moves into or out of the placeholder slot later stops or starts being an item', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  expect(await visualIds(host)).toEqual(['first', 'second', 'third'])
  await page.locator('#second').evaluate((item) => item.setAttribute('slot', 'placeholder'))
  await expect.poll(() => visualIds(host)).toEqual(['first', 'third'])
  await page.locator('#second').evaluate((item) => item.removeAttribute('slot'))
  await expect.poll(() => visualIds(host)).toEqual(['first', 'second', 'third'])
})

test('moving the focused item into a special slot moves focus to its neighbour', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  const focusedId = () =>
    host.evaluate((element) => (element.shadowRoot!.activeElement?.querySelector('slot') as HTMLSlotElement | null)?.assignedElements()[0]?.id ?? '')
  await host.locator('.list-item[data-assignment-id]').nth(1).focus()
  await page.locator('#second').evaluate((item) => item.setAttribute('slot', 'placeholder'))
  await expect.poll(() => visualIds(host)).toEqual(['first', 'third'])
  await expect.poll(focusedId).toBe('third')
  await page.locator('#third').evaluate((item) => item.setAttribute('slot', 'dragging-item'))
  await expect.poll(() => visualIds(host)).toEqual(['first'])
  await expect.poll(focusedId).toBe('first')
})

// ---- drops of rows from outside the list (another list, another window) ----

const TASK_TYPE = 'application/x-c2n-task+json'

/**
 * Synthesises a drag of an item payload onto `selector`, near its bottom edge: dragenter and dragover, then the drop
 * (or a dragleave when `drop` is false). Returns how the list was lit while the drag was over it.
 */
async function dropPayload(page: import('@playwright/test').Page, selector: string, type: string, payload: unknown, drop = true): Promise<string> {
  return page.evaluate(
    async ({ selector, type, payload, drop }) => {
      const target = document.querySelector<HTMLElement>(selector)!
      const box = target.getBoundingClientRect()
      const transfer = new DataTransfer()
      transfer.setData(type, JSON.stringify(payload))
      const init = { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.bottom - 4 }
      target.dispatchEvent(new DragEvent('dragenter', init))
      target.dispatchEvent(new DragEvent('dragover', init))
      const host = document.querySelector('c2-reorder-list') as HTMLElement & { updateComplete: Promise<unknown> }
      // A refusal shows once the event has passed every zone around this one.
      await new Promise((resolve) => setTimeout(resolve))
      await host.updateComplete
      const container = host.shadowRoot!.querySelector('.c2-reorder-list-container')!
      const lit = container.classList.contains('drop-refused') ? 'refused' : container.classList.contains('drop-target') ? 'target' : 'none'
      target.dispatchEvent(new DragEvent(drop ? 'drop' : 'dragleave', init))
      return lit
    },
    { selector, type, payload, drop },
  )
}

/** Has the page add a row for each dropped item where `item-drop` says, as an application does. */
async function addRowsOnDrop(host: import('@playwright/test').Locator): Promise<void> {
  await host.evaluate((element) => {
    const drops: unknown[] = []
    ;(window as Window & { drops?: unknown[] }).drops = drops
    element.addEventListener('item-drop', (event) => {
      const { kind, items, index, before } = (event as CustomEvent).detail
      drops.push({ kind, items, index, before: before?.id ?? null })
      for (const item of items as { id: string; label: string }[]) {
        const row = document.createElement('div')
        row.id = item.id
        row.dataset.reorderKey = item.id
        row.textContent = item.label
        row.style.height = '60px'
        element.insertBefore(row, before)
      }
    })
  })
}

test('takes rows dropped from outside under its drop-kind at the place under the pointer, and announces them', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  await addRowsOnDrop(host)
  // The displayed order differs from the light DOM: the drop still lands where the pointer was.
  await host.evaluate((element) => ((element as HTMLElement & { value: string[] }).value = ['third', 'first', 'second']))
  await expect.poll(() => visualIds(host)).toEqual(['third', 'first', 'second'])
  expect(await dropPayload(page, '#first', TASK_TYPE, [{ id: 'new', label: 'New task' }])).toBe('target')
  await expect.poll(() => visualIds(host)).toEqual(['third', 'first', 'new', 'second'])
  expect(await page.evaluate(() => (window as Window & { drops?: unknown[] }).drops)).toEqual([
    { kind: 'task', items: [{ id: 'new', label: 'New task' }], index: 2, before: 'third' },
  ])
  await expect(host.getByRole('status')).toHaveText('1 item added')
})

/** What an application does for a list with a `drop-kind`: read `detail.items` on `item-drop` to add them. Unread, the drop adds nothing. */
const listenForDrops = (page: Page) =>
  page
    .locator('c2-reorder-list[drop-kind]')
    .evaluateAll((lists) => lists.forEach((list) => list.addEventListener('item-drop', (event) => void (event as CustomEvent).detail.items)))

test('refuses another kind of payload and a canceled item-drop, and ignores drops without drop-kind', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>`)
  await listenForDrops(page)
  const host = page.locator('c2-reorder-list')
  expect(await dropPayload(page, '#first', 'application/x-c2n-kanban-card+json', [{ id: 'x' }])).toBe('refused')
  expect(await dropPayload(page, '#first', TASK_TYPE, [{ id: 'x' }], false)).toBe('target')
  await host.evaluate((element) => element.addEventListener('item-drop', (event) => event.preventDefault()))
  await dropPayload(page, '#first', TASK_TYPE, [{ id: 'x' }, { id: 'y' }])
  await expect(host.getByRole('status')).toHaveText('2 items not added')

  for (const attributes of ['editable', 'drop-kind="task"']) {
    await renderScenario(`<c2-reorder-list ${attributes} aria-label="Tasks">${rows}</c2-reorder-list>`)
    await addRowsOnDrop(page.locator('c2-reorder-list'))
    expect(await dropPayload(page, '#first', TASK_TYPE, [{ id: 'new', label: 'New task' }])).toBe('none')
    expect(await page.evaluate(() => (window as Window & { drops?: unknown[] }).drops)).toEqual([])
  }
})

test('a list nested in another drop zone takes its own kind, and the outer zone stays out of it', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list id="outer" editable drop-kind="kanban-card" aria-label="Lanes">
      <div data-reorder-key="lane" data-reorder-label="Lane" style="height:200px">
        <c2-reorder-list id="inner" editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>
      </div>
    </c2-reorder-list>
  `)
  const drops = await page.evaluate(async (type) => {
    const heard: string[] = []
    for (const id of ['outer', 'inner'])
      document.getElementById(id)!.addEventListener('item-drop', (event) => heard.push(`${id} heard ${(event.target as Element).id}`))
    const target = document.getElementById('second')!
    const box = target.getBoundingClientRect()
    const transfer = new DataTransfer()
    transfer.setData(type, JSON.stringify([{ id: 'new' }]))
    const init = { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.bottom - 4 }
    target.dispatchEvent(new DragEvent('dragenter', init))
    const over = new DragEvent('dragover', init)
    target.dispatchEvent(over)
    const accepted = over.defaultPrevented
    const outer = document.getElementById('outer') as HTMLElement & { updateComplete: Promise<unknown> }
    await outer.updateComplete
    const outerLit = outer.shadowRoot!.querySelector('.c2-reorder-list-container')!.className
    target.dispatchEvent(new DragEvent('drop', init))
    return { accepted, outerLit, heard }
  }, TASK_TYPE)
  // The inner list accepted the drag; the outer one neither refused it nor lit up.
  expect(drops.accepted).toBe(true)
  expect(drops.outerLit).not.toMatch(/drop-(target|refused)/)
  // The drop reached the inner list only: item-drop does not bubble to the outer list's listeners.
  expect(drops.heard).toEqual(['inner heard inner'])
})

test('a kind the nested list refuses still reaches the zone around it that takes it', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list id="outer" editable drop-kind="lane" aria-label="Lanes">
      <div data-reorder-key="lane" data-reorder-label="Lane" style="height:200px">
        <c2-reorder-list id="inner" editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>
      </div>
    </c2-reorder-list>
  `)
  const { heard, innerLit } = await page.evaluate(async () => {
    const heard: string[] = []
    document.getElementById('outer')!.addEventListener('item-drop', (event) => heard.push(`outer took ${(event as CustomEvent).detail.items.length}`))
    const target = document.getElementById('second')!
    const box = target.getBoundingClientRect()
    const transfer = new DataTransfer()
    transfer.setData('application/x-c2n-lane+json', JSON.stringify([{ id: 'lane-2' }]))
    const init = { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.bottom - 4 }
    for (const type of ['dragenter', 'dragover']) target.dispatchEvent(new DragEvent(type, init))
    const inner = document.getElementById('inner') as HTMLElement & { updateComplete: Promise<unknown> }
    await new Promise((resolve) => setTimeout(resolve))
    await inner.updateComplete
    const innerLit = inner.shadowRoot!.querySelector('.c2-reorder-list-container')!.className
    target.dispatchEvent(new DragEvent('drop', init))
    return { heard, innerLit }
  })
  expect(heard).toEqual(['outer took 1'])
  // The inner list does not show a refusal over a drop the list around it takes.
  expect(innerLit).not.toMatch(/drop-refused/)
})

test('a drop the list takes nothing from reports no move, so the source keeps its items', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>`)
  await page.locator('c2-reorder-list').evaluate((element) => element.addEventListener('item-drop', (event) => event.preventDefault()))
  const effects = await page.evaluate(async (type) => {
    const target = document.getElementById('first')!
    const box = target.getBoundingClientRect()
    const transfer = new DataTransfer()
    transfer.setData(type, JSON.stringify([{ id: 'x' }]))
    // A synthetic DataTransfer keeps no dropEffect: record what the zone writes instead.
    const effects: string[] = []
    Object.defineProperty(transfer, 'dropEffect', { configurable: true, get: () => effects.at(-1) ?? 'none', set: (value: string) => effects.push(value) })
    Object.defineProperty(transfer, 'effectAllowed', { configurable: true, get: () => 'move' })
    const init = { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.bottom - 4 }
    for (const type of ['dragenter', 'dragover', 'drop']) target.dispatchEvent(new DragEvent(type, init))
    return effects
  }, TASK_TYPE)
  expect(effects).toEqual(['move', 'none'])
})

test('a nested list that let a drag of another kind pass to the zone around it is unlit after a later drag leaves', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list id="outer" editable drop-kind="lane" aria-label="Lanes">
      <div data-reorder-key="lane" data-reorder-label="Lane" style="height:200px">
        <c2-reorder-list id="inner" editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>
      </div>
    </c2-reorder-list>
  `)
  const lit = await page.evaluate(async () => {
    const drag = (type: string, kind: string, target: Element) => {
      const transfer = new DataTransfer()
      transfer.setData(`application/x-c2n-${kind}+json`, '[]')
      target.dispatchEvent(new DragEvent(type, { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true }))
    }
    const first = document.getElementById('first')!
    const second = document.getElementById('second')!
    // A lane crosses the inner list's rows on its way to the outer list, then leaves them.
    for (const row of [first, second]) drag('dragenter', 'lane', row)
    for (const row of [first, second]) drag('dragleave', 'lane', row)
    // Each drag event is its own task in a browser: the refusal check queued for the lane runs before the task's drag.
    await new Promise((resolve) => setTimeout(resolve))
    // A task enters the inner list and leaves it again.
    drag('dragenter', 'task', first)
    drag('dragleave', 'task', first)
    await new Promise((resolve) => setTimeout(resolve))
    const inner = document.getElementById('inner') as HTMLElement & { updateComplete: Promise<unknown> }
    await inner.updateComplete
    return inner.shadowRoot!.querySelector('.c2-reorder-list-container')!.className
  })
  expect(lit).not.toMatch(/drop-(target|refused)/)
})

test('a read-only nested list keeps a drop of its own kind from the zone around it', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list id="outer" editable drop-kind="task" aria-label="Board">
      <div data-reorder-key="lane" data-reorder-label="Lane" style="height:200px">
        <c2-reorder-list id="inner" drop-kind="task" aria-label="Archived tasks">${rows}</c2-reorder-list>
      </div>
    </c2-reorder-list>
  `)
  const { heard, accepted } = await page.evaluate(async (type) => {
    const heard: string[] = []
    for (const id of ['outer', 'inner']) document.getElementById(id)!.addEventListener('item-drop', () => heard.push(id))
    const target = document.getElementById('second')!
    const box = target.getBoundingClientRect()
    const transfer = new DataTransfer()
    transfer.setData(type, JSON.stringify([{ id: 'new' }]))
    const init = { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.bottom - 4 }
    target.dispatchEvent(new DragEvent('dragenter', init))
    const over = new DragEvent('dragover', init)
    target.dispatchEvent(over)
    target.dispatchEvent(new DragEvent('drop', init))
    await new Promise((resolve) => setTimeout(resolve))
    return { heard, accepted: over.defaultPrevented }
  }, TASK_TYPE)
  // Cancelled to refuse it (dropEffect none), and taken by nobody.
  expect(accepted).toBe(true)
  expect(heard).toEqual([])
})

test('a drop of its kind whose payload cannot be read reports no move', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>`)
  await listenForDrops(page)
  const effects = await page.evaluate(async (type) => {
    const target = document.getElementById('first')!
    const box = target.getBoundingClientRect()
    const transfer = new DataTransfer()
    transfer.setData(type, 'not json')
    const effects: string[] = []
    Object.defineProperty(transfer, 'dropEffect', { configurable: true, get: () => effects.at(-1) ?? 'none', set: (value: string) => effects.push(value) })
    Object.defineProperty(transfer, 'effectAllowed', { configurable: true, get: () => 'move' })
    const init = { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: box.left + box.width / 2, clientY: box.bottom - 4 }
    for (const type of ['dragenter', 'dragover', 'drop']) target.dispatchEvent(new DragEvent(type, init))
    return effects
  }, TASK_TYPE)
  expect(effects).toEqual(['move', 'none'])
})

test('in a real drag, a nested list shows no refusal over a kind the zone around it takes', async ({ page, renderScenario }) => {
  await renderScenario(`
    <div id="source" draggable="true" style="height:40px">Lane source</div>
    <c2-reorder-list id="outer" editable drop-kind="lane" aria-label="Lanes">
      <div data-reorder-key="lane" data-reorder-label="Lane" style="height:200px">
        <c2-reorder-list id="inner" editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>
      </div>
    </c2-reorder-list>
  `)
  await listenForDrops(page)
  await page.evaluate(() =>
    document
      .getElementById('source')!
      .addEventListener('dragstart', (event) => event.dataTransfer!.setData('application/x-c2n-lane+json', '[{"id":"lane-2"}]')),
  )
  const source = await page.locator('#source').boundingBox()
  const target = await page.locator('#second').boundingBox()
  await page.mouse.move(source!.x + 10, source!.y + 10)
  await page.mouse.down()
  await page.mouse.move(target!.x + 20, target!.y + 10, { steps: 5 })
  await page.mouse.move(target!.x + 30, target!.y + 15, { steps: 5 })
  await page.waitForTimeout(100)
  const innerClass = await page.locator('#inner').evaluate((element) => element.shadowRoot!.querySelector('.c2-reorder-list-container')!.className)
  const outerClass = await page.locator('#outer').evaluate((element) => element.shadowRoot!.querySelector('.c2-reorder-list-container')!.className)
  await page.mouse.up()
  expect(innerClass).not.toMatch(/drop-refused/)
  expect(outerClass).toMatch(/drop-target/)
})

test('the zone around a nested list stays lit when the pointer comes back onto it', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list id="outer" editable drop-kind="task" aria-label="Board">
      <div id="lane" data-reorder-key="lane" data-reorder-label="Lane" style="height:260px">
        <c2-reorder-list id="inner" editable drop-kind="task" aria-label="Tasks">${rows}</c2-reorder-list>
      </div>
    </c2-reorder-list>
  `)
  await listenForDrops(page)
  const outerClass = await page.evaluate(async (type) => {
    const transfer = new DataTransfer()
    transfer.setData(type, '[]')
    const fire = (kind: string, target: Element, relatedTarget: Element | null) =>
      target.dispatchEvent(new DragEvent(kind, { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, relatedTarget }))
    const row = document.getElementById('first')!
    const lane = document.getElementById('lane')!
    fire('dragenter', row, null)
    await new Promise((resolve) => setTimeout(resolve))
    // Back onto the outer list: its dragenter comes first, then the row's dragleave bubbles up to it.
    fire('dragenter', lane, row)
    fire('dragleave', row, lane)
    await new Promise((resolve) => setTimeout(resolve))
    const outer = document.getElementById('outer') as HTMLElement & { updateComplete: Promise<unknown> }
    await outer.updateComplete
    return outer.shadowRoot!.querySelector('.c2-reorder-list-container')!.className
  }, TASK_TYPE)
  expect(outerClass).toMatch(/drop-target/)
})

// ---- rows leaving the list (drag-kind) ----

const twoLists = (sourceAttributes = 'editable drag-kind="task"') => `
  <c2-reorder-list id="today" ${sourceAttributes} aria-label="Today">${rows}</c2-reorder-list>
  <div style="height:40px"></div>
  <c2-reorder-list id="later" editable drop-kind="task" aria-label="Later">
    <div data-reorder-key="later-1" data-reorder-label="Later task" style="height:60px">Later task</div>
  </c2-reorder-list>
`

/** Wires both lists as an application would: the target adds rows, the source removes the ones that left. */
async function wireTransfer(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: unknown[] = []
    ;(window as Window & { transfers?: unknown[] }).transfers = log
    document.getElementById('later')!.addEventListener('item-drop', (event) => {
      const { items, before } = (event as CustomEvent).detail
      for (const item of items as { id: string; label: string }[]) {
        const row = document.createElement('div')
        row.dataset.reorderKey = item.id
        row.dataset.reorderLabel = item.label
        row.textContent = item.label
        row.style.height = '60px'
        document.getElementById('later')!.insertBefore(row, before)
      }
    })
    document.getElementById('today')!.addEventListener('item-move-out', (event) => {
      const { items, rows, target } = (event as CustomEvent).detail
      log.push({ items, target: (target as Element | null)?.id ?? null })
      for (const row of rows as HTMLElement[]) row.remove()
    })
  })
}
const keysOf = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((element) => [...element.children].map((row) => (row as HTMLElement).dataset.reorderKey))
const transfers = (page: Page) => page.evaluate(() => (window as Window & { transfers?: unknown[] }).transfers)

test('a pointer drag carried off the list drops the row on the list under the pointer, and the app moves it', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  await wireTransfer(page)
  const source = (await page.locator('#second').boundingBox())!
  const target = (await page.locator('#later').boundingBox())!
  await page.mouse.move(source.x + 20, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(source.x + 30, source.y + source.height / 2 + 15, { steps: 3 })
  await page.mouse.move(target.x + 30, target.y + target.height - 5, { steps: 10 })
  await expect(page.locator('#later').locator('.drop-target')).toHaveCount(1)
  await page.mouse.up()
  await expect.poll(() => keysOf(page, 'later')).toEqual(['later-1', 'second'])
  expect(await keysOf(page, 'today')).toEqual(['first', 'third'])
  expect(await transfers(page)).toEqual([{ items: [{ id: 'second', label: 'Second task' }], target: 'later' }])
  await expect(page.locator('#today').getByRole('status')).toHaveText('Second task moved out of the list.')
})

test('moveItemTo moves a row to the end of another list, and dragData shapes what it carries', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  await wireTransfer(page)
  const moved = await page.locator('#today').evaluate((element) => {
    const list = element as HTMLElement & { moveItemTo(target: Element, key: string): boolean; dragData?: (row: { key?: string }) => unknown }
    list.dragData = ({ key }) => ({ id: key, label: `Task ${key}` })
    return [
      list.moveItemTo(document.getElementById('later')!, 'first'),
      list.moveItemTo(document.body, 'third'),
      list.moveItemTo(document.getElementById('later')!, 'nope'),
    ]
  })
  expect(moved).toEqual([true, false, false])
  expect(await keysOf(page, 'later')).toEqual(['later-1', 'first'])
  expect(await keysOf(page, 'today')).toEqual(['second', 'third'])
  expect(await transfers(page)).toEqual([{ items: [{ id: 'first', label: 'Task first' }], target: 'later' }])
})

test("a row's drag handle carries it to another list as a browser drag", async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  await wireTransfer(page)
  const handle = page.locator('#today [part="drag-handle"]').first()
  await expect(page.locator('#today [part="drag-handle"]')).toHaveCount(3)
  await handle.dragTo(page.locator('#later'), { targetPosition: { x: 20, y: 55 } })
  await expect.poll(() => keysOf(page, 'later')).toEqual(['later-1', 'first'])
  expect(await keysOf(page, 'today')).toEqual(['second', 'third'])
})

test('without drag-kind a row carried off the list returns, and shows no handle', async ({ page, renderScenario }) => {
  await renderScenario(twoLists('editable'))
  await wireTransfer(page)
  await expect(page.locator('#today [part="drag-handle"]')).toHaveCount(0)
  const source = (await page.locator('#second').boundingBox())!
  const target = (await page.locator('#later').boundingBox())!
  await page.mouse.move(source.x + 20, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(target.x + 30, target.y + target.height - 5, { steps: 10 })
  await page.mouse.up()
  expect(await keysOf(page, 'today')).toEqual(['first', 'second', 'third'])
  expect(await keysOf(page, 'later')).toEqual(['later-1'])
})

test('a row carried out of a list that scrolls in a panel reaches a list drawn over its hidden rows', async ({ page, renderScenario }) => {
  await renderScenario(
    twoLists()
      .replace('<c2-reorder-list id="today"', '<div id="panel" style="height:70px;overflow:auto"><c2-reorder-list id="today"')
      .replace('</c2-reorder-list>\n  <div style="height:40px"></div>', '</c2-reorder-list></div>'),
  )
  await wireTransfer(page)
  const source = (await page.locator('#first').boundingBox())!
  const target = (await page.locator('#later').boundingBox())!
  await page.mouse.move(source.x + 20, source.y + 20)
  await page.mouse.down()
  await page.mouse.move(source.x + 30, source.y + 35, { steps: 3 })
  await page.mouse.move(target.x + 30, target.y + target.height - 5, { steps: 10 })
  await page.mouse.up()
  await expect.poll(() => keysOf(page, 'later')).toEqual(['later-1', 'first'])
  expect(await keysOf(page, 'today')).toEqual(['second', 'third'])
})

test('a drag handle dropped on a drop area outside c2n leaves the row in the list', async ({ page, renderScenario }) => {
  await renderScenario(`${twoLists()}<div id="foreign" style="height:120px">Drop here</div>`)
  await wireTransfer(page)
  await page.locator('#foreign').evaluate((element) => {
    element.addEventListener('dragover', (event) => event.preventDefault())
    element.addEventListener('drop', (event) => event.preventDefault())
  })
  await page.locator('#today [part="drag-handle"]').first().dragTo(page.locator('#foreign'))
  await page.waitForTimeout(100)
  expect(await keysOf(page, 'today')).toEqual(['first', 'second', 'third'])
  expect(await transfers(page)).toEqual([])
})

test('a list inside a zone of its own kind still reorders by pointer', async ({ page, renderScenario }) => {
  await renderScenario(`<div id="outer"><c2-reorder-list id="today" editable drag-kind="task" aria-label="Today">${rows}</c2-reorder-list></div>`)
  // A zone around the list that takes its kind, as a board or a list holding it would register.
  await page.evaluate(() => {
    const registry = (globalThis as unknown as Record<symbol, { targets: Set<unknown> }>)[Symbol.for('c2n.item-drag')]
    ;(window as Window & { taken?: number }).taken = 0
    registry.targets.add({
      host: document.getElementById('outer'),
      accepts: (drag: { kind: string }) => drag.kind === 'task',
      hover: () => {},
      take: () => ++(window as Window & { taken?: number }).taken!,
    })
  })
  const source = (await page.locator('#first').boundingBox())!
  const third = (await page.locator('#third').boundingBox())!
  await page.mouse.move(source.x + 20, source.y + 20)
  await page.mouse.down()
  await page.mouse.move(source.x + 30, source.y + 35, { steps: 3 })
  await page.mouse.move(third.x + 30, third.y + third.height - 5, { steps: 10 })
  await page.mouse.up()
  await expect.poll(() => visualIds(page.locator('#today'))).toEqual(['second', 'third', 'first'])
  expect(await page.evaluate(() => (window as Window & { taken?: number }).taken)).toBe(0)
})

test('a row carried out of a scrolling panel stops scrolling it', async ({ page, renderScenario }) => {
  await renderScenario(
    twoLists()
      .replace('<c2-reorder-list id="today"', '<div id="panel" style="height:70px;overflow:auto"><c2-reorder-list id="today"')
      .replace('</c2-reorder-list>\n  <div style="height:40px"></div>', '</c2-reorder-list></div>'),
  )
  await wireTransfer(page)
  const source = (await page.locator('#first').boundingBox())!
  const target = (await page.locator('#later').boundingBox())!
  await page.mouse.move(source.x + 20, source.y + 20)
  await page.mouse.down()
  await page.mouse.move(source.x + 30, source.y + 60, { steps: 4 })
  await page.mouse.move(target.x + 30, target.y + target.height - 5, { steps: 4 })
  const scrollTop = () => page.locator('#panel').evaluate((element) => element.scrollTop)
  const before = await scrollTop()
  await page.waitForTimeout(300)
  expect(await scrollTop()).toBe(before)
  await page.mouse.up()
})

test("an app's own drag handle in a row keeps its drag, and a list nested in a row of the source does not take it", async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-reorder-list id="plain" editable drop-kind="task" aria-label="Plain">
      <div data-reorder-key="mine" data-reorder-label="Mine">Mine <span class="drag-handle" draggable="true">⠿</span></div>
    </c2-reorder-list>
    <c2-reorder-list id="today" editable drag-kind="task" aria-label="Today">
      <div data-reorder-key="holder" data-reorder-label="Holder">
        <c2-reorder-list id="inner" editable drop-kind="task" aria-label="Inner"></c2-reorder-list>
      </div>
      <div data-reorder-key="first" data-reorder-label="First">First</div>
    </c2-reorder-list>
  `)
  const cancelled = await page.locator('#plain .drag-handle').evaluate((element) => {
    const event = new DragEvent('dragstart', { bubbles: true, composed: true, cancelable: true, dataTransfer: new DataTransfer() })
    element.dispatchEvent(event)
    return event.defaultPrevented
  })
  expect(cancelled).toBe(false)
  const moved = await page
    .locator('#today')
    .evaluate((element) =>
      (element as HTMLElement & { moveItemTo(target: Element, key: string): boolean }).moveItemTo(document.getElementById('inner')!, 'first'),
    )
  expect(moved).toBe(false)
})

test('cancelling item-move-out keeps the row, and moveItemTo says it did not move', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  const moved = await page.locator('#today').evaluate((element) => {
    element.addEventListener('item-move-out', (event) => event.preventDefault())
    return (element as HTMLElement & { moveItemTo(target: Element, key: string): boolean }).moveItemTo(document.getElementById('later')!, 'first')
  })
  expect(moved).toBe(false)
  expect(await keysOf(page, 'today')).toEqual(['first', 'second', 'third'])
  await expect(page.locator('#today').getByRole('status')).not.toHaveText(/moved out/)
})

test("a row's drag handle dropped back on its own list reorders the row", async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  await wireTransfer(page)
  const third = (await page.locator('#third').boundingBox())!
  await page
    .locator('#today [part="drag-handle"]')
    .first()
    .dragTo(page.locator('#today'), {
      targetPosition: { x: 20, y: third.y - (await page.locator('#today').boundingBox())!.y + third.height - 5 },
    })
  await expect.poll(() => visualIds(page.locator('#today'))).toEqual(['second', 'third', 'first'])
  expect(await transfers(page)).toEqual([])
})

test('a row the app removes on its next render is announced, and focus in it goes to the next row', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  // A framework removes the row when it renders the new state: a frame later, not inside the event.
  await page.evaluate(() => {
    // The target's page adds the row (here, nowhere visible): a list that nobody handles item-drop on refuses drops.
    document.getElementById('later')!.addEventListener('item-drop', (event) => void (event as CustomEvent).detail.items)
    document.getElementById('today')!.addEventListener('item-move-out', (event) => {
      const rows = (event as CustomEvent).detail.rows as HTMLElement[]
      requestAnimationFrame(() => rows.forEach((row) => row.remove()))
    })
  })
  await page.locator('#first').evaluate((row) => {
    const button = document.createElement('button')
    button.textContent = 'Move'
    button.addEventListener('click', () =>
      (row.parentElement as HTMLElement & { moveItemTo(target: Element, key: string): boolean }).moveItemTo(document.getElementById('later')!, 'first'),
    )
    row.append(button)
  })
  await page.locator('#first button').focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => keysOf(page, 'today')).toEqual(['second', 'third'])
  await expect(page.locator('#today').getByRole('status')).toHaveText('First task moved out of the list.')
  await expect.poll(() => page.locator('#today').evaluate((element) => element.matches(':focus-within'))).toBe(true)
})

test('rows sharing a key do not leave: which one would is not knowable', async ({ page, renderScenario }) => {
  await renderScenario(twoLists().replace('data-reorder-key="third"', 'data-reorder-key="first"'))
  await wireTransfer(page)
  const moved = await page
    .locator('#today')
    .evaluate((element) =>
      (element as HTMLElement & { moveItemTo(target: Element, key: string): boolean }).moveItemTo(document.getElementById('later')!, 'first'),
    )
  expect(moved).toBe(false)
  expect(await keysOf(page, 'later')).toEqual(['later-1'])
})

test('with a drag-kind, a release just past the list cancels as it does without, and a throwing dragData keeps the row', async ({ page, renderScenario }) => {
  await renderScenario(twoLists().replace('<div style="height:40px"></div>', '<div style="height:200px"></div>'))
  const source = (await page.locator('#first').boundingBox())!
  const list = (await page.locator('#today').boundingBox())!
  await page.mouse.move(source.x + 20, source.y + 20)
  await page.mouse.down()
  await page.mouse.move(source.x + 30, source.y + 35, { steps: 3 })
  await page.mouse.move(source.x + 30, list.y + list.height + 20, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(100)
  expect(await visualIds(page.locator('#today'))).toEqual(['first', 'second', 'third'])
  const cancelled = await page.locator('#today').evaluate((element) => {
    ;(element as HTMLElement & { dragData: () => unknown }).dragData = () => {
      throw new Error('no data')
    }
    const handle = element.shadowRoot!.querySelector('[part="drag-handle"]')!
    const event = new DragEvent('dragstart', { bubbles: true, composed: true, cancelable: true, dataTransfer: new DataTransfer() })
    handle.dispatchEvent(event)
    return event.defaultPrevented
  })
  expect(cancelled).toBe(true)
})

test('a row whose dragData throws still reorders within its list, and is not asked again on each move', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  await page.locator('#today').evaluate((element) => {
    const counted = window as Window & { calls?: number }
    counted.calls = 0
    ;(element as HTMLElement & { dragData: () => unknown }).dragData = () => {
      counted.calls!++
      throw new Error('no data')
    }
  })
  const source = (await page.locator('#first').boundingBox())!
  const third = (await page.locator('#third').boundingBox())!
  await page.mouse.move(source.x + 20, source.y + 20)
  await page.mouse.down()
  await page.mouse.move(source.x + 30, source.y + 35, { steps: 3 })
  await page.mouse.move(third.x + 30, third.y + third.height - 5, { steps: 10 })
  await page.mouse.up()
  await expect.poll(() => visualIds(page.locator('#today'))).toEqual(['second', 'third', 'first'])
  expect(await page.evaluate(() => (window as Window & { calls?: number }).calls)).toBe(1)
})

test('a row the app itself moves into the target list stays there: the source does not take it back out', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  const result = await page.evaluate(() => {
    const today = document.getElementById('today') as HTMLElement & { moveItemTo(target: Element, key: string): boolean }
    const later = document.getElementById('later')!
    let movedOut = 0
    // The application moves the element itself rather than building a copy.
    later.addEventListener('item-drop', (event) => {
      for (const item of (event as CustomEvent).detail.items as { id: string }[]) later.append(document.getElementById(item.id)!)
    })
    today.addEventListener('item-move-out', () => movedOut++)
    return { moved: today.moveItemTo(later, 'first'), movedOut }
  })
  expect(result).toEqual({ moved: true, movedOut: 0 })
  expect(await keysOf(page, 'later')).toEqual(['later-1', 'first'])
  expect(await keysOf(page, 'today')).toEqual(['second', 'third'])
})

test('a handle drag whose dragend never comes still leaves the source once the target took it', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  await wireTransfer(page)
  await page.evaluate(async () => {
    const transfer = new DataTransfer()
    const handle = document.getElementById('today')!.shadowRoot!.querySelector('[part="drag-handle"]')!
    const fire = (kind: string, target: Element, x = 0, y = 0) =>
      target.dispatchEvent(new DragEvent(kind, { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y }))
    fire('dragstart', handle)
    const box = document.getElementById('later')!.getBoundingClientRect()
    const [x, y] = [box.x + 20, box.y + box.height - 5]
    const over = document.elementFromPoint(x, y)!
    fire('dragenter', over, x, y)
    fire('dragover', over, x, y)
    fire('drop', over, x, y)
    // No dragend: the row's handle was redrawn away mid-drag.
  })
  await expect.poll(() => keysOf(page, 'later')).toEqual(['later-1', 'first'])
  await expect.poll(() => keysOf(page, 'today')).toEqual(['second', 'third'])
})

test('a handle drag dropped back on its own list is finished even when its dragend never comes', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  await wireTransfer(page)
  const carried = await page.evaluate(async () => {
    const transfer = new DataTransfer()
    const list = document.getElementById('today')!
    const handle = list.shadowRoot!.querySelector('[part="drag-handle"]')!
    const fire = (kind: string, target: Element, x = 0, y = 0) =>
      target.dispatchEvent(new DragEvent(kind, { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y }))
    fire('dragstart', handle)
    const box = document.getElementById('third')!.getBoundingClientRect()
    const [x, y] = [box.x + 20, box.y + box.height - 5]
    const over = document.elementFromPoint(x, y)!
    fire('dragenter', over, x, y)
    fire('dragover', over, x, y)
    fire('drop', over, x, y)
    // No dragend: the move redrew the row's handle away.
    await new Promise((resolve) => setTimeout(resolve, 50))
    return (list as unknown as { nativeDrag: unknown }).nativeDrag
  })
  expect(carried).toBeNull()
  await expect.poll(() => visualIds(page.locator('#today'))).toEqual(['second', 'third', 'first'])
  expect(await transfers(page)).toEqual([])
})

test('a row dropped by its handle over a list nested in another of its own rows reorders it in its own list', async ({ page, renderScenario, browserName }) => {
  await renderScenario(`
    <c2-reorder-list id="today" editable drag-kind="task" aria-label="Today">
      <div id="first" data-reorder-key="first" data-reorder-label="First" style="height:60px">First</div>
      <div id="second" data-reorder-key="second" data-reorder-label="Second" style="height:60px">Second</div>
      <div id="holder" data-reorder-key="holder" data-reorder-label="Holder" style="height:120px">
        <c2-reorder-list id="inner" editable drop-kind="task" aria-label="Inner">
          <div data-reorder-key="sub" data-reorder-label="Sub" style="height:60px">Sub</div>
        </c2-reorder-list>
      </div>
    </c2-reorder-list>
  `)
  await page.locator('#inner').evaluate((element) => element.addEventListener('item-drop', () => {}))
  const effect = await page.evaluate(() => {
    const transfer = new DataTransfer()
    const fire = (kind: string, target: Element, x = 0, y = 0) => {
      const event = new DragEvent(kind, { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y })
      target.dispatchEvent(event)
      return event.defaultPrevented
    }
    fire('dragstart', document.getElementById('today')!.shadowRoot!.querySelector('[part="drag-handle"]')!)
    const box = document.getElementById('inner')!.getBoundingClientRect()
    const [x, y] = [box.x + 40, box.y + box.height / 2]
    // The deepest element under the point, through shadow roots, as the browser targets a drag.
    let over = document.elementFromPoint(x, y)!
    while (over.shadowRoot) {
      const inner = over.shadowRoot.elementFromPoint(x, y)
      if (!inner || inner === over) break
      over = inner
    }
    fire('dragenter', over, x, y)
    fire('dragover', over, x, y)
    // What the browser shows and whether it drops at all: refused (`none`) would make no drop.
    const shown = transfer.dropEffect
    fire('drop', over, x, y)
    return shown
  })
  // Chromium and WebKit leave a synthetic transfer's dropEffect at `none` whatever a listener sets; Firefox reports it.
  if (browserName === 'firefox') expect(effect).toBe('move')
  // Over the upper half of the holder row: before it.
  await expect.poll(() => visualIds(page.locator('#today'))).toEqual(['second', 'first', 'holder'])
})

test('a list nobody handles item-drop on refuses a drop, so the row stays in its source', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  const moved = await page
    .locator('#today')
    .evaluate((element) =>
      (element as HTMLElement & { moveItemTo(target: Element, key: string): boolean }).moveItemTo(document.getElementById('later')!, 'first'),
    )
  expect(moved).toBe(false)
  expect(await keysOf(page, 'today')).toEqual(['first', 'second', 'third'])
  expect(await keysOf(page, 'later')).toEqual(['later-1'])
})

test('a pointer drag dropped on a list whose item-drop nobody acts on adds nothing, and the row returns', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  const source = (await page.locator('#second').boundingBox())!
  const target = (await page.locator('#later').boundingBox())!
  await page.mouse.move(source.x + 20, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(source.x + 30, source.y + source.height / 2 + 15, { steps: 3 })
  await page.mouse.move(target.x + 30, target.y + target.height - 5, { steps: 10 })
  await page.mouse.up()
  expect(await keysOf(page, 'today')).toEqual(['first', 'second', 'third'])
  expect(await keysOf(page, 'later')).toEqual(['later-1'])
})

test('a listener added before the list was defined counts once it reads the items', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  const result = await page.evaluate(async () => {
    // A list from a template's content is not upgraded until it joins the page: the application's listener is on it
    // before the element's constructor runs, as with a module that loads after the page renders.
    const template = document.createElement('template')
    template.innerHTML = '<c2-reorder-list id="pending" editable drop-kind="task" aria-label="Pending"></c2-reorder-list>'
    const pending = template.content.firstElementChild as HTMLElement
    const added: unknown[] = []
    pending.addEventListener('item-drop', (event) => added.push(...((event as CustomEvent).detail.items as unknown[])))
    const upgradedEarly = pending instanceof customElements.get('c2-reorder-list')!
    document.body.append(pending)
    await customElements.whenDefined('c2-reorder-list')
    const today = document.createElement('c2-reorder-list') as HTMLElement & {
      moveItemTo(target: Element, key: string): boolean
      updateComplete: Promise<unknown>
    }
    today.setAttribute('editable', '')
    today.setAttribute('drag-kind', 'task')
    today.innerHTML = '<div data-reorder-key="x" data-reorder-label="X">X</div>'
    today.addEventListener('item-move-out', (event) => ((event as CustomEvent).detail.rows as Element[]).forEach((row) => row.remove()))
    document.body.append(today)
    await today.updateComplete
    return { upgradedEarly, moved: today.moveItemTo(pending, 'x'), added: added.length, left: today.children.length }
  })
  expect(result).toEqual({ upgradedEarly: false, moved: true, added: 1, left: 0 })
})

test('rows nobody removes on item-move-out stay, and moveItemTo says they did not move', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  const moved = await page.evaluate(() => {
    const later = document.getElementById('later')!
    later.addEventListener('item-drop', (event) => void (event as CustomEvent).detail.items)
    return (document.getElementById('today') as HTMLElement & { moveItemTo(target: Element, key: string): boolean }).moveItemTo(later, 'first')
  })
  expect(moved).toBe(false)
  expect(await keysOf(page, 'today')).toEqual(['first', 'second', 'third'])
  await expect(page.locator('#today').getByRole('status')).not.toHaveText(/moved out/)
})

test("a finger on a row's grip starts the list's own drag, as a mouse on the row does", async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  const armed = await page.locator('#today').evaluate((list) => {
    const handle = list.shadowRoot!.querySelector('[part="drag-handle"]')!
    const box = handle.getBoundingClientRect()
    const init = { bubbles: true, composed: true, cancelable: true, isPrimary: true, pointerId: 7, button: 0, clientX: box.x + 4, clientY: box.y + 4 }
    const state = list as unknown as { session?: { phase: string } | null }
    handle.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerType: 'mouse' }))
    const byMouse = state.session?.phase ?? null
    handle.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerType: 'touch' }))
    return [byMouse, state.session?.phase ?? null]
  })
  expect(armed).toEqual([null, 'armed-pointer'])
})

test('an item-move-out listener that removes rows by the items they carry counts as removing them', async ({ page, renderScenario }) => {
  await renderScenario(twoLists())
  const moved = await page.evaluate(() => {
    const later = document.getElementById('later')!
    const today = document.getElementById('today') as HTMLElement & { moveItemTo(target: Element, key: string): boolean }
    later.addEventListener('item-drop', (event) => void (event as CustomEvent).detail.items)
    // The application keeps its own records and removes by id, never touching `detail.rows`.
    today.addEventListener('item-move-out', (event) => {
      for (const item of (event as CustomEvent).detail.items as { id: string }[]) today.querySelector(`[data-reorder-key="${item.id}"]`)?.remove()
    })
    return today.moveItemTo(later, 'first')
  })
  expect(moved).toBe(true)
  expect(await keysOf(page, 'today')).toEqual(['second', 'third'])
})

test('the row in the hand is the row itself, on a surface of its own', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable ranked aria-label="Tasks">${rows}</c2-reorder-list>`)
  const preview = page.locator('c2-reorder-list [part="dragging-item"]')
  await startPointerDrag(page)
  await expect.poll(() => surface(preview.locator('.dragging-item__fallback'))).toEqual([255, 255, 255])
  await expect(preview).toHaveCSS('opacity', '1')
  await expect(preview.locator('[part~="rank"]')).toBeVisible()
  const box = (await preview.boundingBox())!
  await expect.poll(async () => Math.abs((await page.locator('#first').boundingBox())!.y - box.y)).toBeLessThan(2)
  await page.mouse.up()
  await expect(preview).toBeHidden()
  await expect(page.locator('#first')).toBeVisible()
  expect(await visualIds(page.locator('c2-reorder-list'))).toContain('first')
})

test('a form read when the order changes has the new order', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-reorder-list editable name="tasks" aria-label="Tasks">${rows}</c2-reorder-list></form>`)
  await page.locator('form').evaluate((form: HTMLFormElement) => {
    for (const name of ['reorder', 'input']) form.addEventListener(name, () => (form.dataset[name] = new FormData(form).getAll('tasks').join()))
  })
  await drag(page, '#first', '#third')
  await expect(page.locator('form')).toHaveAttribute('data-input', 'second,third,first')
  await expect(page.locator('form')).toHaveAttribute('data-reorder', 'second,third,first')
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true })
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test send a real touch')

  /** A finger on the page, as the browser sees one: it scrolls unless the page stops it. */
  async function finger(page: Page) {
    const client = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints })
    return {
      down: (x: number, y: number) => send('touchStart', [{ x, y }]),
      move: async (x: number, from: number, to: number) => {
        for (let step = 1; step <= 8; step++) await send('touchMove', [{ x, y: from + ((to - from) * step) / 8 }])
      },
      slant: async (x: number, y: number, dx: number, dy: number) => {
        for (let step = 1; step <= 6; step++) await send('touchMove', [{ x: x + (dx * step) / 6, y: y + (dy * step) / 6 }])
      },
      up: () => send('touchEnd', []),
    }
  }

  const list = `<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list><div style="height: 2000px"></div>`

  test('a swipe over the rows scrolls the page and moves no row', async ({ page, renderScenario }) => {
    await renderScenario(list)
    const touch = await finger(page)
    const { x, y } = (await page.locator('#third').boundingBox())!
    await touch.down(x + 60, y + 20)
    await touch.move(x + 60, y + 20, y - 80)
    await touch.up()
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(40)
    expect(await visualIds(page.locator('c2-reorder-list'))).toEqual(['first', 'second', 'third'])
    await expect(page.locator('c2-reorder-list [aria-live]')).toHaveText('')
  })

  test('a hold picks the row up, and the page stays where it is', async ({ page, renderScenario }) => {
    await renderScenario(list)
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 60, y + 20)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    await touch.move(x + 60, y + 20, y + 170)
    await touch.up()
    await expect.poll(() => visualIds(host)).toEqual(['second', 'third', 'first'])
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })
  test('a row held by its rank follows the finger too, and the page stays where it is', async ({ page, renderScenario }) => {
    await renderScenario(list.replace('editable', 'editable ranked'))
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await host.locator('[part~="rank"]').first().boundingBox())!
    await touch.down(x + 5, y + 5)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    await touch.move(x + 5, y + 5, y + 155)
    await touch.up()
    await expect.poll(() => visualIds(host)).toEqual(['second', 'third', 'first'])
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })

  /** What a browser does after a long press: it asks for a menu at the place of the finger. */
  const longPress = (page: Page, x: number, y: number) =>
    page.evaluate(
      ([x, y]) => {
        const deepest = (root: Document | ShadowRoot): Element => {
          const element = root.elementFromPoint(x, y)!
          return element.shadowRoot && element.shadowRoot.elementFromPoint(x, y) !== element ? deepest(element.shadowRoot) : element
        }
        return deepest(document).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y }))
      },
      [x, y],
    )

  test('a held row does not open the menu of the browser, and stays in the hand', async ({ page, renderScenario }) => {
    await renderScenario(list)
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 60, y + 20)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    expect(await longPress(page, x + 60, y + 20)).toBe(false)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    await touch.move(x + 60, y + 20, y + 170)
    await touch.up()
    await expect.poll(() => visualIds(host)).toEqual(['second', 'third', 'first'])
  })

  test('a held row with a menu of its own goes back to its place, and opens it', async ({ page, renderScenario }) => {
    await renderScenario(list)
    const host = page.locator('c2-reorder-list')
    await page.locator('#first').evaluate((row) =>
      row.addEventListener('contextmenu', (event) => {
        event.preventDefault()
        event.stopPropagation()
        row.setAttribute('data-menu', '')
      }),
    )
    // As a framework does, which listens for all rows at the root of the application.
    await page.evaluate(() =>
      document.body.addEventListener('contextmenu', (event) => {
        if (!(event.target as Element).closest('#third')) return
        event.preventDefault()
        document.body.setAttribute('data-around', '')
      }),
    )
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 60, y + 20)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    expect(await longPress(page, x + 60, y + 20)).toBe(false)
    await expect(page.locator('#first')).toHaveAttribute('data-menu', '')
    await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
    await touch.up()
    expect(await visualIds(host)).toEqual(['first', 'second', 'third'])
    const third = (await page.locator('#third').boundingBox())!
    await touch.down(third.x + 60, third.y + 20)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    expect(await longPress(page, third.x + 60, third.y + 20)).toBe(false)
    await expect(page.locator('body')).toHaveAttribute('data-around', '')
    await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
    await touch.up()
  })

  test('on a page that wants no menu anywhere, a held row stays in the hand', async ({ page, renderScenario }) => {
    await renderScenario(list)
    await page.evaluate(() => document.addEventListener('contextmenu', (event) => event.preventDefault()))
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 60, y + 20)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    expect(await longPress(page, x + 60, y + 20)).toBe(false)
    await touch.move(x + 60, y + 20, y + 170)
    await touch.up()
    await expect.poll(() => visualIds(host)).toEqual(['second', 'third', 'first'])
  })

  test('a finger on a grip in a row drags it at once', async ({ page, renderScenario }) => {
    await renderScenario(list)
    await page.locator('#first').evaluate((row) => row.insertAdjacentHTML('afterbegin', '<span class="grip" style="touch-action: none">Grip</span>'))
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first .grip').boundingBox())!
    await touch.down(x + 5, y + 5)
    await touch.move(x + 5, y + 5, y + 155)
    await touch.up()
    await expect.poll(() => visualIds(host)).toEqual(['second', 'third', 'first'])
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })
  test('a row held and put down where it was is not tapped', async ({ page, renderScenario }) => {
    await renderScenario(list)
    const host = page.locator('c2-reorder-list')
    await page.locator('#first').evaluate((row) => row.addEventListener('click', () => row.setAttribute('data-clicked', '')))
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 60, y + 20)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    await touch.up()
    await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
    await page.locator('#second').tap()
    await expect(page.locator('#first')).not.toHaveAttribute('data-clicked')
    // A tap is still a tap.
    await page.locator('#first').tap()
    await expect(page.locator('#first')).toHaveAttribute('data-clicked', '')
  })

  test('a menu around the list takes the row back only when it opens', async ({ page, renderScenario }) => {
    await renderScenario(list)
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 60, y + 20)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    // What a `c2-context-menu` does after a long press: it asks what is there, and opens if it has something to show.
    const ask = (opens: boolean) =>
      page.locator('#first').evaluate(async (row, opens) => {
        row.dispatchEvent(new CustomEvent('c2-context-menu-request', { bubbles: true, composed: true, detail: { data: undefined, source: null } }))
        if (opens) document.querySelector('main, body')!.dispatchEvent(new CustomEvent('context-menu-open', { cancelable: true }))
        await new Promise(requestAnimationFrame)
      }, opens)
    await ask(false)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    await ask(true)
    await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
    await touch.up()
    expect(await visualIds(host)).toEqual(['first', 'second', 'third'])
  })

  test('a scroll that begins slanted says nothing about reordering', async ({ page, renderScenario }) => {
    await renderScenario(list.replace('editable', 'editable swipeable swipe-actions=\'[{"id":"archive","label":"Archive"}]\''))
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 160, y + 10)
    await touch.slant(x + 160, y + 10, -12, 7)
    // The browser scrolls after all: nothing was picked up, so nothing is said.
    await host.evaluate(async (element) => {
      const container = element.shadowRoot!.querySelector('.c2-reorder-list-container')!
      const id = (element as unknown as { session: { pointerId: number } | null }).session?.pointerId ?? 0
      container.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: id, pointerType: 'touch' }))
      await (element as unknown as { updateComplete: Promise<boolean> }).updateComplete
    })
    await expect(host.locator('[aria-live]')).toHaveText('')
    await touch.up()
  })

  test('a swipe reveals the actions of a row, and stays with the finger to its end', async ({ page, renderScenario }) => {
    await renderScenario(`<c2-reorder-list swipeable aria-label="Tasks">${rows}</c2-reorder-list>`)
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 200, y + 20)
    await touch.slant(x + 200, y + 20, -60, 0)
    await expect(host.locator('[part="swipe-content"]').first()).toHaveAttribute('style', /translateX\(-60px\)/)
    await touch.up()
    await expect(host.locator('[part="swipe-content"]').first()).toHaveAttribute('style', /translateX\(-76px\)/)
    await expect(host.getByRole('button', { name: 'Delete' })).toBeVisible()
  })

  test('a slow press on a row whose actions are open closes them', async ({ page, renderScenario }) => {
    await renderScenario(`<c2-reorder-list editable swipeable aria-label="Tasks">${rows}</c2-reorder-list>`)
    const host = page.locator('c2-reorder-list')
    const actions = host.locator('[part="swipe-actions"]:not([hidden])')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 200, y + 20)
    await touch.slant(x + 200, y + 20, -90, 0)
    await touch.up()
    await expect(actions).toHaveCount(1)
    await touch.down(x + 30, y + 20)
    await expect(host.locator('[part="placeholder"]')).toBeVisible()
    await touch.up()
    await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
    await expect(actions).toHaveCount(0)
  })

  test('a slanted swipe never picks the row up', async ({ page, renderScenario }) => {
    await renderScenario(list.replace('editable', 'editable swipeable swipe-actions=\'[{"id":"archive","label":"Archive"}]\''))
    const host = page.locator('c2-reorder-list')
    const touch = await finger(page)
    const { x, y } = (await page.locator('#first').boundingBox())!
    await touch.down(x + 160, y + 10)
    await touch.slant(x + 160, y + 10, -30, 18)
    // Longer than the hold: the row must not come into the hand.
    await page.waitForTimeout(450)
    await expect(host.locator('[part="placeholder"]')).toHaveCount(0)
    await touch.up()
    expect(await visualIds(host)).toEqual(['first', 'second', 'third'])
  })
})

test('a pen drags a row at once, and the browser does not scroll with it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const host = page.locator('c2-reorder-list')
  // No pen is there to be captured.
  await host.locator('[part="container"]').evaluate((container: HTMLElement) => (container.setPointerCapture = () => undefined))
  const { x, y, height } = (await page.locator('#first').boundingBox())!
  const pen = (type: string, dy: number) =>
    page
      .locator('#first')
      .evaluate(
        (row, init) =>
          row.dispatchEvent(
            new PointerEvent(init.type, { ...init, bubbles: true, composed: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: 'pen' }),
          ),
        { type, clientX: x + 40, clientY: y + 10 + dy },
      )
  await pen('pointerover', 0)
  await expect(host.locator('[part~="item"]').first()).toHaveCSS('touch-action', 'none')
  await pen('pointerdown', 0)
  await pen('pointermove', height)
  await expect(host.locator('[part="placeholder"]')).toBeVisible()
  await pen('pointercancel', height)
  await pen('pointerout', height)
  await expect(host.locator('[part~="item"]').first()).toHaveCSS('touch-action', 'pan-y')
})

test('a pen that does not hover drags a row too: it does not scroll the page', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  const scrolls = (pointerType: string) =>
    page.locator('#first').evaluate((row, pointerType) => {
      const pointer = { bubbles: true, composed: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType }
      row.dispatchEvent(new PointerEvent('pointerdown', pointer))
      const scrolls = row.dispatchEvent(new Event('touchmove', { bubbles: true, composed: true, cancelable: true }))
      row.dispatchEvent(new PointerEvent('pointercancel', pointer))
      return scrolls
    }, pointerType)
  expect(await scrolls('touch')).toBe(true)
  expect(await scrolls('pen')).toBe(false)
})

/** The colour an element is painted with, whatever way it is written. */
const surface = (element: Locator) =>
  element.evaluate((element) => {
    const context = document.createElement('canvas').getContext('2d')!
    context.fillStyle = getComputedStyle(element).backgroundColor
    context.fillRect(0, 0, 1, 1)
    return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
  })

test('on a dark page without a theme, the row in the hand stands on the colour of the page', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="background: #111111; color: #eeeeee"><c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list></div>`)
  await startPointerDrag(page)
  const row = page.locator('c2-reorder-list .dragging-item__fallback')
  // Lighter than the page, as a shadow cannot be seen on it.
  await expect.poll(async () => (await surface(row))[0]).toBeGreaterThan(30)
  await expect.poll(async () => (await surface(row))[0]).toBeLessThan(60)
  await page.mouse.up()
  // In a component that draws the surface itself, around its slot.
  await page.evaluate(() => {
    const card = document.createElement('div')
    card.attachShadow({ mode: 'open' }).innerHTML = '<div style="background: #fff8e1"><slot></slot></div>'
    const list = document.querySelector('c2-reorder-list')!
    list.before(card)
    card.append(list)
  })
  await startPointerDrag(page)
  await expect.poll(() => surface(row)).toEqual([255, 248, 225])
  await page.mouse.up()
  await page.locator('c2-reorder-list').evaluate((list: HTMLElement) => list.style.setProperty('--c2-reorder-list__dragging-row--background-color', '#222222'))
  await startPointerDrag(page)
  await expect(row).toHaveCSS('background-color', 'rgb(34, 34, 34)')
  await page.mouse.up()
})

test('without a surface anywhere, the row in the hand stands on the canvas of the browser', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list>`)
  await page.addStyleTag({ content: ':root { color-scheme: dark } *, html, body { background: none !important }' })
  await startPointerDrag(page)
  const row = page.locator('c2-reorder-list .dragging-item__fallback')
  await expect(row).not.toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.mouse.up()
})

test('a picture in a row does not take the drag away from the row', async ({ page, renderScenario }) => {
  const picture =
    "<img alt='' width='80' height='40' src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2280%22 height=%2240%22><rect width=%2280%22 height=%2240%22/></svg>'>"
  await renderScenario(`<c2-reorder-list editable aria-label="Photos"><div id="first">${picture}</div><div id="second">${picture}</div></c2-reorder-list>`)
  const image = (await page.locator('#first img').boundingBox())!
  await page.mouse.move(image.x + 20, image.y + 20)
  await page.mouse.down()
  await page.mouse.move(image.x + 24, image.y + 70, { steps: 10 })
  await page.mouse.up()
  await expect.poll(() => visualIds(page.locator('c2-reorder-list'))).toEqual(['second', 'first'])
})

for (const [name, background] of [
  ['a gradient', 'linear-gradient(#1e293b, #0f172a)'],
  ['a colour that is not opaque', 'rgba(15, 23, 42, 0.9)'],
])
  test(`on ${name}, the row in the hand has a surface its text is read on`, async ({ page, renderScenario }) => {
    const list = (color: string, background: string) =>
      `<div style="background: ${background}; color: ${color}"><c2-reorder-list editable aria-label="Tasks">${rows}</c2-reorder-list></div>`
    const row = page.locator('c2-reorder-list .dragging-item__fallback')
    const lightness = () => row.evaluate((element) => Number(getComputedStyle(element).backgroundColor.match(/^oklch\(([\d.]+)/)?.[1]))
    await renderScenario(list('#ffffff', background))
    await startPointerDrag(page)
    await expect.poll(lightness).toBeCloseTo(0.25)
    await page.mouse.up()
    await page.locator('c2-reorder-list').evaluate((element) => (element.parentElement!.style.color = '#111111'))
    await startPointerDrag(page)
    await expect.poll(lightness).toBe(1)
    await page.mouse.up()
  })

test('the row in the hand of a list that can be swiped keeps the background of its layer', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-reorder-list editable swipeable style="color: #ffffff; --c2-reorder-list__swipe-content--background-color: #1b4965" aria-label="Tasks">${rows}</c2-reorder-list>`,
  )
  await startPointerDrag(page)
  const row = page.locator('c2-reorder-list .dragging-item__fallback')
  // #1b4965, a little lighter as it is dark.
  await expect.poll(async () => (await surface(row))[2] - (await surface(row))[0]).toBeGreaterThan(50)
  expect((await surface(row))[2]).toBeGreaterThan(0x65)
  await page.mouse.up()
})
