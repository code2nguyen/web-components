/** Pies and donuts, with labels inside the slices or beside them on leader lines. */
import { linePath, sectorPath, type Datum, type Mark } from './scene.js'
import { amount, at, circleOf, labelStyle, markStyle, middle, num, radians, type Box, type Options, type SeriesModule } from './stage.js'
import { layoutText, textMark, truncate, type TextStyle } from './text.js'

interface Slice {
  datum: Datum
  value: number
  color: string
  style: Options
  start: number
  end: number
}

/** The leader line: out from the slice, then sideways to the label. */
const LEADER = { out: 15, across: 30, gap: 5 }
/** How much further out than the middle of its slice a label inside is, where the slice is wider. */
const LABEL_OUT = 3
/** How much a slice grows when it is pointed at. */
const GROWS = 5

export const pie: SeriesModule = (series, stage) => {
  const { option } = series
  const { x, y, inner, outer } = circleOf(option, stage, [0, '50%'])
  const rows = series.data.map((item, dataIndex) => {
    const row = item as Options
    const name = String(row.name ?? '')
    const own = { ...at(option, 'itemStyle'), ...at(row, 'itemStyle') }
    const color = (own.color as string | undefined) ?? stage.palette[dataIndex % Math.max(1, stage.palette.length)]
    return {
      datum: { seriesIndex: series.index, dataIndex, name, component: 'series' },
      value: Math.max(0, amount(row.value)),
      color,
      style: own,
      start: 0,
      end: 0,
    }
  })
  const slices: Slice[] = rows.filter((row) => Number.isFinite(row.value) && !stage.hiddenNames.has(row.datum.name))
  if (option.sort === 'ascending') slices.sort((a, b) => a.value - b.value)
  if (option.sort === 'descending') slices.sort((a, b) => b.value - a.value)
  const sum = slices.reduce((total, slice) => total + slice.value, 0)
  let angle = -radians(num(option.startAngle, 90))
  for (const slice of slices) {
    slice.start = angle
    // Nothing but zeros is drawn as equal shares: an empty circle would say there are no rows.
    angle += Math.PI * 2 * (sum > 0 ? slice.value / sum : 1 / slices.length)
    slice.end = angle
    const style = markStyle({ ...slice.style, color: slice.color })
    const shape = { x, y, inner, outer, start: slice.start, end: slice.end }
    stage.push({ path: sectorPath(shape), hoverPath: sectorPath({ ...shape, outer: outer + GROWS }), style, datum: slice.datum, z: 2 })
  }

  const label = at(option, 'label')
  if (label.show === false) return
  const write = (slice: Slice) => {
    const share = sum > 0 ? Number(((slice.value / sum) * 100).toFixed(2)) : 0
    const format = label.formatter
    if (typeof format === 'function') return String(format({ name: slice.datum.name, value: slice.value, percent: share, dataIndex: slice.datum.dataIndex }))
    return String(format ?? '{b}').replace(/\{([bcd])\}/g, (_, key: string) =>
      key === 'b' ? (slice.datum.name ?? '') : String(key === 'c' ? slice.value : share),
    )
  }
  const base = labelStyle(label)
  if (label.position === 'inside') {
    for (const slice of slices) {
      if (slice.end - slice.start <= 0) continue
      const [mid, radius] = [middle(slice), slices.length === 1 && inner === 0 ? 0 : (inner + outer) / 2 + LABEL_OUT]
      const place = { x: x + Math.cos(mid) * radius, y: y + Math.sin(mid) * radius, align: 'center', verticalAlign: 'middle' } as const
      stage.push(
        textMark({ ...base, ...place, text: write(slice), opacity: slice.style.opacity as number }, stage.text, {
          z: 2,
          z2: 10,
          silent: true,
          datum: slice.datum,
        }),
      )
    }
    return
  }

  // Outside: each side is a column of labels, kept off one another and inside the plot.
  for (const side of [1, -1]) {
    const column = slices
      .map((slice) => ({ slice, mid: middle(slice) }))
      .filter(({ mid, slice }) => (Math.cos(mid) >= 0 ? 1 : -1) === side && slice.end > slice.start)
      .map(({ slice, mid }) => {
        const elbow = [x + Math.cos(mid) * (outer + LEADER.out), y + Math.sin(mid) * (outer + LEADER.out)]
        const end = elbow[0] + side * LEADER.across
        const style: TextStyle = {
          ...base,
          text: write(slice),
          x: end + side * LEADER.gap,
          y: elbow[1],
          align: side > 0 ? 'left' : 'right',
          verticalAlign: 'middle',
        }
        const laid = layoutText(style, stage.text)
        if (laid) {
          const room = (side > 0 ? stage.width - (style.x ?? 0) : (style.x ?? 0)) - 2
          style.text = truncate(style.text ?? '', Math.max(0, room), laid.runs[0].font)
        }
        return { slice, mid, elbow, end, style, height: laid?.box.height ?? 0 }
      })
      .filter((item) => item.style.text)
      .sort((a, b) => a.elbow[1] - b.elbow[1])
    // More labels than the plot is high: the smallest slices go without.
    let tall = column.reduce((sum, item) => sum + item.height + 2, 0)
    while (tall > stage.height && column.length > 0) {
      const smallest = column.reduce((least, item) => (item.slice.end - item.slice.start < least.slice.end - least.slice.start ? item : least))
      tall -= smallest.height + 2
      column.splice(column.indexOf(smallest), 1)
    }
    spread(
      column.map((item) => ({ item: item.style, height: item.height + 2 })),
      stage.height,
    )
    const taken: Box[] = []
    for (const { slice, mid, elbow, end, style } of column) {
      const box = layoutText(style, stage.text)?.box
      // Still on top of its neighbour: there is no room for it.
      if (!box || taken.some((other) => other.y + other.height > box.y + 1 && box.y + box.height > other.y + 1)) continue
      taken.push(box)
      const shared: Pick<Mark, 'datum' | 'silent' | 'z'> = { datum: slice.datum, silent: true, z: 2 }
      const opacity = slice.style.opacity as number | undefined
      if (at(option, 'labelLine').show !== false)
        stage.push({
          ...shared,
          path: linePath([
            [x + Math.cos(mid) * outer, y + Math.sin(mid) * outer],
            [elbow[0], style.y ?? 0],
            [end, style.y ?? 0],
          ]),
          style: { stroke: slice.color, lineWidth: 1, opacity },
          z2: 5,
        })
      stage.push(textMark({ ...style, opacity }, stage.text, { ...shared, z2: 10 }))
    }
  }
}

/** Moves a sorted column of labels apart, down first, then back up from the bottom edge. */
function spread(column: { item: TextStyle; height: number }[], bottom: number): void {
  let floor = 0
  for (const { item, height } of column) {
    item.y = Math.max(item.y ?? 0, floor + height / 2)
    floor = item.y + height / 2
  }
  let ceiling = bottom
  for (const { item, height } of [...column].reverse()) {
    item.y = Math.min(item.y ?? 0, ceiling - height / 2)
    ceiling = item.y - height / 2
  }
}
