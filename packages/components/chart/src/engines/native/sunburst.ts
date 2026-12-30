/** A tree as rings: the children of a segment sit outside it, across the same angle. */
import { datumKey, sectorPath, type Datum } from './scene.js'
import { amount, at, circleOf, labelStyle, list, markStyle, middle, num, radians, type Options, type SeriesModule } from './stage.js'
import { textMark } from './text.js'

interface Segment {
  node: Options
  datum: Datum
  parent: Segment | null
}

const height = (nodes: readonly Options[]): number => (nodes.length === 0 ? 0 : 1 + Math.max(...nodes.map((node) => height(list(node.children)))))

export const sunburst: SeriesModule = (series, stage) => {
  const { option } = series
  const { x, y, inner, outer } = circleOf(option, stage, [0, '75%'])
  const roots = series.data as Options[]
  const values = (nodes: readonly Options[]) => nodes.map((node) => Math.max(0, amount(node.value) || 0))
  const total = values(roots).reduce((sum, value) => sum + value, 0)
  if (total <= 0) return
  const ring = (outer - inner) / Math.max(1, height(roots))
  const unit = (Math.PI * 2) / total
  const [item, label] = [at(option, 'itemStyle'), at(option, 'label')]
  const [fadedItem, fadedLabel] = [at(option, 'blur', 'itemStyle'), at(option, 'blur', 'label')]
  const segments = new Map<string, Segment>()
  let counter = 0

  const lay = (nodes: readonly Options[], start: number, depth: number, parent: Segment | null) => {
    let angle = start
    const sizes = values(nodes)
    nodes.forEach((node, index) => {
      const datum: Datum = { seriesIndex: series.index, dataIndex: (counter += 1), name: String(node.name ?? ''), component: 'series' }
      const segment = { node, datum, parent }
      segments.set(datumKey(datum), segment)
      const sector = { x, y, inner: inner + ring * depth, outer: inner + ring * depth + ring, start: angle, end: angle + sizes[index] * unit }
      const own = { ...item, ...at(node, 'itemStyle') }
      if (sizes[index] > 0) {
        stage.push({
          path: sectorPath({ ...sector, corner: num(own.borderRadius, 0) }),
          style: markStyle(own),
          dim: { opacity: num(own.opacity, 1) * num(fadedItem.opacity, 1) },
          datum,
        })
        const words = { ...label, ...at(node, 'label') }
        if (words.show !== false) {
          const mid = middle(sector)
          const whole = sector.end - sector.start >= Math.PI * 2 - 1e-6 && sector.inner === 0
          const radius = whole ? 0 : (sector.inner + sector.outer) / 2
          const [px, py] = [x + Math.cos(mid) * radius, y + Math.sin(mid) * radius]
          const tilt = turnOf(words.rotate, mid)
          const text =
            typeof words.formatter === 'function' ? String(words.formatter({ name: datum.name, dataIndex: datum.dataIndex }) ?? '') : (datum.name ?? '')
          stage.push(
            textMark({ ...labelStyle(words), text, x: px, y: py, align: 'center', verticalAlign: 'middle' }, stage.text, {
              turn: tilt ? { angle: tilt, x: px, y: py } : undefined,
              datum,
              silent: true,
              z2: 10,
              dim: { opacity: num(fadedLabel.opacity, 1) },
            }),
          )
        }
      }
      lay(list(node.children), angle, depth + 1, segment)
      angle += sizes[index] * unit
    })
  }
  lay(roots, -radians(num(option.startAngle, 90)), 0, null)

  return {
    related(datum) {
      if (at(option, 'emphasis').focus !== 'ancestor') return null
      const kept: string[] = []
      for (let segment = segments.get(datumKey(datum)) ?? null; segment; segment = segment.parent) kept.push(datumKey(segment.datum))
      return kept
    },
  }
}

/** The turn of a label along its radius or its arc, flipped where it would read upside down. */
function turnOf(rotate: unknown, angle: number): number {
  if (typeof rotate === 'number') return -radians(rotate)
  const turn = rotate === 'tangential' ? angle + Math.PI / 2 : rotate === 'radial' ? angle : 0
  const wrapped = ((((turn + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
  return wrapped > Math.PI / 2 + 1e-6 ? wrapped - Math.PI : wrapped < -Math.PI / 2 - 1e-6 ? wrapped + Math.PI : wrapped
}
