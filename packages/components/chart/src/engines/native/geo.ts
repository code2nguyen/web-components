/** Maps: regions from a GeoJSON on a plane, or from an SVG drawing, fitted into the plot and moved by the reader. */
import { fontsLoaded, round, textWidth, type Mark, type MarkStyle, type TextRun, type View } from './scene.js'
import { at, list, num, type Ground, type Options } from './stage.js'

type Ring = readonly (readonly number[])[]

interface Region {
  name: string
  path?: string
  text?: TextRun[]
  box?: [number, number, number, number]
  /** What an SVG drawing already gives a shape. */
  style?: MarkStyle
  matrix?: DOMMatrix
}

interface MapSource {
  regions: Region[]
  /** Left, top, right, bottom. */
  bounds: [number, number, number, number]
  /** Nothing outside the bounds is drawn, as for any SVG. */
  cut?: boolean
  /** A drawing with words in it, to be read again when the fonts of the page change: they were measured. */
  words?: { markup: string; fonts: number }
}

const sources = new Map<string, MapSource>()

/** Keeps a map to draw by name: `{ svg }`, or GeoJSON features whose coordinates are already on a plane, y downwards. */
export function registerMap(name: string, source: unknown, nameProperty = 'name'): void {
  const drawing = (source as { svg?: string }).svg
  sources.set(name, drawing === undefined ? fromFeatures(source as Options, nameProperty) : fromDrawing(drawing))
}

const bare = (style: Options, keys: Record<string, keyof MarkStyle>): MarkStyle =>
  Object.fromEntries(Object.entries(keys).flatMap(([from, to]) => (style[from] === undefined ? [] : [[to, style[from]]]))) as MarkStyle

// -------------------------------------------------------------------- geojson ---

const NOWHERE: MapSource['bounds'] = [Infinity, Infinity, -Infinity, -Infinity]

function ringsOf(geometry: Options): Ring[] {
  if (geometry.type === 'GeometryCollection') return list(geometry.geometries).flatMap(ringsOf)
  return geometry.type === 'Polygon' ? (geometry.coordinates as Ring[]) : geometry.type === 'MultiPolygon' ? (geometry.coordinates as Ring[][]).flat() : []
}

function fromFeatures(collection: Options, nameProperty: string): MapSource {
  const bounds: MapSource['bounds'] = [...NOWHERE]
  const shapes = list(collection.features).map((feature) => {
    const [rings, box] = [ringsOf(at(feature, 'geometry')), [...NOWHERE] as MapSource['bounds']]
    for (const ring of rings)
      for (const [x, y] of ring) {
        if (x < box[0]) box[0] = x
        if (y < box[1]) box[1] = y
        if (x > box[2]) box[2] = x
        if (y > box[3]) box[3] = y
      }
    for (const side of [0, 1]) bounds[side] = Math.min(bounds[side], box[side])
    for (const side of [2, 3]) bounds[side] = Math.max(bounds[side], box[side])
    return { name: String(at(feature, 'properties')[nameProperty] ?? at(feature, 'properties').name ?? ''), rings, box }
  })
  // Short numbers, seven digits of the size of the map: a plane may span a thousand units or a hundredth of one.
  const size = Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1])
  const unit = 10 ** Math.floor(7 - Math.log10(size > 0 && Number.isFinite(size) ? size : 1))
  const fine = (value: number) => Math.round(value * unit) / unit
  const ringPath = (ring: Ring) => (ring.length === 0 ? '' : `M${ring.map(([x, y]) => `${fine(x)} ${fine(y)}`).join('L')}Z`)
  return { regions: shapes.map(({ name, rings, box }) => ({ name, path: rings.map(ringPath).join(''), box })), bounds }
}

// ------------------------------------------------------------------------ svg ---

