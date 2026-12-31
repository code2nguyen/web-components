import type { MasonryPackingItem, MasonryPlacement } from './masonry-model'

export interface MasonryPackingResult {
  placements: MasonryPlacement[]
  usedRows: number
}

/** The cells taken so far, and the first place where a tile fits. */
class MasonryCells {
  private readonly occupied = new Set<string>()

  constructor(private readonly columns: number) {}

  /** The first free rectangle for the tile, scanning rows then columns. */
  find(item: MasonryPackingItem): MasonryPlacement {
    const columnSpan = Number.isInteger(item.columnSpan) && item.columnSpan > 0 ? Math.min(item.columnSpan, this.columns) : 1
    const rowSpan = Number.isInteger(item.rowSpan) && item.rowSpan > 0 ? item.rowSpan : 1
    for (let rowStart = 0; ; rowStart++)
      for (let columnStart = 0; columnStart <= this.columns - columnSpan; columnStart++) {
        const placement = { id: item.id, columnStart, rowStart, columnSpan, rowSpan }
        if (this.isFree(placement)) return placement
      }
  }

  take({ columnStart, rowStart, columnSpan, rowSpan }: MasonryPlacement): void {
    for (let row = rowStart; row < rowStart + rowSpan; row++)
      for (let column = columnStart; column < columnStart + columnSpan; column++) this.occupied.add(`${column}:${row}`)
  }

  private isFree({ columnStart, rowStart, columnSpan, rowSpan }: MasonryPlacement): boolean {
    for (let row = rowStart; row < rowStart + rowSpan; row++)
      for (let column = columnStart; column < columnStart + columnSpan; column++) if (this.occupied.has(`${column}:${row}`)) return false
    return true
  }
}

const columnsOf = (columnCount: number) => (Number.isInteger(columnCount) && columnCount > 0 ? columnCount : 1)

/** Place each tile in the first free rectangle, scanning rows then columns. */
export function packMasonry(items: readonly MasonryPackingItem[], columnCount: number): MasonryPackingResult {
  const cells = new MasonryCells(columnsOf(columnCount))
  let usedRows = 0
  const placements = items.map((item) => {
    const placement = cells.find(item)
    cells.take(placement)
    usedRows = Math.max(usedRows, placement.rowStart + placement.rowSpan)
    return placement
  })
  return { placements, usedRows }
}

/**
 * Where `moving` lands at each place it can take among `others`, from the first to the last. A tile's place depends only
 * on those before it, so one pass over the others finds them all.
 */
export function packLandings(others: readonly MasonryPackingItem[], moving: MasonryPackingItem, columnCount: number): MasonryPlacement[] {
  const cells = new MasonryCells(columnsOf(columnCount))
  const landings = [cells.find(moving)]
  for (const item of others) {
    cells.take(cells.find(item))
    landings.push(cells.find(moving))
  }
  return landings
}
