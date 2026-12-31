/** Cartesian grids: scales, ticks, and the axes drawn around a plot. */
import { niceStep } from './scale.js'
import { clean, multiple, stepsIn, ticks } from './ticks.js'
import { linePath, type Mark } from './scene.js'
import { amount, at, labelStyle, list, num, overlaps, type Box, type Options, type SeriesInput, type Stage } from './stage.js'
import { layoutText, textMark, type TextBox, type TextStyle } from './text.js'

type AxisType = 'value' | 'category' | 'time' | 'log'

export interface Axis {
  readonly type: AxisType
  readonly horizontal: boolean
  readonly min: number
  readonly max: number
  /** The names along a category axis, by number. */
  readonly categories: readonly string[]
  /** The pixels one category takes, or one unit of a value axis. */
  readonly band: number
  toPixel(value: number): number
  /** A value out of the data as a place on the axis: on a category axis, the number of the category it names. */
  read(value: unknown): number
  /** The value under a pixel; on a category axis, between two of them too. */
  toValue(pixel: number): number
}

export interface Grid {
  readonly plot: Box
  readonly x: Axis
  readonly y: Axis
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** The steps a clock and a calendar are cut in; a month and a year are counted, not measured. */
const TIME_STEPS: [unit: 'ms' | 'hour' | 'day' | 'month' | 'year', count: number, span: number][] = [
  ...[1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 15_000, 30_000].map((ms): ['ms', number, number] => ['ms', ms, ms]),
  ...[1, 2, 5, 10, 15, 30].map((minutes): ['ms', number, number] => ['ms', minutes * MINUTE, minutes * MINUTE]),
  ...[1, 2, 3, 6, 12].map((hours): ['hour', number, number] => ['hour', hours, hours * HOUR]),
  ...[1, 2, 4, 7, 14].map((days): ['day', number, number] => ['day', days, days * DAY]),
  ...[1, 2, 3, 6].map((months): ['month', number, number] => ['month', months, months * 30.4 * DAY]),
  ...[1, 2, 5, 10, 20, 50, 100].map((years): ['year', number, number] => ['year', years, years * 365.25 * DAY]),
]

/** The moment a clock and a calendar show these at, here or in UTC, and what they show at a moment: year, month, day and hour. */
const momentOf = (utc: boolean, year: number, month: number, day = 1, hour = 0) =>
  utc ? new Date(Date.UTC(year, month, day, hour)) : new Date(year, month, day, hour)
const partsOf = (utc: boolean, date: Date): [year: number, month: number, day: number, hour: number] =>
  utc
    ? [date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours()]
    : [date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]

/** Midnights, first of months and round hours inside a range, about `count` of them: local ones, or those of UTC. */
function timeTicks(min: number, max: number, count: number, utc: boolean): { values: number[]; span: number } {
  // Those of UTC are of days, which have no hours.
  const wanted = Math.max((max - min) / count, utc ? DAY : 0)
  const [unit, step, span] = TIME_STEPS.find((candidate) => candidate[2] >= wanted) ?? TIME_STEPS[TIME_STEPS.length - 1]
  const values: number[] = []
  const [startYear, startMonth, startDay, startHour] = partsOf(utc, new Date(min))
  const push = (date: Date) => {
    if (date.getTime() >= min && date.getTime() <= max) values.push(date.getTime())
    return date.getTime() <= max && values.length < 200
  }
  if (unit === 'year') {
    const first = Math.floor(startYear / step) * step
    for (let index = 0; push(momentOf(utc, first + index * step, 0)); index += 1);
  } else if (unit === 'month') {
    const first = Math.floor(startMonth / step) * step
    for (let index = 0; push(momentOf(utc, startYear, first + index * step)); index += 1);
  } else if (unit === 'day') {
    // Counted from the first of each month, so the same days are marked whatever the range.
    for (let past = 0, ok = true; ok; past += 1) {
      const day = momentOf(utc, startYear, startMonth, startDay + past)
      const [, , date] = partsOf(utc, day)
      if ((date - 1) % step === 0 && (step === 1 || date <= 29)) ok = push(day)
      else ok = day.getTime() <= max
    }
  } else if (unit === 'hour') {
    // By the clock on the wall: six hours are 0, 6, 12 and 18 in every time zone, on both sides of a change to summer time.
    const first = Math.floor(startHour / step) * step
    for (let index = 0, before = NaN, ok = true; ok; index += 1) {
      const hour = momentOf(utc, startYear, startMonth, startDay, first + index * step)
      // The hour a change skips is the next one.
      if (hour.getTime() !== before) ok = push(hour)
      before = hour.getTime()
    }
  } else {
    const midnight = momentOf(utc, startYear, startMonth, startDay).getTime()
    for (let time = midnight + Math.floor((min - midnight) / step) * step; push(new Date(time)); time += step);
  }
  return { values, span }
}

const dateFormats = new Map<string, Intl.DateTimeFormat>()

/** The part of a date that changes from one tick to the next: the time within a day, down to the millisecond, the day, the month, the year. */
function timeLabel(value: number, span: number, locale: string | undefined, utc: boolean): string {
  const date = new Date(value)
  const [year, month, day] = partsOf(utc, date)
  const midnight = momentOf(utc, year, month, day).getTime() === value
  const options: Intl.DateTimeFormatOptions & { fractionalSecondDigits?: 1 | 2 | 3 } =
    span >= 365 * DAY || (midnight && month === 0 && day === 1)
      ? { year: 'numeric' }
      : span >= 28 * DAY
        ? { month: 'short' }
        : midnight
          ? { month: 'short', day: 'numeric' }
          : span >= MINUTE
            ? { hour: '2-digit', minute: '2-digit' }
            : span >= 1000
              ? { hour: '2-digit', minute: '2-digit', second: '2-digit' }
              : { minute: '2-digit', second: '2-digit', fractionalSecondDigits: span >= 100 ? 1 : span >= 10 ? 2 : 3 }
  if (utc) options.timeZone = 'UTC'
  const key = `${locale ?? ''}${JSON.stringify(options)}`
  let format = dateFormats.get(key)
  if (!format) dateFormats.set(key, (format = new Intl.DateTimeFormat(locale, options)))
  return format.format(date)
}

interface Tick {
  value: number
  label: string
}

/** One axis before it has a place: its domain and ticks, then a mapping once {@link place} is called. */
class AxisScale implements Axis {
  readonly type: AxisType
  categories: string[] = []
  min = 0
  max = 1
  #from = 0
  #to = 1
  #ticks: Tick[] = []
  #numbers?: Map<string, number>
  readonly #banded: boolean