const SHAPES: Record<string, (read: (name: string) => number, node: Element) => string> = {
  path: (_read, node) => node.getAttribute('d') ?? '',
  rect: (read) => `M${read('x')} ${read('y')}h${read('width')}v${read('height')}h${-read('width')}z`,
  circle: (read) => ellipse(read('cx'), read('cy'), read('r'), read('r')),
  ellipse: (read) => ellipse(read('cx'), read('cy'), read('rx'), read('ry')),
  line: (read) => `M${read('x1')} ${read('y1')}L${read('x2')} ${read('y2')}`,
  polyline: (_read, node) => pointList(node),
  polygon: (_read, node) => `${pointList(node)}Z`,
}

const ellipse = (x: number, y: number, rx: number, ry: number) => `M${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}Z`

const pointList = (node: Element) =>
  `M${(node.getAttribute('points') ?? '')
    .trim()
    .split(/\s*,\s*|\s+/)
    .join(' ')}`

/** What a drawing says of its shapes and passes on to the ones inside. */
const INHERITED = [
  ...['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity'],
  ...['visibility', 'font-family', 'font-size', 'font-style', 'font-weight', 'text-anchor'],
]

/** A colour of a drawing. A gradient is drawn flat, in the colour at its middle; what a canvas cannot paint, not at all. */
function colorIn(root: Element, value: unknown): string | undefined {
  if (value === undefined) return undefined
  const plain = (color: string) => (CSS.supports('color', color) && !color.includes('var(') ? color : 'none')
  const [, id, rest] = /^url\(\s*['"]?#([^'")]+)['"]?\s*\)\s*(.*)$/.exec(String(value)) ?? []
  if (id === undefined) return plain(String(value))
  const gradients = [...root.querySelectorAll('linearGradient, radialGradient')]
  let gradient = gradients.find((node) => node.id === id)
  // A gradient may take its colours from another one.
  if (gradient && !gradient.querySelector('stop')) {
    const from = (gradient.getAttribute('href') ?? gradient.getAttribute('xlink:href'))?.slice(1)
    gradient = gradients.find((node) => node.id === from)
  }
  const stops = [...(gradient?.querySelectorAll('stop') ?? [])]
  return plain(stops.length > 0 ? (stylesOf(stops[stops.length >> 1])['stop-color'] ?? '#000') : rest)
}

/** The attributes of a node, and its `style`, which wins. */
function stylesOf(node: Element): Record<string, string> {
  const styles = Object.fromEntries([...node.attributes].map(({ name, value }) => [name, value.trim()]))
  for (const part of (node.getAttribute('style') ?? '').split(';')) {
    const colon = part.indexOf(':')
    if (colon > 0) styles[part.slice(0, colon).trim()] = part.slice(colon + 1).trim()
  }
  return styles
}

const shareOf = (value: unknown): number => parseFloat(String(value)) * (String(value).endsWith('%') ? 0.01 : 1)

/** A length of a text, in the units of the drawing: `1.2em` is 1.2 times its font size. */
const lengthOf = (value: unknown, size: number): number =>
  parseFloat(String(value)) * (/em\s*$/.test(String(value)) ? size : /%\s*$/.test(String(value)) ? size / 100 : 1)

