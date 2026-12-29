/**
 * The native engine behind the {@link ChartAdapter} contract, for every chart that is not a line or a column plot: it
 * keeps the options and the data, asks each series for its marks, and runs the scene they go to.
 *
 * Layout and painting are separate steps. An update marks one of them due and both run once, on the next frame (or at the
 * end of the task for a chart that asked not to wait), so a burst of updates costs one drawing. Anything that reads the
 * geometry in between settles the layout first and never sees an older one.
 */
import type { ChartAdapter, ChartAdapterEvents } from '../../chart-adapter.js'
import type { EchartsFeature } from '../echarts-loader.js'
import { custom } from './custom.js'
import { buildGrids, gridOf, type Grid } from './grid.js'
import { Scene, datumKey, forgetWidths, linePath, pageFonts, type Datum, type Mark } from './scene.js'
import { textMark, type TextStyle } from './text.js'
import { amount, at, labelStyle, list, num, type Options, type SeriesInput, type SeriesLayout, type SeriesModule, type Stage, type Ground } from './stage.js'

type Loader = () => Promise<{ [name: string]: SeriesModule }>

/** One module a chart type, so a page with a gauge never loads the map. */
const LOADERS: Partial<Record<EchartsFeature, Loader>> = {
  pie: () => import('./pie.js').then(({ pie }) => ({ pie })),
  gauge: () => import('./gauge.js').then(({ gauge }) => ({ gauge })),
  radar: () => import('./radar.js').then(({ radar, web }) => ({ radar, backdrop: web })),
  scatter: () => import('./scatter.js').then(({ scatter }) => ({ scatter })),
  candlestick: () => import('./candlestick.js').then(({ candlestick }) => ({ candlestick })),
  bar: () => import('./bar.js').then(({ bar }) => ({ bar })),
  treemap: () => import('./treemap.js').then(({ treemap }) => ({ treemap })),
  sunburst: () => import('./sunburst.js').then(({ sunburst }) => ({ sunburst })),
  sankey: () => import('./sankey.js').then(({ sankey }) => ({ sankey })),
  chord: () => import('./chord.js').then(({ chord }) => ({ chord })),
  lines: () => import('./lines.js').then(({ lines }) => ({ lines })),
}

/** Half a candle's width, as a share of its category. */
const CANDLE_REACH = 0.3
/** A press that moved further than this was a drag, not a click. */
const CLICK_SLOP = 4
/** How far around a finger a mark is looked for, nearest first: together the 44 pixels a target should have. */
const TOUCH_REACH = [8, 15, 22]

const plain = (value: unknown): value is Options => typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype

/** Merges options as a partial update means them: objects key by key, any list replaced. A key given as `undefined` is taken back. */
function merge(base: unknown, next: unknown): unknown {
  if (!plain(next)) return next
  const merged: Options = plain(base) ? { ...base } : {}
  for (const [name, value] of Object.entries(next)) merged[name] = merge(merged[name], value)
  return merged
}

/** The same for the whole option object, whose own lists hold components (`series`, `xAxis`): those merge by position. */
function mergeOptions(base: Options, next: Options): Options {
  const merged = { ...base }
  for (const [name, value] of Object.entries(next)) {
    const old = base[name]
    const components = (item: unknown): item is Options[] => Array.isArray(item) && item.every(plain)
    if (components(old) && components(value)) merged[name] = [...value.map((item, index) => merge(old[index], item)), ...old.slice(value.length)]
    else if (components(old) && plain(value)) merged[name] = old.map((item, index) => (index === 0 ? merge(item, value) : item))
    else if (value !== undefined) merged[name] = merge(old, value)
  }
  return merged
}

