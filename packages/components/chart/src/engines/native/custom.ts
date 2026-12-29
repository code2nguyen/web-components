/** Series that hand over their own elements: groups, rectangles, circles, lines, paths and texts, one tree per row. */
import { circlePath, linePath, rectPath, type Datum, type Mark, type MarkStyle } from './scene.js'
import { at, list, num, type Options, type SeriesModule } from './stage.js'
import { textMark, type TextStyle } from './text.js'
import { gridOf } from './grid.js'

interface CustomElement {
  type: string
  shape?: Options
  style?: Options
  children?: (CustomElement | null)[]
  emphasis?: { style?: Options }
  silent?: boolean
  cursor?: string
  z2?: number
}

function geometry(type: string, shape: Options): Pick<Mark, 'path' | 'circle' | 'rect'> | null {
  switch (type) {
    case 'rect': {
      const [x, y, width, height] = [num(shape.x, 0), num(shape.y, 0), num(shape.width, 0), num(shape.height, 0)]
      const radius = shape.r as number | number[] | undefined
      return radius ? { path: rectPath(x, y, width, height, radius) } : { rect: [x, y, width, height] }
    }
    case 'circle':
      return { circle: [num(shape.cx, 0), num(shape.cy, 0), num(shape.r, 0)] }
    case 'line':
      return {
        path: linePath([
          [num(shape.x1, 0), num(shape.y1, 0)],
          [num(shape.x2, 0), num(shape.y2, 0)],
        ]),
      }
    case 'polyline':
    case 'polygon':
      return { path: linePath(list<number[]>(shape.points), type === 'polygon') }
    case 'path':
      return { path: String(shape.pathData ?? '') }
    default:
      return null
  }
}

/** `inherit` keeps the resting value, which is what leaving it out does here. */
function hoverStyle(element: CustomElement): MarkStyle | null | undefined {
  const style = element.emphasis?.style
  if (!style) return undefined
  const kept = Object.entries(style).filter(([, value]) => value !== 'inherit')
  return kept.length > 0 ? (Object.fromEntries(kept) as MarkStyle) : null
}

export const custom: SeriesModule = (series, stage) => {
  const { option } = series
  const render = option.renderItem as ((params: object, api: object) => CustomElement | null) | undefined
  if (!render) return
  const grid = option.coordinateSystem === 'none' ? undefined : gridOf(series, stage)
  const coordSys = grid ? { type: 'cartesian2d', ...grid.plot } : undefined
  const api = {
    getWidth: () => stage.width,
    getHeight: () => stage.height,
    coord: ([x, y]: unknown[]) => (grid ? [grid.x.toPixel(grid.x.read(x)), grid.y.toPixel(grid.y.read(y))] : [0, 0]),
    size: ([across, up]: number[]) => (grid ? [grid.x.band * (across ?? 0), grid.y.band * (up ?? 0)] : [0, 0]),
  }
  const clip: Mark['clip'] = option.clip && grid ? [grid.plot.x, grid.plot.y, grid.plot.width, grid.plot.height] : undefined
  const dim = { opacity: num(at(option, 'blur', 'itemStyle').opacity, 1) }

  const add = (element: CustomElement | null, datum: Datum, shared: Pick<Mark, 'silent' | 'cursor'>) => {
    if (!element) return
    const inherited = {
      silent: shared.silent || element.silent,
      cursor: element.cursor ?? shared.cursor,
    }
    if (element.type === 'group') {
      for (const child of element.children ?? []) add(child, datum, inherited)
      return
    }
    const base = { ...inherited, datum, clip, z: num(option.z, 2), z2: num(element.z2, 0) }
    if (element.type === 'text') {
      stage.push(textMark((element.style ?? {}) as TextStyle, stage.text, base))
      return
    }
    const drawn = geometry(element.type, element.shape ?? {})
    if (!drawn) return
    const style = (element.style ?? {}) as MarkStyle
    // A glow on a shape with no fill has nothing to be cast from: it is drawn as a wide, faint line under the stroke.
    if (style.shadowBlur && (!style.fill || style.fill === 'none') && style.stroke) {
      const path = drawn.circle ? circlePath(...drawn.circle) : drawn.path
      if (path)
        stage.push({
          ...base,
          path,
          silent: true,
          style: { stroke: style.shadowColor ?? style.stroke, lineWidth: (style.lineWidth ?? 1) + style.shadowBlur * 0.7, opacity: 0.18 },
        })
    }
    stage.push({ ...base, ...drawn, style, hover: hoverStyle(element), dim })
  }

  series.data.forEach((_row, dataIndex) => {
    const datum: Datum = { seriesIndex: series.index, dataIndex, name: '', component: 'series' }
    const element = render({ dataIndex, dataIndexInside: dataIndex, seriesIndex: series.index, seriesName: series.name, coordSys }, api)
    add(element, datum, { silent: option.silent === true })
  })
}
