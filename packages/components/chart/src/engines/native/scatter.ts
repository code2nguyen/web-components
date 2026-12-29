/** Points and bubbles, on axes or on a map. */
import { linePath, rectPath, type Datum, type Mark, type MarkStyle } from './scene.js'
import { amount, at, labelStyle, list, markStyle, num, type Options, type SeriesModule } from './stage.js'
import { gridOf } from './grid.js'
import { textMark } from './text.js'

/** The outline of a symbol `width` by `height` pixels around a point. */
function symbol(kind: string, x: number, y: number, width: number, height: number): Pick<Mark, 'path' | 'circle' | 'rect'> {
  const [left, top, right, bottom] = [x - width / 2, y - height / 2, x + width / 2, y + height / 2]
  switch (kind) {
    case 'rect':
      return { rect: [left, top, width, height] }
    case 'roundRect':
      return { path: rectPath(left, top, width, height, Math.min(width, height) / 4) }
    case 'triangle':
      return {
        path: linePath(
          [
            [x, top],
            [right, bottom],
            [left, bottom],
          ],
          true,
        ),
      }
    case 'diamond':
      return {
        path: linePath(
          [
            [x, top],
            [right, y],
            [x, bottom],
            [left, y],
          ],
          true,
        ),
      }
    case 'arrow':
      return {
        path: linePath(
          [
            [x, top],
            [right - width / 6, bottom],
            [x, bottom - height / 4],
            [left + width / 6, bottom],
          ],
          true,
        ),
      }
    case 'pin': {
      // A drop standing on the point.
      const radius = width * 0.36
      const head = y - height / 2 + radius * 0.4
      return {
        path: `M${x} ${y}C${x - radius * 0.6} ${y - radius * 0.9} ${x - radius} ${head + radius * 0.8} ${x - radius} ${head}A${radius} ${radius} 0 1 1 ${x + radius} ${head}C${x + radius} ${head + radius * 0.8} ${x + radius * 0.6} ${y - radius * 0.9} ${x} ${y}Z`,
      }
    }
    default:
      return { circle: [x, y, Math.min(width, height) / 2] }
  }
}

export const scatter: SeriesModule = (series, stage) => {
  const { option } = series
  const onMap = option.coordinateSystem === 'geo'
  const grid = onMap ? undefined : gridOf(series, stage)
  if (!grid && !(onMap && stage.ground)) return
  const style = markStyle({ opacity: 0.8, color: stage.palette[series.index % Math.max(1, stage.palette.length)], ...at(option, 'itemStyle') })
  const over = at(option, 'emphasis', 'itemStyle')
  const kept = Object.entries(markStyle(over)).filter(([, value]) => value !== undefined)
  const hover = at(option, 'emphasis').itemStyle ? (Object.fromEntries(kept) as MarkStyle) : undefined
  const label = at(option, 'label')
  const kind = String(option.symbol ?? 'circle')
  const size = option.symbolSize ?? 10
  const z = num(option.z, 2)
  series.data.forEach((item, dataIndex) => {
    const value = (Array.isArray(item) ? item : (item as Options | null)?.value) as unknown[] | undefined
    if (!Array.isArray(value)) return
    // On an axis of names a text is a category; everywhere else a missing number is a missing point.
    let place: [number, number] | null
    if (grid) {
      if (!Number.isFinite(amount(value[1]))) return
      place = [grid.x.toPixel(grid.x.read(value[0])), grid.y.toPixel(grid.y.read(value[1]))]
      const { x, y, width, height } = grid.plot
      if (!(place[0] >= x - 0.5 && place[0] <= x + width + 0.5 && place[1] >= y - 0.5 && place[1] <= y + height + 0.5)) return
    } else place = stage.ground?.toPixel(value as number[]) ?? null
    if (!place) return
    const datum: Datum = { seriesIndex: series.index, dataIndex, name: '', component: 'series' }
    const asked = typeof size === 'function' ? size(value, { dataIndex }) : size
    const [width, height] = (Array.isArray(asked) ? list<number>(asked) : [asked, asked]).map((side) => num(side, 0))
    stage.push({ ...symbol(kind, place[0], place[1], width, height), style, hover, datum, z })
    if (label.show !== true) return
    const text = typeof label.formatter === 'function' ? String(label.formatter({ value, dataIndex }) ?? '') : ''
    const above = label.position === 'top'
    const y = above ? place[1] - height / 2 - num(label.distance, 5) : place[1]
    stage.push(
      textMark(
        { ...labelStyle(label), text, x: place[0], y, align: 'center', verticalAlign: above ? 'bottom' : 'middle', opacity: style.opacity },
        stage.text,
        {
          datum,
          z,
          // Under the points that come after it on axes, where bubbles overlap; over everything on a map.
          z2: onMap ? 10 : 0,
          silent: true,
        },
      ),
    )
  })
}