  constructor(
    readonly horizontal: boolean,
    readonly option: Options,
    extent: [number, number],
    named: readonly string[],
    readonly locale?: string,
    readonly utc = false,
  ) {
    this.type = (option.type as AxisType) ?? 'value'
    this.#banded = option.boundaryGap !== false
    if (this.type === 'category') {
      this.categories = [...named]
      this.min = this.#banded ? -0.5 : 0
      this.max = this.#banded ? this.categories.length - 0.5 : Math.max(1, this.categories.length - 1)
      this.#ticks = this.categories.map((label, value) => ({ value, label }))
    } else this.#settle(extent)
  }

  #settle([low, high]: [number, number]): void {
    const { option } = this
    const bound = (value: unknown) => {
      const found = typeof value === 'function' ? (value as (extent: { min: number; max: number }) => unknown)({ min: low, max: high }) : value
      return found === undefined || found === null ? undefined : num(amount(found), NaN)
    }
    if (low > high) [low, high] = this.type === 'log' ? [1, 10] : [0, 1]
    const [fixedLow, fixedHigh] = [bound(option.min), bound(option.max)].map((value) => (Number.isNaN(value) ? undefined : value))
    if (this.type === 'value' && option.scale !== true) [low, high] = [Math.min(0, low), Math.max(0, high)]
    ;[low, high] = [fixedLow ?? low, fixedHigh ?? high]
    const format = at(option, 'axisLabel').formatter as ((value: number, index?: number) => string) | undefined
    const labelled = (values: number[], write: (value: number) => string) =>
      values.map((value, index) => ({ value, label: format ? String(format(value, index)) : write(value) }))
    if (this.type === 'log') {
      const [from, to] = [Math.log10(Math.max(low, Number.MIN_VALUE)), Math.log10(Math.max(high, Number.MIN_VALUE))]
      const [first, last] = [Math.floor(clean(from)), Math.ceil(clean(to))]
      this.min = fixedLow ?? 10 ** first
      this.max = fixedHigh ?? 10 ** Math.max(first + 1, last)
      const step = Math.max(1, Math.ceil((last - first) / 8))
      const powers: number[] = []
      for (let power = first; power <= last; power += step) powers.push(clean(10 ** power))
      let within = powers.filter((value) => value >= this.min * 0.999999 && value <= this.max * 1.000001)
      // Less than two powers in view: their halves and fifths say more than one lonely line.
      if (within.length < 2) within = powers.flatMap((value) => [value, value * 2, value * 5]).filter((value) => value >= this.min && value <= this.max)
      this.#ticks = labelled(within, String)
      return
    }
    if (low === high) {
      if (low === 0 && this.type !== 'time') high = 1
      else {
        // One date alone has a day on either side of it.
        const room = this.type === 'time' ? DAY : Math.abs(low) / 2
        ;[low, high] = [fixedLow ?? low - room, fixedHigh ?? high + room]
      }
    }
    if (this.type === 'time') {
      ;[this.min, this.max] = [low, high]
      const { values, span } = timeTicks(low, high, num(option.splitNumber, 6), this.utc)
      this.#ticks = labelled(values, (value) => timeLabel(value, span, this.locale, this.utc))
      return
    }
    const step = num(option.interval, niceStep(high - low, num(option.splitNumber, 5)))
    this.min = fixedLow ?? multiple(stepsIn(low, step, Math.floor), step)
    this.max = fixedHigh ?? multiple(stepsIn(high, step, Math.ceil), step)
    this.#ticks = labelled(ticks(this.min, this.max, step), String)
  }