/** Lines across the plot at a value: what an application compares its data to. */
function markLines(series: SeriesInput, stage: Stage): Mark[] {
  const option = at(series.option, 'markLine')
  const grid = gridOf(series, stage)
  if (!grid) return []
  return list(option.data).flatMap((line) => {
    const upright = line.xAxis !== undefined
    const place = upright ? grid.x.toPixel(amount(line.xAxis)) : grid.y.toPixel(amount(line.yAxis))
    const { x, y, width, height } = grid.plot
    const [low, high] = upright ? [x, x + width] : [y, y + height]
    if (!(place >= low - 0.5 && place <= high + 0.5)) return []
    const style = at(line, 'lineStyle')
    const thick = num(style.width, 1)
    const dash = style.type === 'solid' ? undefined : style.type === 'dotted' ? [thick, thick * 2] : [thick * 3, thick * 2]
    const datum: Datum = { seriesIndex: series.index, dataIndex: 0, name: String(line.name ?? ''), component: 'markLine' }
    const shared = { datum, silent: option.silent === true, z: 5 }
    const points = upright
      ? [
          [place, y],
          [place, y + height],
        ]
      : [
          [x, place],
          [x + width, place],
        ]
    const label = at(line, 'label')
    // A label over the start of an upright line, or above the far end of a level one.
    const anchor: TextStyle = upright
      ? { x: place, y: y - 5, align: 'center', verticalAlign: 'bottom' }
      : { x: x + width - 2, y: place - 5, align: 'right', verticalAlign: 'bottom' }
    const text =
      label.show === false ? null : textMark({ ...labelStyle(label), ...anchor, text: String(label.formatter ?? '') }, stage.text, { ...shared, z2: 1 })
    return [{ ...shared, path: linePath(points), style: { stroke: style.color as string, lineWidth: thick, lineDash: dash } }, ...(text ? [text] : [])]
  })
}

export interface GraphAdapter extends ChartAdapter<Options, unknown[]> {
  readonly engine: 'native'
}

