/** Several measures around a centre, one outline a series. */
import { circlePath, linePath, type Datum } from './scene.js'
import { amount, at, circleOf, labelStyle, list, num, radians, type Options, type SeriesModule, type Stage } from './stage.js'
import { textMark } from './text.js'

const NAME_GAP = 15

/** Where the measures of the chart go: `corner` is a share of the way out along one of them. */
function place(stage: Stage) {
  const option = at(stage.options, 'radar')
  const { x, y, outer } = circleOf(option, stage, [0, '75%'])
  const indicators = list(option.indicator)
  const start = -radians(num(option.startAngle, 90))
  const corner = (index: number, share: number) => {
    const angle = start - (Math.PI * 2 * index) / indicators.length
    return [x + Math.cos(angle) * outer * share, y + Math.sin(angle) * outer * share]
  }
  return { option, x, y, outer, indicators, corner }
}

/** The web behind the outlines, there with every series switched off too. */
export const web: SeriesModule = (_series, stage) => {
  const { option, x, y, outer, indicators, corner } = place(stage)
  if (indicators.length === 0) return
  const split = at(option, 'splitLine', 'lineStyle')
  const rings = Math.max(1, num(option.splitNumber, 5))
  for (let ring = 1; ring <= rings; ring += 1) {
    const share = ring / rings
    const path =
      option.shape === 'circle'
        ? circlePath(x, y, outer * share)
        : linePath(
            indicators.map((_, index) => corner(index, share)),
            true,
          )
    stage.push({ path, style: { stroke: split.color as string, lineWidth: num(split.width, 1) }, silent: true, z: 0 })
  }
  indicators.forEach((indicator, index) => {
    stage.push({
      path: linePath([[x, y], corner(index, 1)]),
      style: { stroke: at(option, 'axisLine', 'lineStyle').color as string, lineWidth: 1 },
      silent: true,
      z: 0,
    })
    const [px, py] = corner(index, 1 + NAME_GAP / outer)
    const [dx, dy] = [(px - x) / (outer + NAME_GAP), (py - y) / (outer + NAME_GAP)]
    // Straight up or down the name is centred on its axis; anywhere else it starts at the axis and runs outwards.
    const upright = Math.abs(dx) < 1e-3
    stage.push(
      textMark(
        {
          ...labelStyle(at(option, 'axisName')),
          text: String(indicator.name ?? ''),
          x: px,
          y: py,
          align: upright ? 'center' : dx > 0 ? 'left' : 'right',
          verticalAlign: upright ? (dy > 0 ? 'top' : 'bottom') : 'middle',
        },
        stage.text,
        { silent: true, z: 0, z2: 10 },
      ),
    )
  })
}

export const radar: SeriesModule = (series, stage) => {
  const { indicators, corner } = place(stage)
  if (indicators.length === 0) return
  const { option } = series
  const [line, area, item] = [at(option, 'lineStyle'), at(option, 'areaStyle'), at(option, 'itemStyle')]
  const z = num(option.z, 2)
  series.data.forEach((row, dataIndex) => {
    const values = list<unknown>((row as Options).value)
    const datum: Datum = { seriesIndex: series.index, dataIndex, name: String((row as Options).name ?? ''), component: 'series' }
    const points = indicators.map((indicator, index) => {
      const [low, high] = [num(indicator.min, 0), num(indicator.max, 1)]
      const value = amount(values[index])
      // A missing measure sits at the centre: the outline stays closed and the gap shows.
      return corner(index, Number.isFinite(value) && high > low ? (value - low) / (high - low) : 0)
    })
    const path = linePath(points, true)
    stage.push({ path, style: { fill: area.color as string, opacity: num(area.opacity, 0.7) }, datum, z, z2: 0, hover: null })
    stage.push({
      path,
      style: { stroke: line.color as string, lineWidth: num(line.width, 2), lineJoin: 'round', opacity: line.opacity as number },
      datum,
      z,
      z2: 1,
      hover: { lineWidth: num(line.width, 2) + 1 },
    })
    if (option.symbol === 'none') return
    const radius = num(option.symbolSize, 8) / 2
    for (const [px, py] of points)
      stage.push({
        circle: [px, py, radius],
        style: { fill: '#fff', stroke: item.color as string, lineWidth: 2, opacity: item.opacity as number },
        datum,
        z,
        z2: 2,
        hover: null,
      })
  })
}
