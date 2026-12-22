import { expect, type Locator } from '@playwright/test'

interface SelectionControl extends HTMLElement {
  value: string[]
  isSelected(value: string): boolean
  selectAll(): void
  clearSelection(): void
  updateComplete: Promise<boolean>
}

export async function checkSelectionControls(host: Locator) {
  const result = await host.evaluate(async (node) => {
    const control = node as SelectionControl
    const changes: string[][] = []
    const events: string[] = []
    for (const name of ['selection-change', 'input', 'change']) {
      control.addEventListener(name, (event) => {
        events.push(name)
        if (name === 'selection-change') changes.push([...(event as CustomEvent<{ value: string[] }>).detail.value])
      })
    }
    control.selectAll()
    await control.updateComplete
    control.selectAll()
    const selected = [control.isSelected('a'), control.isSelected('b'), control.isSelected('c')]
    control.clearSelection()
    await control.updateComplete
    control.clearSelection()
    const cleared = control.isSelected('a')
    control.value = ['c']
    await control.updateComplete
    return { selected, cleared, restored: control.isSelected('c'), changes, events, form: ['c2-select', 'c2-tree-select'].includes(control.localName) }
  })
  expect(result.selected).toEqual([true, false, true])
  expect(result.cleared).toBe(false)
  expect(result.restored).toBe(true)
  expect(result.changes).toEqual([['a', 'c'], []])
  const sequence = result.form ? ['selection-change', 'input', 'change'] : ['selection-change']
  expect(result.events).toEqual([...sequence, ...sequence])
}
