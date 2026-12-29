/** Candles: a body from open to close and the wicks to low and high. */
import { round, type Datum } from './scene.js'
import { amount, at, num, type SeriesModule } from './stage.js'
import { gridOf } from './grid.js'

export const candlestick: SeriesModule = (series, stage) => {
  const grid = gridOf(series, stage)
  if (!grid) return
  const style = at(series.option, 'itemStyle')
  const half = Math.max(1, grid.x.band / 2) / 2
  const whole = (value: number) => Math.round(value) + 0.5
  let before = NaN
  series.data.forEach((row, dataIndex) => {
    const [open, close, low, high] = (Array.isArray(row) ? row : []).map(amount)
    const previous = before
    before = close
    if (![open, close, low, high].every(Number.isFinite)) return
    const x = grid.x.toPixel(dataIndex)
    // A candle that closed where it opened takes the direction it came from.
    const rising = close === open ? !(close < previous) : close > open
    const color = (rising ? style.color : style.color0) as string
    const border = (rising ? style.borderColor : style.borderColor0) as string
    const [left, right, middle] = [whole(x - half), whole(x + half), whole(x)]
    const [top, bottom] = [whole(grid.y.toPixel(Math.max(open, close))), whole(grid.y.toPixel(Math.min(open, close)))]
    const [tip, foot] = [round(grid.y.toPixel(high)), round(grid.y.toPixel(low))]
    const datum: Datum = { seriesIndex: series.index, dataIndex, name: grid.x.categories[dataIndex], component: 'series' }
    stage.push({
      path: `M${left} ${top}H${right}V${bottom}H${left}ZM${middle} ${top}V${tip}M${middle} ${bottom}V${foot}`,
      style: { fill: color, stroke: border, lineWidth: num(style.borderWidth, 1), opacity: num(style.opacity, 1) },
      hover: { lineWidth: 2 },
      datum,
      z: num(series.option.z, 2),
    })
  })
}
