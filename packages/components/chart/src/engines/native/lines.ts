/** Routes on a map: straight, bent, or along the points they are given. */
import { linePath, round, type Datum } from './scene.js'
import { at, list, num, type Options, type SeriesModule } from './stage.js'

export const lines: SeriesModule = (series, stage) => {
  const { ground } = stage
  if (!ground) return
  const { option } = series
  const shared = at(option, 'lineStyle')
  const over = at(option, 'emphasis', 'lineStyle')
  series.data.forEach((row, dataIndex) => {
    const own = { ...shared, ...at(row as Options, 'lineStyle') }
    const points = list<number[]>((row as Options).coords).map((coord) => ground.toPixel(coord))
    if (points.length < 2 || points.some((point) => point === null)) return
    const places = points as [number, number][]
    const bend = option.polyline ? 0 : num(own.curveness, 0)
    let path = linePath(places)
    if (bend) {
      const [[x1, y1], [x2, y2]] = places
      const [cx, cy] = [(x1 + x2) / 2 - (y1 - y2) * bend, (y1 + y2) / 2 - (x2 - x1) * bend]
      path = `M${round(x1)} ${round(y1)}Q${round(cx)} ${round(cy)} ${round(x2)} ${round(y2)}`
    }
    const datum: Datum = { seriesIndex: series.index, dataIndex, name: '', component: 'series' }
    stage.push({
      path,
      style: {
        stroke: own.color as string,
        lineWidth: num(own.width, 1),
        opacity: num(own.opacity, 1),
        lineCap: own.cap as CanvasLineCap,
        lineJoin: 'round',
      },
      hover: { opacity: num(over.opacity, 1) },
      datum,
      z: num(option.z, 2),
    })
  })
}
