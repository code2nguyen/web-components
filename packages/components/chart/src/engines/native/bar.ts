/** Bars that lie down from a category axis, and bars bent around a centre. Upright columns are the cartesian plot's. */
import { rectPath, sectorPath, type Datum } from './scene.js'
import { amount, at, circleOf, length, list, markStyle, num, radians, type Options, type SeriesInput, type SeriesModule, type Stage } from './stage.js'
import { gridOf } from './grid.js'

const read = (item: unknown): { value: number; row: Options } => {
  const row = (typeof item === 'object' && item !== null && !Array.isArray(item) ? item : { value: item }) as Options
  return { value: amount(row.value), row }
}

export const bar: SeriesModule = (series, stage) => {
  if (series.option.coordinateSystem === 'polar') {
    bent(series, stage)
    return
  }
  const grid = gridOf(series, stage)
  if (!grid) return
  const { option } = series
  const lying = grid.y.type === 'category'
  const [names, values] = lying ? [grid.y, grid.x] : [grid.x, grid.y]
  const thickness = length(option.barWidth, names.band, names.band * 0.6)
  const zero = values.toPixel(Math.min(values.max, Math.max(values.min, 0)))
  series.data.forEach((item, dataIndex) => {
    const { value, row } = read(item)
    if (!Number.isFinite(value)) return
    const style = { ...at(option, 'itemStyle'), ...at(row, 'itemStyle') }
    const across = names.toPixel(dataIndex) - thickness / 2
    // Cut at the ends of the axis: a bar is not drawn over what is beside its plot.
    const size = values.toPixel(Math.min(values.max, Math.max(values.min, value))) - zero
    const radius = style.borderRadius as number | number[] | undefined
    const datum: Datum = { seriesIndex: series.index, dataIndex, name: names.categories[dataIndex], component: 'series' }
    stage.push({
      path: lying ? rectPath(zero, across, size, thickness, radius) : rectPath(across, zero, thickness, size, radius),
      style: markStyle(style),
      datum,
      z: num(option.z, 2),
    })
  })
}

/** One ring a row, from the outside in, swept as far as its value. */
function bent(series: SeriesInput, stage: Stage): void {
  const { option } = series
  const index = num(option.polarIndex, 0)
  const { x, y, inner, outer } = circleOf(list(stage.options.polar)[index] ?? {}, stage, [0, '80%'])
  const [angles, radii] = [list(stage.options.angleAxis)[index] ?? {}, list(stage.options.radiusAxis)[index] ?? {}]
  const count = Math.max(1, list(radii.data).length || series.data.length)
  const band = (outer - inner) / count
  const thickness = length(option.barWidth, band, band * 0.6)
  const start = -radians(num(angles.startAngle, 90))
  const [low, high] = [num(angles.min, 0), num(angles.max, 1)]
  const turn = (Math.PI * 2) / (high - low)
  series.data.forEach((item, dataIndex) => {
    const { value, row } = read(item)
    if (!Number.isFinite(value) || value === 0) return
    const radius = radii.inverse ? outer - band * (dataIndex + 0.5) : inner + band * (dataIndex + 0.5)
    const end = start + Math.min(high, Math.max(low, value)) * turn
    stage.push({
      path: sectorPath({ x, y, inner: radius - thickness / 2, outer: radius + thickness / 2, start, end, round: option.roundCap === true }),
      style: markStyle({ ...at(option, 'itemStyle'), ...at(row, 'itemStyle') }),
      datum: { seriesIndex: series.index, dataIndex, name: String(row.name ?? ''), component: 'series' },
      z: num(option.z, 2),
    })
  })
}
