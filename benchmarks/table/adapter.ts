import type { Column, Row, Scenario } from './scenarios.ts'

export interface GridStats {
  logicalRows: number
  rowElements: number
  cells: number
  elements: number
  visibleRowHeight: number
  minRowHeight: number
  maxRowHeight: number
}

export interface GridAdapter {
  mount(rows: Row[], columns: Column[], scenario: Scenario): void | Promise<void>
  settle(): Promise<void>
  scrollToRow(index: number): void
  scrollToColumn(field: string): void
  scrollElement(axis: 'vertical' | 'horizontal'): HTMLElement
  mutationRoot(): Element | ShadowRoot
  hasVisibleCell(): boolean
  centerRow(): number | undefined
  centerColumn(): string | undefined
  header(field: string): HTMLElement | null
  cellText(index: number, field: string): string | undefined
  sort(): void
  filter(minimum: number): void
  clearFilter(): void
  setColumnVisible(field: string, visible: boolean): void
  setColumns(columns: Column[], scenario: Scenario): void
  resizeColumn(field: string, width: number): void
  update(rows: Row[]): void
  count(): number
  renderedRow(index: number): Row | undefined
  hasColumn(field: string): boolean
  rowHeights(): Pick<GridStats, 'visibleRowHeight' | 'minRowHeight' | 'maxRowHeight'>
  stats(): GridStats
  destroy(): void
}

export function rowHeightStats(rows: Element[]): Pick<GridStats, 'visibleRowHeight' | 'minRowHeight' | 'maxRowHeight'> {
  const heights = rows.map((row) => row.getBoundingClientRect().height)
  return {
    visibleRowHeight: heights[0] ?? 0,
    minRowHeight: heights.length ? Math.min(...heights) : 0,
    maxRowHeight: heights.length ? Math.max(...heights) : 0,
  }
}

/** Count the grid's DOM elements, including nested open shadow roots. */
export function elementCount(root: Element | ShadowRoot): number {
  const descendants = [...root.querySelectorAll('*')]
  return descendants.length + descendants.reduce((count, element) => count + (element.shadowRoot ? elementCount(element.shadowRoot) : 0), 0)
}