/** The words of a `text` and of the `tspan`s in it, each where the one before it ended unless it says otherwise. */
function wordsOf(text: Element, inherited: Options, root: Element): TextRun[] {
  const runs: TextRun[] = []
  let [x, y] = [0, 0]
  /** The runs since the last place given: they are anchored together. */
  let line: TextRun[] = []
  const anchor = (style: Options) => {
    const [first, last] = [line[0], line[line.length - 1]]
    if (!first) return
    last.text = last.text.trimEnd()
    const share = style['text-anchor'] === 'middle' ? 0.5 : style['text-anchor'] === 'end' ? 1 : 0
    const shift = (last.x + textWidth(last.text, last.font) - first.x) * share
    for (const run of line) run.x -= shift
    line = []
  }
  const walk = (node: Element, above: Options) => {
    const own = stylesOf(node)
    if (own.display === 'none') return
    const style = { ...above, ...picked(own) }
    const size = lengthOf(own['font-size'], num(above['font-size'], 12)) || num(above['font-size'], 12)
    style['font-size'] = size
    const [toX, toY] = [lengthOf(own.x, size), lengthOf(own.y, size)]
    if (Number.isFinite(toX) || Number.isFinite(toY)) anchor(above)
    x = (Number.isFinite(toX) ? toX : x) + (lengthOf(own.dx, size) || 0)
    y = (Number.isFinite(toY) ? toY : y) + (lengthOf(own.dy, size) || 0)
    const font = `${String(style['font-style'] ?? 'normal')} ${String(style['font-weight'] ?? 400)} ${size}px ${String(style['font-family'] ?? 'sans-serif')}`
    for (const child of node.childNodes) {
      if (child instanceof Element) {
        if (child.localName === 'tspan') walk(child, style)
        continue
      }
      const words = (child.nodeType === Node.TEXT_NODE ? (child.textContent ?? '') : '').replace(/\s+/g, ' ')
      const written = line.length === 0 ? words.trimStart() : words
      if (!written) continue
      const run: TextRun = { text: written, x, y, font, fill: colorIn(root, style.fill) ?? '#000', baseline: true }
      if (run.fill !== 'none' && !/^(hidden|collapse)$/.test(String(style.visibility))) runs.push(run)
      line.push(run)
      x += textWidth(written, font)
    }
    if (Number.isFinite(toX) || node === text) anchor(style)
  }
  walk(text, { ...inherited, 'font-size': lengthOf(inherited['font-size'], 12) || 12 })
  return runs.filter((run) => run.text)
}

const picked = (styles: Record<string, string>): Options =>
  Object.fromEntries(INHERITED.flatMap((key) => (styles[key] === undefined || styles[key] === 'inherit' ? [] : [[key, styles[key]]])))