/** `locale` is read at each layout: the language of the dates along a time axis, the browser's when `undefined`. */
export async function createGraphAdapter(
  features: readonly EchartsFeature[],
  renderer: 'canvas' | 'svg',
  lazy = true,
  locale: () => string | undefined = () => undefined,
): Promise<GraphAdapter> {
  // For a chart an application built itself on `EchartsChartBase`: it would be an empty plot otherwise, and no word of why.
  for (const feature of ['line', 'dataZoom'] as const)
    if (features.includes(feature)) console.warn(`[c2-chart] The native engine does not draw "${feature}". Set engine="default" on this chart.`)
  const loaded = await Promise.all(features.map((feature) => LOADERS[feature]?.()))
  const modules: Record<string, SeriesModule> = Object.assign({ custom }, ...loaded)
  const ground: Ground | undefined = features.includes('geo') ? (await import('./geo.js')).createGeo() : undefined

  let host: HTMLElement | undefined
  let events: ChartAdapterEvents | undefined
  let scene: Scene | undefined
  const listening = new AbortController()

  let options: Options = {}
  let data: unknown[] = []
  let [width, height] = [0, 0]
  const hiddenSeries = new Set<number>()
  const hiddenNames = new Set<string>()

  let grids: Grid[] = []
  let layouts: (SeriesLayout | void)[] = []
  let due: 'layout' | 'paint' | null = null
  let frame = 0
  let queued = false

  /** What the pointer is on, and what the application lit by name or number. */
  let hovered: Mark | null = null
  let highlighted: Datum | null = null
  /** Which of the two came last, and so is shown: a pointer may rest on the chart while the arrow keys walk it. */
  let pointerLeads = true
  /** What was pointed at went with the last layout, or has another number, and nobody has been told. */
  let moved = false
  let last = [-1, -1]
  let pressed: { x: number; y: number; id: number; panning: boolean; pointerType?: string } | null = null
  /** The fingers on the plot: two of them pinch a map. */
  const fingers = new Map<number, readonly [x: number, y: number]>()

  // --------------------------------------------------------------- drawing ---

  const seriesInputs = (): SeriesInput[] =>
    list(options.series).map((option, index) => ({
      index,
      name: option.name === undefined || option.name === null ? '' : String(option.name),
      option,
      data: list<unknown>(data[index] ?? option.data),
    }))

  const layout = () => {
    if (!scene || width <= 0 || height <= 0) return
    const marks: Mark[] = []
    const inputs = seriesInputs()
    const visible = inputs.filter((series) => !hiddenSeries.has(series.index))
    const text = at(options, 'textStyle')
    const stage: { -readonly [Key in keyof Stage]: Stage[Key] } = {
      width,
      height,
      options,
      text: {
        fontSize: num(text.fontSize, 12),
        // `inherit` means nothing to a canvas: the font the element inherits is read instead.
        fontFamily: (text.fontFamily as string | undefined) ?? (host ? getComputedStyle(host).fontFamily : 'sans-serif'),
        color: (text.color as string | undefined) ?? '#333',
      },
      locale: locale(),
      palette: list<string>(options.color),
      hiddenNames,
      grids: [],
      ground: options.geo ? ground : undefined,
      push: (...added) => {
        for (const mark of added) if (mark) marks.push(mark)
      },
    }
    grids = options.grid ? buildGrids(stage, visible) : []
    stage.grids = grids
    stage.ground?.layout(stage)
    // What the map answers itself, the browser must leave alone: it would scroll the page and cancel the gesture.
    if (host && stage.ground) host.style.touchAction = stage.ground.roams.zoom ? 'none' : stage.ground.roams.pan ? 'pinch-zoom' : ''
    // Behind the series, whether or not one is shown.
    if (inputs[0]) modules.backdrop?.(inputs[0], stage)
    layouts = []
    for (const series of visible) {
      const laid = modules[String(series.option.type)]?.(series, stage)
      layouts[series.index] = laid
      laid?.finish?.()
      marks.push(...markLines(series, stage))
    }
    scene.marks = marks
    if (hovered?.datum) {
      const { datum } = hovered
      const same = scene.of(datumKey(datum))[0]
      // By its name too, where it has one: the marks may be numbered afresh.
      hovered =
        same?.datum?.name === datum.name
          ? (same ?? null)
          : (scene.marks.find(
              ({ datum: other }) =>
                datum.name &&
                other?.name === datum.name &&
                other.component === datum.component &&
                other.seriesIndex === datum.seriesIndex &&
                other.dataType === datum.dataType,
            ) ?? null)
      // Its row went, or its series was hidden: nothing is pointed at until the pointer moves again.
      moved = !hovered?.datum || datumKey(hovered.datum) !== datumKey(datum)
    }
    // Numbered afresh, perhaps: the name says which one it was. Without a name, its number has to do.
    if (highlighted) highlighted = lookUp(highlighted.seriesIndex, highlighted.dataType, highlighted.name || undefined, highlighted.dataIndex)
    refocus()
  }

  /** The datum drawn under a name, or a number when there is no name. */
  const lookUp = (seriesIndex: number, dataType: string | undefined, name: string | undefined, dataIndex: number): Datum | null =>
    scene?.marks.find(
      ({ datum }) =>
        datum?.component === 'series' &&
        datum.seriesIndex === seriesIndex &&
        (dataType === undefined || datum.dataType === dataType) &&
        (name === undefined ? datum.dataIndex === dataIndex : datum.name === name),
    )?.datum ?? null

  const refocus = () => {
    if (!scene) return
    const datum = pointerLeads ? (hovered?.datum ?? highlighted) : (highlighted ?? hovered?.datum)
    if (!datum) {
      scene.focus = null
      return
    }
    const related = datum.component === 'series' ? layouts[datum.seriesIndex]?.related?.(datum) : null
    const key = datumKey(datum)
    scene.focus = { lit: new Set([key]), kept: related ? new Set([key, ...related]) : null }
  }

  /** Runs whatever is due. `paint: false` stops after the layout, for a caller that only reads the geometry. */
  const settle = (paint = true) => {
    if (!scene || !due) return
    if (due === 'layout') {
      // Before, not after: a label may ask for the geometry while it is being laid out.
      due = 'paint'
      layout()
    }
    if (!paint) return
    due = null
    cancelAnimationFrame(frame)
    frame = 0
    scene.paint()
    events?.draw?.()
    // Last: a listener may well ask for the next change.
    if (moved) report()
  }

  const invalidate = (what: 'layout' | 'paint', onFrame = lazy) => {
    if (due !== 'layout') due = what
    if (onFrame) {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0
          settle()
        })
    } else if (!queued) {
      queued = true
      queueMicrotask(() => {
        queued = false
        settle()
      })
    }
  }

  // --------------------------------------------------------------- pointer ---

  const place = (event: MouseEvent): [number, number] => {
    const box = host?.getBoundingClientRect()
    if (!box || !box.width || !box.height) return [-1, -1]
    // The chart may sit in a scaled ancestor: the box is what is on screen, `width` what was drawn.
    return [((event.clientX - box.left) * width) / box.width, ((event.clientY - box.top) * height) / box.height]
  }

  const point = (mark: Mark | null, x: number, y: number) => {
    const before = hovered?.datum ? datumKey(hovered.datum) : ''
    const after = mark?.datum ? datumKey(mark.datum) : ''
    hovered = mark
    last = [x, y]
    if (host) host.style.cursor = mark ? (mark.cursor ?? 'pointer') : ground?.roams.pan ? 'grab' : ''
    if (before === after) return
    pointerLeads = true
    const old = scene?.focus ?? null
    refocus()
    if (scene && (scene.shows(old) || scene.shows(scene.focus))) invalidate('paint', true)
    report()
  }

  const report = () => {
    moved = false
    if (hovered?.datum) {
      const { dataIndex, seriesIndex, name, component, dataType } = hovered.datum
      events?.hover({ index: dataIndex, seriesIndex, px: last[0], py: last[1], name, component, dataType })
    } else events?.hover(null)
  }

  /** The mark at a point; for a finger, which hides what it points at, also the nearest one around it. */
  const find = (x: number, y: number, event: { pointerType?: string }): Mark | null => {
    settle(false)
    const straight = scene?.hit(x, y) ?? null
    if (straight || event.pointerType !== 'touch') return straight
    for (const reach of TOUCH_REACH)
      for (let step = 0; step < 8; step += 1) {
        const near = scene?.hit(x + Math.cos((step * Math.PI) / 4) * reach, y + Math.sin((step * Math.PI) / 4) * reach)
        if (near) return near
      }
    return null
  }

  const probe = (x: number, y: number, event: PointerEvent) => point(find(x, y, event), x, y)

  const roam = (payload: Options) => {
    if (!ground?.roam(payload)) return
    invalidate('layout', true)
    events?.viewChange?.({ zoom: ground.zoom })
  }

  /** Two fingers spread the map between them, and carry it along. `true` when the event was theirs. */
  const pinch = (event: PointerEvent, x: number, y: number): boolean => {
    if (!fingers.has(event.pointerId)) return false
    const before = [...fingers.values()]
    fingers.set(event.pointerId, [x, y])
    if (before.length < 2 || !ground?.roams.zoom) return false
    const after = [...fingers.values()]
    const apart = ([a, b]: typeof after) => Math.hypot(a[0] - b[0], a[1] - b[1])
    const between = ([a, b]: typeof after) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const [[fromX, fromY], [toX, toY]] = [between(before), between(after)]
    if (ground.roams.pan) roam({ dx: toX - fromX, dy: toY - fromY })
    if (apart(before) > 0 && apart(after) > 0) roam({ zoom: apart(after) / apart(before), originX: toX, originY: toY })
    return true
  }

  const listen = (element: HTMLElement) => {
    const { signal } = listening
    element.addEventListener(
      'pointermove',
      (event) => {
        const [x, y] = place(event)
        // Let go outside the chart, or after a drag that ended in no click.
        if (event.buttons === 0) pressed = null
        if (pinch(event, x, y)) return
        // Of two fingers on a map that does not zoom, one carries it.
        if (pressed && pressed.id !== event.pointerId) return
        if (pressed && ground?.roams.pan) {
          const [dx, dy] = [x - pressed.x, y - pressed.y]
          if (pressed.panning || Math.hypot(dx, dy) > CLICK_SLOP) {
            if (!pressed.panning) element.setPointerCapture?.(pressed.id)
            pressed = { ...pressed, x, y, panning: true }
            roam({ dx, dy })
            return
          }
        }
        probe(x, y, event)
      },
      { signal },
    )
    element.addEventListener(
      'pointerdown',
      (event) => {
        const [x, y] = place(event)
        if (event.pointerType === 'touch') {
          if (event.isPrimary) fingers.clear()
          fingers.set(event.pointerId, [x, y])
        }
        // A second finger is no click, whichever is lifted first.
        pressed = event.button === 0 ? { x, y, id: event.pointerId, panning: fingers.size > 1, pointerType: event.pointerType } : null
        // A finger lands without having moved there first.
        if (event.pointerType !== 'mouse' && fingers.size < 2) probe(x, y, event)
      },
      { signal },
    )
    element.addEventListener(
      'click',
      (event) => {
        const start = pressed
        pressed = null
        const [x, y] = place(event)
        if (start && (start.panning || Math.hypot(x - start.x, y - start.y) > CLICK_SLOP)) return
        // Some browsers send a click without the kind of pointer it came from.
        const datum = find(x, y, start ?? {})?.datum
        if (datum)
          events?.click({ index: datum.dataIndex, seriesIndex: datum.seriesIndex, name: datum.name, component: datum.component, dataType: datum.dataType })
      },
      { signal },
    )
    const lift = (event: PointerEvent) => {
      if (!fingers.delete(event.pointerId) || !pressed) return
      // The finger that stays carries the map on from where it is.
      const [stays] = fingers
      if (stays) pressed = { x: stays[1][0], y: stays[1][1], id: stays[0], panning: true }
    }
    const out = (event: PointerEvent) => {
      lift(event)
      // A finger leaves as soon as it is lifted: what it tapped stays described, until the next tap.
      if (event.type === 'pointerleave' && event.pointerType === 'touch') return
      pressed = null
      point(null, -1, -1)
    }
    element.addEventListener('pointerup', lift, { signal })
    element.addEventListener('pointerleave', out, { signal })
    element.addEventListener('pointercancel', out, { signal })
    if (ground)
      element.addEventListener(
        'wheel',
        (event) => {
          // Sideways, on a trackpad, is not a zoom.
          if (!ground.roams.zoom || event.deltaY === 0) return
          event.preventDefault()
          const [x, y] = place(event)
          roam({ zoom: event.deltaY < 0 ? 1.1 : 1 / 1.1, originX: x, originY: y })
        },
        { signal, passive: false },
      )
  }

  // --------------------------------------------------------------- adapter ---

  const firstGrid = (): Grid | undefined => {
    settle(false)
    return grids[0]
  }

  const adapter: GraphAdapter = {
    engine: 'native',

    async create(container, initial, rowsOfSeries, handlers) {
      host = container
      events = handlers
      options = initial
      data = rowsOfSeries
      scene = new Scene(renderer)
      ;[width, height] = [container.clientWidth, container.clientHeight]
      scene.resize(width, height)
      container.append(scene.surface.element)
      listen(container)
      // A web font that arrives after the first drawing changes every width measured before it.
      pageFonts()?.addEventListener?.(
        'loadingdone',
        () => {
          forgetWidths()
          invalidate('layout', true)
        },
        { signal: listening.signal },
      )
      // Now, not on the next frame: the chart says it is ready once this returns.
      due = 'layout'
      settle()
    },

    setData(next) {
      data = next
      invalidate('layout')
    },

    setOptions(next, mode) {
      options = mode === 'replace' ? next : mergeOptions(options, next)
      if (at(next, 'geo').zoom !== undefined) ground?.reset()
      // Data that rides on the options is the newer one.
      list(next.series).forEach((series, index) => {
        if (series.data !== undefined) data = data.map((one, at) => (at === index ? series.data : one))
      })
      invalidate('layout')
    },

    setSeriesVisibility(index, visible) {
      if (visible ? !hiddenSeries.delete(index) : hiddenSeries.has(index)) return
      if (!visible) hiddenSeries.add(index)
      invalidate('layout')
    },

    setDatumVisibility(name, visible) {
      if (visible) hiddenNames.delete(name)
      else hiddenNames.add(name)
      invalidate('layout')
    },

    redraw: () => invalidate('layout'),

    resize(nextWidth, nextHeight) {
      if (nextWidth <= 0 || nextHeight <= 0) return
      // Whole pixels, as `clientWidth` gives them: a resized plot is then the plot a new one would be.
      ;[width, height] = [Math.round(nextWidth), Math.round(nextHeight)]
      scene?.resize(width, height)
      // Resizing empties a canvas: drawn again in the same frame, or the plot would blink.
      due = 'layout'
      settle()
    },

    dispatchAction(payload) {
      const action = payload as Options
      settle(false)
      if (action.type === 'geoRoam') {
        roam(action)
        return
      }
      if (action.type === 'downplay') highlighted = null
      else if (action.type === 'highlight') {
        pointerLeads = false
        const name = action.name === undefined ? undefined : String(action.name)
        highlighted = lookUp(num(action.seriesIndex, 0), action.dataType as string | undefined, name, num(action.dataIndex, -1))
      } else return
      refocus()
      invalidate('paint', true)
    },

    convertToPixel(finder, value) {
      settle(false)
      if ((finder as Options).geoIndex !== undefined) return ground?.toPixel(value as number[]) ?? null
      const grid = grids[num((finder as Options).gridIndex, 0)]
      if (!grid || !Array.isArray(value)) return null
      const pixel: [number, number] = [grid.x.toPixel(grid.x.read(value[0])), grid.y.toPixel(grid.y.read(value[1]))]
      return pixel.every(Number.isFinite) ? pixel : null
    },

    xGeometry(values) {
      const grid = firstGrid()
      if (!grid) return null
      const { x, y, width: across, height: down } = grid.plot
      return {
        plot: { left: x, top: y, width: across, height: down },
        horizontal: true,
        offsets: values.map((value) => {
          const pixel = grid.x.toPixel(value)
          return Number.isFinite(pixel) ? pixel - x : null
        }),
      }
    },

    leave: () => point(null, -1, -1),

    flush: () => settle(),

    valueAt(px, py) {
      const grid = firstGrid()
      if (!grid) return null
      const [x, y] = [grid.x.toValue(px), grid.y.toValue(py)]
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
    },

    pixelAt(x, y) {
      const grid = firstGrid()
      if (!grid) return null
      // Zero and below are off a log axis, further than any of its values: that is the edge of the plot.
      const px = grid.x.type === 'log' && x <= 0 ? grid.plot.x : grid.x.toPixel(x)
      const py = grid.y.type === 'log' && y <= 0 ? grid.plot.y + grid.plot.height : grid.y.toPixel(y)
      return Number.isFinite(px) && Number.isFinite(py) ? { x: px, y: py } : null
    },

    itemsWithin({ left, right, top, bottom }) {
      const from = adapter.valueAt?.(left, bottom)
      const to = adapter.valueAt?.(right, top)
      if (!from || !to) return []
      const [x, x2, y, y2] = [Math.min(from.x, to.x), Math.max(from.x, to.x), Math.min(from.y, to.y), Math.max(from.y, to.y)]
      const found: { index: number; seriesIndex: number }[] = []
      for (const series of seriesInputs()) {
        if (hiddenSeries.has(series.index)) continue
        const across = gridOf(series, { grids, options })?.x
        const candles = series.option.type === 'candlestick'
        series.data.forEach((item, index) => {
          const point = item as unknown[]
          if (!Array.isArray(point)) return
          if (candles) {
            const [low, high] = [amount(point[2]), amount(point[3])]
            if (index + CANDLE_REACH >= x && index - CANDLE_REACH <= x2 && high >= y && low <= y2) found.push({ index, seriesIndex: series.index })
            return
          }
          const px = across ? across.read(point[0]) : amount(point[0])
          const py = amount(point[1])
          if (px >= x && px <= x2 && py >= y && py <= y2) found.push({ index, seriesIndex: series.index })
        })
      }
      return found
    },

    itemLayout(seriesIndex, dataIndex) {
      settle(false)
      return layouts[seriesIndex]?.box?.(dataIndex) ?? null
    },

    destroy() {
      listening.abort()
      cancelAnimationFrame(frame)
      frame = 0
      scene?.surface.element.remove()
      scene = undefined
      events = undefined
      host = undefined
      due = null
    },
  }

  return adapter
}