  /** Puts the axis on the pixels from `start` to `end`. */
  place(start: number, end: number): void {
    ;[this.#from, this.#to] = this.option.inverse ? [end, start] : [start, end]
  }

  #share(value: number): number {
    if (this.type === 'log') return (Math.log10(value) - Math.log10(this.min)) / (Math.log10(this.max) - Math.log10(this.min))
    return (value - this.min) / (this.max - this.min)
  }

  toPixel(value: number): number {
    return this.#from + (this.#to - this.#from) * this.#share(value)
  }

  read(value: unknown): number {
    if (this.type !== 'category' || (typeof value === 'number' && !this.collected)) return amount(value)
    this.#numbers ??= new Map(this.categories.map((name, index) => [name, index]))
    return this.#numbers.get(String(value)) ?? NaN
  }

  /** Whether the names came from the data, where a number (a year) is a name too, and not from the options. */
  get collected(): boolean {
    return this.option.data === undefined
  }

  toValue(pixel: number): number {
    const share = (pixel - this.#from) / (this.#to - this.#from)
    if (this.type === 'log') return 10 ** (Math.log10(this.min) + share * (Math.log10(this.max) - Math.log10(this.min)))
    return this.min + share * (this.max - this.min)
  }

  get band(): number {
    return Math.abs(this.#to - this.#from) / (this.max - this.min)
  }

  get ticks(): readonly Tick[] {
    return this.#ticks
  }

  /** Where the lines between categories go: at the edges of the bands. */
  get edges(): number[] {
    if (this.type !== 'category' || !this.#banded) return this.#ticks.map((tick) => tick.value)
    return Array.from({ length: this.categories.length + 1 }, (_, index) => index - 0.5)
  }
}

// --------------------------------------------------------------------- extents ---

/** The columns of a row a series measures along one axis. */
function columnsOf(series: SeriesInput, axis: 'x' | 'y', other: Options, own: Options): number[] | 'index' | 'value' {
  const encode = at(series.option, 'encode')[axis]
  if (encode !== undefined) return list<number>(encode)
  if (series.option.type === 'candlestick') return axis === 'x' ? 'index' : [0, 1, 2, 3]
  // A bar's data is a plain list of values: they run along the value axis, against a category axis.
  if (series.option.type === 'bar') return own.type === 'category' ? 'index' : other.type === 'category' ? 'value' : [axis === 'x' ? 0 : 1]
  return [axis === 'x' ? 0 : 1]
}

const valueOf = (item: unknown): unknown => (typeof item === 'object' && item !== null && !Array.isArray(item) ? (item as Options).value : item)

function measure(series: readonly SeriesInput[], axis: 'x' | 'y', own: Options, other: Options): { extent: [number, number]; names: string[] } {
  const extent: [number, number] = [Infinity, -Infinity]
  const names = list<unknown>(own.data).map(String)
  const known = new Set(names)
  const log = own.type === 'log'
  const take = (value: unknown) => {
    if (own.type === 'category') {
      const name = typeof value === 'string' || own.data === undefined ? String(value ?? '') : ''
      if (name && !known.has(name)) {
        known.add(name)
        names.push(name)
      }
      return
    }
    const number = amount(value)
    if (!Number.isFinite(number) || (log && number <= 0)) return
    if (number < extent[0]) extent[0] = number
    if (number > extent[1]) extent[1] = number
  }
  for (const one of series) {
    const columns = columnsOf(one, axis, other, own)
    if (columns === 'index') continue
    for (const item of one.data) {
      const value = valueOf(item)
      if (columns === 'value') take(value)
      else if (Array.isArray(value)) for (const column of columns) take(value[column])
    }
  }
  return { extent, names }
}

// ----------------------------------------------------------------------- build ---

const LABEL_MARGIN = 8
const TICK = 5
/** Up to this many names along an axis, each is measured to choose the ones drawn. */
const MANY = 500

interface Label {
  text: TextStyle
  box: TextBox
  turn?: Mark['turn']
}

/** Half a line width off whole pixels, so a hairline fills one row of them. */
const crisp = (value: number, width: number): number => {
  const ratio = globalThis.devicePixelRatio || 1
  const thick = Math.max(1, Math.round(width * ratio))
  return (Math.round(value * ratio) + (thick % 2 ? 0.5 : 0)) / ratio
}

/** The box around a label turned by `angle`. */
function turned(box: TextBox, turn: NonNullable<Mark['turn']>): TextBox {
  const [cos, sin] = [Math.cos(turn.angle), Math.sin(turn.angle)]
  const corners = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ].map(([x, y]) => [turn.x + (x - turn.x) * cos - (y - turn.y) * sin, turn.y + (x - turn.x) * sin + (y - turn.y) * cos])
  const [xs, ys] = [corners.map((corner) => corner[0]), corners.map((corner) => corner[1])]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

class GridBuilder {
  plot: Box
  readonly x: AxisScale
  readonly y: AxisScale
  readonly #stage: Stage

  constructor(stage: Stage, option: Options, x: Options, y: Options, series: readonly SeriesInput[]) {
    this.#stage = stage
    const { width, height } = stage
    const side = (name: string, whole: number) => {
      const value = option[name]
      return typeof value === 'string' && value.endsWith('%') ? (parseFloat(value) / 100) * whole : num(value, 0)
    }
    const [left, top] = [side('left', width), side('top', height)]
    this.plot = {
      x: left,
      y: top,
      width: Math.max(1, option.width === undefined ? width - left - side('right', width) : side('width', width)),
      height: Math.max(1, option.height === undefined ? height - top - side('bottom', height) : side('height', height)),
    }
    const [across, up] = [measure(series, 'x', x, y), measure(series, 'y', y, x)]
    this.x = new AxisScale(true, x, across.extent, across.names, stage.locale, Boolean(stage.options.useUTC))
    this.y = new AxisScale(false, y, up.extent, up.names, stage.locale, Boolean(stage.options.useUTC))
    this.#place()
    this.#contain()
  }

  #place(): void {
    this.x.place(this.plot.x, this.plot.x + this.plot.width)
    this.y.place(this.plot.y + this.plot.height, this.plot.y)
  }

  /** Labels and names that would leave the picture push the plot in instead, by a quarter of it at most. */
  #contain(): void {
    const { width, height } = this.#stage
    const { plot } = this
    const over = { left: 0, top: 0, right: 0, bottom: 0 }
    for (const { box } of [...this.#labels(this.x), ...this.#labels(this.y), ...this.#names()]) {
      over.left = Math.max(over.left, -box.x)
      over.top = Math.max(over.top, -box.y)
      over.right = Math.max(over.right, box.x + box.width - width)
      over.bottom = Math.max(over.bottom, box.y + box.height - height)
    }
    const [across, down] = [plot.width / 4, plot.height / 4]
    const [left, right, top, bottom] = [Math.min(over.left, across), Math.min(over.right, across), Math.min(over.top, down), Math.min(over.bottom, down)]
    if (left + right + top + bottom === 0) return
    this.plot = { x: plot.x + left, y: plot.y + top, width: plot.width - left - right, height: plot.height - top - bottom }
    this.#place()
  }

  #labels(axis: AxisScale): Label[] {
    const option = at(axis.option, 'axisLabel')
    if (axis.option.show === false || option.show === false) return []
    const { plot } = this
    const far = axis.option.position === (axis.horizontal ? 'top' : 'right')
    const margin = num(option.margin, LABEL_MARGIN)
    const rotate = num(option.rotate, 0)
    const lay = (tick: Tick): Label | null => {
      if (!tick.label) return null
      const place = axis.toPixel(tick.value)
      const [low, high] = axis.horizontal ? [plot.x, plot.x + plot.width] : [plot.y, plot.y + plot.height]
      if (place < low - 0.5 || place > high + 0.5) return null
      const style: TextStyle = {
        ...labelStyle(option),
        text: tick.label,
        x: axis.horizontal ? place : far ? plot.x + plot.width + margin : plot.x - margin,
        y: axis.horizontal ? (far ? plot.y - margin : plot.y + plot.height + margin) : place,
        align: (option.align as TextStyle['align']) ?? (axis.horizontal ? (rotate ? 'right' : 'center') : far ? 'left' : 'right'),
        verticalAlign: axis.horizontal ? (rotate ? 'middle' : far ? 'bottom' : 'top') : 'middle',
      }
      const laid = layoutText(style, this.#stage.text)
      if (!laid) return null
      const turn = rotate ? { angle: (-rotate * Math.PI) / 180, x: style.x ?? 0, y: style.y ?? 0 } : undefined
      return { text: style, turn, box: turn ? turned(laid.box, turn) : laid.box }
    }
    const every = (step: number): Label[] => axis.ticks.flatMap((tick, index) => (index % step === 0 ? (lay(tick) ?? []) : []))
    if (option.interval === 0 && !option.hideOverlap) return every(1)
    if (axis.type !== 'category') return uncrowd(every(1))
    const count = axis.ticks.length
    if (count <= MANY) return thin(every(1))
    // Too many names to measure on every update: some of them say how far apart the ones drawn have to be.
    const sizes = every(Math.ceil(count / 100)).map(({ box }) => (axis.horizontal ? box.width + 8 : box.height + 2))
    return thin(every(Math.max(1, Math.ceil(Math.max(0, ...sizes) / axis.band))))
  }

  /** The axis titles. */
  #names(): Label[] {
    const names: Label[] = []
    const { plot } = this
    for (const axis of [this.x, this.y]) {
      const { option } = axis
      const name = option.name as string | undefined
      if (!name || option.show === false) continue
      const gap = num(option.nameGap, 15)
      const own = at(option, 'nameTextStyle')
      const padding = list<number>(own.padding)
      const centred = option.nameLocation === 'middle' || option.nameLocation === 'center'
      const style: TextStyle = axis.horizontal
        ? centred
          ? { align: 'center', verticalAlign: 'top', ...own, x: plot.x + plot.width / 2, y: plot.y + plot.height + gap }
          : { align: 'left', verticalAlign: 'middle', ...own, x: plot.x + plot.width + gap, y: plot.y + plot.height }
        : centred
          ? { align: 'center', verticalAlign: 'bottom', ...own, x: plot.x - gap, y: plot.y + plot.height / 2 }
          : { align: 'center', verticalAlign: 'bottom', ...own, x: plot.x - (padding[1] ?? 0), y: plot.y - gap }
      style.text = name
      const laid = layoutText(style, this.#stage.text)
      if (!laid) continue
      const turn = !axis.horizontal && centred ? { angle: -Math.PI / 2, x: style.x ?? 0, y: style.y ?? 0 } : undefined
      names.push({ text: style, turn, box: turn ? turned(laid.box, turn) : laid.box })
    }
    return names
  }

  draw(): void {
    const { plot } = this
    const stage = this.#stage
    for (const [axis, other] of [
      [this.x, this.y],
      [this.y, this.x],
    ]) {
      const { option, horizontal } = axis
      if (option.show === false) continue
      const line = (vertical: boolean, from: number, [start, end]: [number, number], z2: number, style: Options) => {
        const width = num(style.width, 1)
        if (width <= 0) return
        const place = crisp(from, width)
        const points = vertical
          ? [
              [place, start],
              [place, end],
            ]
          : [
              [start, place],
              [end, place],
            ]
        stage.push({ path: linePath(points), style: { stroke: (style.color as string) ?? '#e0e0e0', lineWidth: width }, z: 0, z2, silent: true })
      }
      const [low, high] = horizontal ? [plot.x, plot.x + plot.width] : [plot.y, plot.y + plot.height]
      // The axis line rests on the other axis' zero when that is in view.
      const edge = horizontal ? (option.position === 'top' ? plot.y : plot.y + plot.height) : option.position === 'right' ? plot.x + plot.width : plot.x
      const numeric = other.type === 'value'
      const rest = numeric && other.min < 0 && other.max > 0 ? other.toPixel(0) : edge
      const split = at(option, 'splitLine')
      if (split.show ?? (axis.type === 'value' || axis.type === 'log')) {
        const across: [number, number] = horizontal ? [plot.y, plot.y + plot.height] : [plot.x, plot.x + plot.width]
        const values = axis.type === 'category' ? axis.edges : axis.ticks.map((tick) => tick.value)
        for (const value of values) {
          const place = axis.toPixel(value)
          if (place >= low - 0.5 && place <= high + 0.5) line(horizontal, place, across, 0, at(split, 'lineStyle'))
        }
      }
      // An axis line, and its ticks, against another number axis; beside categories the split lines are enough.
      const auto = axis.type === 'category' || axis.type === 'time' || other.type === 'value' || other.type === 'log'
      const axisLine = at(option, 'axisLine')
      if (axisLine.show ?? auto) line(!horizontal, rest, [low, high], 1, at(axisLine, 'lineStyle'))
      const axisTick = at(option, 'axisTick')
      if (axisTick.show ?? (auto && axis.type !== 'category')) {
        const style = { ...at(axisLine, 'lineStyle'), ...at(axisTick, 'lineStyle') }
        const size = num(axisTick.length, TICK)
        const values = axis.type === 'category' && !axisTick.alignWithLabel ? axis.edges : axis.ticks.map((tick) => tick.value)
        const away = horizontal ? (option.position === 'top' ? -1 : 1) : option.position === 'right' ? 1 : -1
        for (const value of values) {
          const place = axis.toPixel(value)
          if (place < low - 0.5 || place > high + 0.5) continue
          line(horizontal, place, [rest, rest + size * away], 1, style)
        }
      }
    }
    for (const { text, turn } of [...this.#labels(this.x), ...this.#labels(this.y), ...this.#names()])
      stage.push(textMark(text, stage.text, { turn, z: 0, z2: 10, silent: true }))
  }
}

/** Every second, third or fifth label, so that none touches the next and the ones kept are evenly spread. */
function thin(labels: Label[]): Label[] {
  for (let step = 1; step < labels.length; step += 1) {
    const kept = labels.filter((_, index) => index % step === 0)
    if (kept.every((label, index) => index === 0 || !overlaps(padded(kept[index - 1].box), label.box))) return kept
  }
  return labels.slice(0, 1)
}

/** Leaves out a label that would touch the one before it. */
function uncrowd(labels: Label[]): Label[] {
  const kept: Label[] = []
  for (const label of labels) if (kept.length === 0 || !overlaps(padded(kept[kept.length - 1].box), label.box)) kept.push(label)
  return kept
}

const padded = (box: Box): Box => ({ x: box.x - 4, y: box.y - 1, width: box.width + 8, height: box.height + 2 })

/** Lays out and draws the grids of a chart's options, each with the series that belong to it. */
export function buildGrids(stage: Stage, series: readonly SeriesInput[]): Grid[] {
  const { options } = stage
  const [xs, ys] = [list(options.xAxis), list(options.yAxis)]
  return list(options.grid).map((option, index) => {
    const own = (axes: Options[]) => axes.findIndex((axis) => num(axis.gridIndex, 0) === index)
    const [x, y] = [own(xs), own(ys)]
    const mine = series.filter((one) => num(one.option.xAxisIndex, 0) === x && num(one.option.yAxisIndex, 0) === y && one.option.coordinateSystem === undefined)
    const grid = new GridBuilder(stage, option, xs[x] ?? {}, ys[y] ?? {}, mine)
    grid.draw()
    return grid
  })
}

/** The grid a series is drawn in. */
export function gridOf(series: SeriesInput, stage: Pick<Stage, 'grids' | 'options'>): Grid | undefined {
  if (stage.grids.length < 2) return stage.grids[0]
  const xs = list(stage.options.xAxis)
  return stage.grids[num(xs[num(series.option.xAxisIndex, 0)]?.gridIndex, 0)]
}