function fromDrawing(markup: string): MapSource {
  const root = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement
  if (root.querySelector('image'))
    console.warn('[c2-map-chart] The native engine leaves out the <image> elements of an SVG map. Set engine="default" on this chart.')
  const regions: Region[] = []
  const walk = (node: Element, name: string, inherited: Options, matrix: DOMMatrix | undefined) => {
    if (/^(defs|title|desc|metadata|style|script|clipPath|mask|symbol)$/.test(node.localName)) return
    const own = node.getAttribute('name') ?? name
    const styles = stylesOf(node)
    if (styles.display === 'none') return
    const style: Options = { ...inherited, ...picked(styles) }
    // Unlike the rest, it adds up.
    if (styles.opacity !== undefined && inherited.opacity !== undefined) style.opacity = shareOf(styles.opacity) * shareOf(inherited.opacity)
    const turned = (node as SVGGraphicsElement).transform?.baseVal.consolidate?.()?.matrix
    const placed = turned ? new DOMMatrix([turned.a, turned.b, turned.c, turned.d, turned.e, turned.f]) : undefined
    const total = matrix && placed ? matrix.multiply(placed) : (placed ?? matrix)
    const draw = SHAPES[node.localName]
    const share = (key: string) => (style[key] === undefined ? undefined : shareOf(style[key]))
    if (node.localName === 'text') {
      const text = wordsOf(node, inherited, root)
      if (text.length > 0) regions.push({ name: '', text, matrix: total, style: { opacity: share('opacity'), fillOpacity: share('fill-opacity') } })
      return
    }
    if (draw && !/^(hidden|collapse)$/.test(String(style.visibility))) {
      const read = (attribute: string) => parseFloat(node.getAttribute(attribute) ?? '0') || 0
      const dash = String(style['stroke-dasharray'] ?? '')
        .split(/[\s,]+/)
        .map(parseFloat)
      regions.push({
        name: own,
        path: draw(read, node),
        matrix: total,
        style: {
          fill: colorIn(root, style.fill) ?? '#000',
          stroke: colorIn(root, style.stroke),
          lineWidth: parseFloat(String(style['stroke-width'] ?? '1')),
          lineDash: dash.every((part) => part >= 0) && dash.some(Boolean) ? dash : undefined,
          lineCap: style['stroke-linecap'] as CanvasLineCap | undefined,
          lineJoin: style['stroke-linejoin'] as CanvasLineJoin | undefined,
          opacity: share('opacity'),
          fillOpacity: share('fill-opacity'),
          strokeOpacity: share('stroke-opacity'),
        },
      })
    }
    for (const child of node.children) walk(child, own, style, total)
  }
  // Points and routes are placed in the units of `width` and `height`, which the `viewBox` is fitted into.
  const size = [parseFloat(root.getAttribute('width') ?? ''), parseFloat(root.getAttribute('height') ?? '')]
  const box = (root.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(parseFloat)
  const boxed = box.length === 4 && box[2] > 0 && box[3] > 0
  const bounds = size.map((length, side) => (length > 0 ? [0, length] : boxed ? [box[side], box[side] + box[side + 2]] : null))
  let fitted: DOMMatrix | undefined
  if (boxed) {
    const [[x1, x2], [y1, y2]] = bounds as [number, number][]
    const scale = Math.min((x2 - x1) / box[2], (y2 - y1) / box[3])
    const [x, y] = [(x1 + x2) / 2 - (box[0] + box[2] / 2) * scale, (y1 + y2) / 2 - (box[1] + box[3] / 2) * scale]
    if (scale !== 1 || x !== 0 || y !== 0) fitted = new DOMMatrix([scale, 0, 0, scale, x, y])
  }
  walk(root, '', {}, fitted)
  const [[x1, x2], [y1, y2]] = bounds.includes(null) ? measured(regions).map((side, index) => bounds[index] ?? side) : (bounds as [number, number][])
  return { regions, bounds: [x1, y1, x2, y2], cut: true, words: regions.some((region) => region.text) ? { markup, fonts: fontsLoaded() } : undefined }
}

/** From where to where the shapes of a drawing reach, across and down. Their outlines alone are put in the page to be measured. */
function measured(regions: readonly Region[]): [number, number][] {
  const make = (name: string) => document.createElementNS('http://www.w3.org/2000/svg', name)
  const svg = make('svg')
  svg.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden'
  const all = make('g') as SVGGElement
  for (const { path, text, matrix } of regions) {
    const node = make('path')
    const words = text?.map((run) => `M${run.x} ${run.y}h${textWidth(run.text, run.font)}v-${/([\d.]+)px/.exec(run.font)?.[1] ?? 0}`)
    node.setAttribute('d', words?.join('') ?? path ?? '')
    if (matrix) node.setAttribute('transform', matrix.toString())
    all.append(node)
  }
  svg.append(all)
  document.body.append(svg)
  const { x, y, width, height } = all.getBBox()
  svg.remove()
  return [
    [x, x + (width || 100)],
    [y, y + (height || 100)],
  ]
}

// ----------------------------------------------------------------------- view ---

export function createGeo(): Ground {
  let view: View = { scale: 1, x: 0, y: 0 }
  let base: View = view
  let zoom = 1
  let moved = { x: 0, y: 0 }
  let limits = { min: 1, max: 1 }
  let roam: unknown
  let shown = ''
  let centre = [0, 0]

  const apply = () => {
    view = { scale: base.scale * zoom, x: base.x * zoom + moved.x, y: base.y * zoom + moved.y }
  }

  return {
    get zoom() {
      return zoom
    },
    get roams() {
      return { zoom: roam === true || roam === 'scale', pan: roam === true || roam === 'move' }
    },
    reset() {
      zoom = 1
      moved = { x: 0, y: 0 }
      apply()
    },
    layout(stage) {
      const option = at(stage.options, 'geo')
      let source = sources.get(String(option.map))
      if (!source) return
      if (source.words && source.words.fonts !== fontsLoaded()) sources.set(String(option.map), (source = fromDrawing(source.words.markup)))
      roam = option.roam
      limits = { min: num(at(option, 'scaleLimit').min, 0.1), max: num(at(option, 'scaleLimit').max, 100) }
      const cut = option.boundingCoords as [[number, number], [number, number]] | null | undefined
      const [x1, y1, x2, y2] = cut
        ? [Math.min(cut[0][0], cut[1][0]), Math.min(cut[0][1], cut[1][1]), Math.max(cut[0][0], cut[1][0]), Math.max(cut[0][1], cut[1][1])]
        : source.bounds
      const scale = Math.min(stage.width / (x2 - x1 || 1), stage.height / (y2 - y1 || 1))
      // The place in the middle of the plot, before it changes size.
      const middle = [(centre[0] - view.x) / view.scale, (centre[1] - view.y) / view.scale]
      centre = [stage.width / 2, stage.height / 2]
      base = { scale, x: stage.width / 2 - ((x1 + x2) / 2) * scale, y: stage.height / 2 - ((y1 + y2) / 2) * scale }
      // Another map, or another part of it, starts from the whole of it again; another size keeps the zoom and the middle.
      const now = `${String(option.map)}|${x1}|${y1}|${x2}|${y2}`
      if (now === shown) moved = { x: centre[0] - (middle[0] * base.scale + base.x) * zoom, y: centre[1] - (middle[1] * base.scale + base.y) * zoom }
      else {
        zoom = 1
        moved = { x: 0, y: 0 }
        shown = now
      }
      apply()
      const styles = new Map(list(option.regions).map((region) => [String(region.name), region]))
      const names = { areaColor: 'fill', borderColor: 'stroke', borderWidth: 'lineWidth' } as const
      const plain = bare(at(option, 'itemStyle'), names)
      const over = bare(at(option, 'emphasis', 'itemStyle'), names)
      // A region may be several shapes: they are one thing to point at.
      const numbers = new Map<string, number>()
      const clip: Mark['clip'] = source.cut ? [x1 * view.scale + view.x, y1 * view.scale + view.y, (x2 - x1) * view.scale, (y2 - y1) * view.scale] : undefined
      for (const { name, path, text, box, style, matrix } of source.regions) {
        if (text) {
          stage.push({ text, view, matrix, clip, style: style ?? {}, silent: true, z: 1 })
          continue
        }
        const own = styles.get(name)
        const dataIndex = numbers.get(name) ?? numbers.size
        numbers.set(name, dataIndex)
        const mark: Mark = {
          path,
          view,
          matrix,
          box,
          clip,
          // A drawing's own shapes (walls, labels) keep their look; its regions take the chart's.
          style: {
            ...style,
            ...(name || !style ? plain : {}),
            ...bare(at(own, 'itemStyle'), names),
            lineJoin: style?.lineJoin ?? 'round',
          },
          hover: { ...over, ...bare(at(own, 'emphasis', 'itemStyle'), names) },
          datum: name ? { seriesIndex: 0, dataIndex, name, component: 'geo' } : undefined,
          silent: !name,
          fixed: style !== undefined,
          z: 1,
        }
        stage.push(mark)
      }
    },
    toPixel([x, y]) {
      const place: [number, number] = [x * view.scale + view.x, y * view.scale + view.y]
      return shown && place.every(Number.isFinite) ? place : null
    },
    roam(payload) {
      if (typeof payload.zoom === 'number') {
        const next = Math.min(limits.max, Math.max(limits.min, zoom * payload.zoom))
        const factor = next / zoom
        if (factor === 1) return false
        const [ox, oy] = [num(payload.originX, 0), num(payload.originY, 0)]
        moved = { x: ox - (ox - moved.x) * factor, y: oy - (oy - moved.y) * factor }
        zoom = next
      } else {
        const [dx, dy] = [num(payload.dx, 0), num(payload.dy, 0)]
        if (!dx && !dy) return false
        moved = { x: round(moved.x + dx), y: round(moved.y + dy) }
      }
      apply()
      return true
    },
  }
}
