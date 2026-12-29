/** Nested tiles, sized by value and kept as square as they can be. */
import { rectPath, type Datum } from './scene.js'
import { amount, at, labelStyle, list, num, type Box, type Options, type SeriesModule } from './stage.js'
import { textMark } from './text.js'

/** The proportion a tile is held to: the golden ratio reads better than a square. */
const RATIO = 0.5 * (1 + Math.sqrt(5))
const PADDING = 5

interface Tile {
  node: Options
  index: number
  depth: number
  box: Box
}

interface Item {
  node: Options
  area: number
}

/** How far the worst tile of a row is from the wanted proportion. */
function worst(areas: readonly number[], sum: number, side: number): number {
  const square = sum * sum
  const factor = side * side * RATIO
  return square ? Math.max((factor * Math.max(...areas)) / square, square / (factor * Math.min(...areas))) : Infinity
}

/** Fills `space` with tiles, row by row along its shorter side, `gap` pixels apart. */
function squarify(items: readonly Item[], space: Box, gap: number): Box[] {
  const boxes: Box[] = []
  const rest = { ...space }
  let row: number[] = []
  let sum = 0
  let best = Infinity
  const place = (last: boolean) => {
    const wide = rest.width <= rest.height
    const [side, other] = wide ? [rest.width, rest.height] : [rest.height, rest.width]
    const depth = last ? other : Math.min(other, side > 0 ? sum / side : 0)
    let used = 0
    row.forEach((area, index) => {
      const step = index === row.length - 1 ? side - used : Math.min(side - used, depth > 0 ? area / depth : 0)
      const [across, down] = [Math.max(0, step - gap), Math.max(0, depth - gap)]
      boxes.push(
        wide
          ? { x: rest.x + used + gap / 2, y: rest.y + gap / 2, width: across, height: down }
          : { x: rest.x + gap / 2, y: rest.y + used + gap / 2, width: down, height: across },
      )
      used += step
    })
    if (wide) [rest.y, rest.height] = [rest.y + depth, rest.height - depth]
    else [rest.x, rest.width] = [rest.x + depth, rest.width - depth]
    row = []
    sum = 0
    best = Infinity
  }
  for (let index = 0; index < items.length;) {
    const { area } = items[index]
    const score = worst([...row, area], sum + area, Math.min(rest.width, rest.height))
    if (score <= best || row.length === 0) {
      row.push(area)
      sum += area
      best = score
      index += 1
    } else place(false)
  }
  if (row.length > 0) place(true)
  return boxes
}

export const treemap: SeriesModule = (series, stage) => {
  const { option } = series
  const levels = list(option.levels)
  const item = at(option, 'itemStyle')
  const radius = num(item.borderRadius, 0)
  const upper = at(option, 'upperLabel')
  const label = at(option, 'label')
  const tiles: Tile[] = []
  const boxes = new Map<number, Box>()
  let counter = 0

  const lay = (nodes: readonly Options[], space: Box, depth: number, header: number) => {
    const gap = num(at(levels[depth], 'itemStyle').gapWidth, num(item.gapWidth, 0))
    const values = nodes.map((node) => Math.max(0, amount(node.value) || 0))
    const total = values.reduce((sum, value) => sum + value, 0)
    // Half a gap further out on every side, so the outer tiles end flush with the space.
    const room = { x: space.x - gap / 2, y: space.y + header - gap / 2, width: space.width + gap, height: Math.max(0, space.height - header + gap) }
    const area = room.width * room.height
    const seen: Item[] = nodes.map((node, index) => ({ node, area: total > 0 ? (values[index] / total) * area : 0 }))
    const drawn = squarify(
      seen.filter((one) => one.area > 0),
      room,
      gap,
    )
    let at_ = 0
    for (const { node, area: size } of seen) {
      const index = (counter += 1)
      const box = size > 0 ? drawn[at_++] : undefined
      const children = list(node.children)
      if (box && box.width > 0 && box.height > 0) {
        boxes.set(index, box)
        tiles.push({ node, index, depth: depth + 1, box })
      }
      if (children.length > 0) lay(children, box ?? { x: 0, y: 0, width: 0, height: 0 }, depth + 1, upper.show === true ? num(upper.height, 20) : 0)
    }
  }
  lay(series.data as Options[], { x: 0, y: 0, width: stage.width, height: stage.height }, 0, 0)

  return {
    box: (dataIndex) => boxes.get(dataIndex) ?? null,
    // The labels ask for the size of their tile, so they wait until every tile has one.
    finish() {
      for (const { node, index, depth, box } of tiles) {
        const own = at(node, 'itemStyle')
        const group = list(node.children).length > 0
        const name = String(node.name ?? '')
        const datum: Datum = { seriesIndex: series.index, dataIndex: index, name, component: 'series' }
        const opacity = num(own.opacity, num(item.opacity, 1))
        const fill = (group ? own.borderColor : own.color) as string | undefined
        const shared = { datum, z2: depth * 2, hover: null }
        stage.push({ ...shared, path: rectPath(box.x, box.y, box.width, box.height, radius), style: { fill: fill ?? 'rgba(0, 0, 0, 0)', opacity } })
        const style = group ? { ...upper, ...at(node, 'upperLabel') } : { ...label, ...at(node, 'label') }
        if (style.show === false) continue
        const text = typeof style.formatter === 'function' ? String(style.formatter({ dataIndex: index, name, value: node.value }) ?? '') : name
        const header = num(upper.height, 20)
        const place = group
          ? { x: box.x, y: box.y + header / 2, verticalAlign: 'middle' as const, height: header }
          : { x: box.x + PADDING, y: box.y + PADDING, verticalAlign: 'top' as const, height: box.height - PADDING * 2, lineOverflow: 'truncate' as const }
        if (group && box.height < header) continue
        stage.push(
          textMark({ opacity, ...labelStyle(style), ...place, text, width: Math.max(0, box.width - PADDING * 2), align: 'left' }, stage.text, {
            ...shared,
            z2: depth * 2 + 1,
            silent: true,
          }),
        )
      }
    },
  }
}
