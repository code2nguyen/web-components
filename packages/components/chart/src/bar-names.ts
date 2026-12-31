/**
 * The names of a bar chart that its axis alone cannot write. Where a date has several, each has a bar of its own, at even
 * distances, over the date they share. Bars that are at no date or number are named beside the others. Few charts need either,
 * so this is loaded with the first of those.
 */
import { LocalizeController } from '@c2n/core/localize.js'
import type uPlot from 'uplot'
import { differ, type BarGroup, type NamedBands } from './bar-bands.js'
import type { BarChart } from './bar-chart.js'
import { barMessages } from './bar-messages.js'
import { bandStep } from './engines/uplot-paths.js'
import type { BarPlaces } from './bar-places.js'
import type { ChartBuildContext } from './chart-adapter.js'
import { dateTimeFormat } from './chart-format.js'
import type { ChartFrame } from './chart-types.js'

/** The start of a text that fits in `room`, with an ellipsis, cut between two characters. */
function cut(text: string, room: number, width: (text: string) => number): string {
  if (width(text) <= room) return text
  const letters = [...text].slice(0, 100)
  const short = () => `${letters.join('').trimEnd()}…`
  while (letters.length > 1 && width(short()) > room) letters.pop()
  return short()
}

/** The room between two dates, in bars, and up to how many bars there is some: more are too thin to spare it. */
const GROUP_GAP = 0.5
const GAPS_UP_TO = 100

/** Whether a date is midnight, here or in UTC while it is that day here: a day, which has no hour to tell. */
function isDay(x: number): boolean {
  const date = new Date(x)
  return date.getTime() === new Date(x).setHours(0, 0, 0, 0) || (x % 86_400_000 === 0 && date.getDate() === date.getUTCDate())
}

/** The rows of each x, in order, as the rows of each name there. */
function nameBands({ x, labels = [], unplaced }: ChartFrame, bands: number[][], several: Set<number>): NamedBands {
  const places: number[] = []
  const names: (string | undefined)[] = []
  const groups: BarGroup[] = []
  const bandOf: number[] = []
  const split: number[][] = []
  const gap = bands.reduce((count, rows) => count + new Set(rows.map((row) => labels[row])).size, 0) > GAPS_UP_TO ? 0 : GROUP_GAP
  // Rows without an x have a place for each name. Side by side, they are the bars of one that is missing.
  const joined: number[][] = []
  bands.forEach((rows, index) => {
    const held = unplaced?.[rows[0]]
    const before = joined[joined.length - 1]
    if (held !== undefined && index > 0 && unplaced?.[before[0]] === held) for (const row of rows) before.push(row)
    else joined.push([...rows])
  })
  for (const rows of joined) {
    const byName = new Map<string | undefined, number[]>()
    // A row without a name is one of the only name there is, as a point that comes later. Of several, that one may be the last left.
    const at = Number(x[rows[0]])
    if (differ(rows, labels)) several.add(at)
    const only = several.has(at) ? undefined : labels[rows.find((row) => labels[row]) ?? -1]
    for (const row of rows) {
      const name = labels[row] || only
      const same = byName.get(name)
      if (same) same.push(row)
      else byName.set(name, [row])
    }
    const from = split.length
    for (const [name, own] of byName) {
      places.push(split.length + groups.length * gap)
      for (const row of own) bandOf[row] = split.length
      names.push(name)
      split.push(own)
    }
    const middle = (places[from] + places[split.length - 1]) / 2
    groups.push({ x: at, held: unplaced?.[rows[0]], from, to: split.length, middle })
  }
  const groupOf = groups.flatMap((group) => new Array<BarGroup>(group.to - group.from).fill(group))
  const days = groups.every(({ x, held }) => held !== undefined || isDay(x))
  return { rows: split, places, names, groups, bandOf, groupOf, days }
}

/** Follows the points of `to` over those of `from`, both in order, and past the ends at the pace of the last two. */
function follow(from: number[], to: number[], pace: number): (value: number) => number {
  const last = from.length - 1
  if (last < 1) return (value) => to[0] + (value - from[0]) * pace
  return (value) => {
    let at = 0
    while (at < last - 1 && value > from[at + 1]) at += 1
    return to[at] + ((value - from[at]) * (to[at + 1] - to[at])) / (from[at + 1] - from[at])
  }
}

/** The places of the dates or numbers: the middle of each one's bars. A lone one tells no distance: `step` does. */
function barPlaces(frame: ChartFrame, { rows, places }: NamedBands, step: number): BarPlaces {
  // Bars without a date have a place each for it, though they stand under one text, and some have several.
  const bars = new Map<number, number[]>()
  rows.forEach((own, band) => {
    for (const x of new Set(own.map((row) => Number(frame.x[row])))) {
      const same = bars.get(x)
      if (same) same.push(places[band])
      else bars.set(x, [places[band]])
    }
  })
  const middleOf = (own: number[]) => (own[0] + own[own.length - 1]) / 2
  // Between two of them the way is even, so it takes those that go up together.
  const xs: number[] = []
  const middles: number[] = []
  for (const [x, own] of [...bars].sort(([a], [b]) => a - b)) {
    if (middles.length > 0 && middleOf(own) <= middles[middles.length - 1]) continue
    xs.push(x)
    middles.push(middleOf(own))
  }
  const between = follow(xs, middles, 1 / step)
  const toPlace = (x: number) => {
    const own = bars.get(x)
    return own ? middleOf(own) : between(x)
  }
  const toX = follow(middles, xs, step)
  return {
    toPlace,
    toX,
    around(x) {
      const own = bars.get(x) ?? [toPlace(x) + 0.5, toPlace(x) - 0.5]
      return [toX(own[0] - 0.5), toX(own[own.length - 1] + 0.5)]
    },
    over(min, max) {
      const shown = xs.filter((x) => bars.get(x)?.some((place) => place >= min && place <= max))
      return [Math.min(toX(min), ...shown.slice(0, 1)), Math.max(toX(max), ...shown.slice(-1))]
    },
  }
}

/** The least room a cut name is still read in, the most a date takes, and the room between the columns of both, in CSS pixels. */
const NAME_LEAST = 36
const DATE_ROOM = 120
const COLUMN_GAP = 12

/** The least room between two names, in CSS pixels. */
const NAME_GAP = 6

/** Share of a horizontal chart that the names and the dates may take beside the bars. */
const NAME_SHARE = 0.4

/** What the bars need of their chart and cannot read from it: how its axis writes a number, and thins out its ticks. */
export interface NamedBarsHost {
  number(x: number): string
  /** The name of the bars at an x that is only a place. */
  unplacedAt(x: number): string
  thinned(at: number[], need: number, position: (x: number) => number): number[]
}

/** The names of one chart: their bars, places and texts. */
export class NamedBars {
  /** What the ticks write, by their place. */
  readonly texts = new Map<number, string>()
  /** The width of the column of the dates, when the chart lies down, and of all the room beside its bars. */
  #column = 0
  #axisSize = 0
  /** The dates that stand under the names, or before them, by the place they are at. */
  #dates: { at: number; text: string }[] = []
  #widths = { font: '', of: new Map<string, number>() }
  readonly #host: NamedBarsHost
  readonly #msg: LocalizeController<typeof barMessages.en>
  readonly #places = new WeakMap<object, BarPlaces>()
  readonly #chart: BarChart

  constructor(chart: BarChart, host: NamedBarsHost) {
    this.#chart = chart
    this.#host = host
    this.#msg = new LocalizeController(chart, barMessages, () => chart.locale)
  }

  // The members in brackets are protected: this is a part of the chart, in a file that is loaded later.

  get #horizontal(): boolean {
    return this.#chart.orientation === 'horizontal'
  }

  /** The chart's own name for a date or a number that is missing. */
  get #missing(): string {
    return this.#chart['chartMsg'].t(this.#chart.xType === 'time' ? 'noDate' : 'notSet')
  }

  /** The date or the number of a group, as the axis writes it, or what its rows have instead. */
  #shortOf({ x, held }: BarGroup): string {
    if (held !== undefined) return held || this.#missing
    return this.#chart.xType === 'time' ? this.#chart['axisDates'].format(new Date(x)) : this.#host.number(x)
  }

  readonly bands = (frame: ChartFrame, bands: number[][]): NamedBands => {
    const several = this.#several.get(frame) ?? new Set()
    this.#several.set(frame, several)
    return nameBands(frame, bands, several)
  }

  /** The room beside the bars of a chart that lies down: what the names take, and the dates. */
  sizeOf(names: number): number {
    return (this.#axisSize = names + this.#column)
  }

  /** The dates that had several names, by frame. Its bars stay at even distances until there are other rows. */
  readonly #several = new WeakMap<ChartFrame, Set<number>>()

  has(frame: ChartFrame): boolean {
    return this.#several.has(frame)
  }

  /** Remembers where the bars of what the engine is given stand. */
  place(frame: ChartFrame, view: object, named: NamedBands): void {
    this.#places.set(view, barPlaces(frame, named, this.#chart['normalizeContext']().bandStep ?? 1))
  }

  placesOf(view: object): BarPlaces | undefined {
    return this.#places.get(view)
  }

  /** The name of a band, and in full, with its date or number. */
  nameOf(named: NamedBands, band: number): string {
    return named.names[band] ?? this.#msg.t('noName')
  }

  fullNameOf(named: NamedBands, band: number): string {
    return this.#msg.t('nameAt', this.nameOf(named, band), this.#fullOf(named, named.groupOf[band]))
  }

  /** The date or the number of a group in full, or what its rows have instead. */
  #fullOf(named: NamedBands, { x, held }: BarGroup): string {
    if (held !== undefined) return held || this.#missing
    if (this.#chart.xType !== 'time') return this.#host.number(x)
    // Those that were given as days are written so in any case.
    return named.days && !this.#chart['frame']?.days
      ? dateTimeFormat(this.#chart['intlLocale'], { dateStyle: 'medium' }).format(new Date(x))
      : this.#chart['formatX'](x)
  }

  /** What an annotation at an x is said to be at: a date or a number, or a bar that has none, by its name. */
  labels(frame: ChartFrame, named: NamedBands): Map<number, string> {
    const locale = `${this.#chart['intlLocale']}|${this.#chart.xType}`
    if (this.#labels?.named === named && this.#labels.locale === locale) return this.#labels.of
    const of = new Map<number, string>()
    named.rows.forEach((own, band) => {
      const group = named.groupOf[band]
      const text = group.held === undefined ? this.#fullOf(named, group) : this.fullNameOf(named, band)
      for (const row of own) of.set(Number(frame.x[row]), text)
    })
    this.#labels = { named, locale, of }
    return of
  }

  /** Kept until the rows change: each annotation asks at each draw. */
  #labels?: { named: NamedBands; locale: string; of: Map<number, string> }

  #font(context: ChartBuildContext): string {
    const { axisFontSize, fontFamily } = context.theme
    return `${axisFontSize * devicePixelRatio}px ${fontFamily === 'inherit' ? 'system-ui, sans-serif' : fontFamily}`
  }

  /**
   * A tick for each bar's name, and the dates in a line under them, each in the middle of its bars. Lying down they have a
   * column of their own, beside their first bar. Names that are longer than their room are cut. Where there is none for that,
   * only the dates are written, and the tooltip has the names.
   */
  splits(self: uPlot, named: NamedBands, min: number, max: number, context: ChartBuildContext): number[] {
    const { thinned } = this.#host
    const horizontal = this.#horizontal
    const size = context.theme.axisFontSize
    const font = this.#font(context)
    const noName = this.#msg.t('noName')
    this.texts.clear()
    this.#dates = []
    this.#column = 0
    const { places } = named
    const position = (place: number) => self.valToPos(place, 'x')
    const bar = Math.abs(position(1) - position(0))
    const shown = (place: number) => place >= min && place <= max

    self.ctx.save()
    self.ctx.font = font
    // Kept from one draw to the next, but for the widths of a font that stands in for one that loads.
    if (this.#widths.font !== font || this.#widths.of.size > 10_000) this.#widths = { font: document.fonts?.status === 'loading' ? '' : font, of: new Map() }
    const widths = this.#widths.of
    const width = (text: string) => {
      const known = widths.get(text) ?? self.ctx.measureText(text).width / devicePixelRatio
      widths.set(text, known)
      return known
    }
    const groups: { at: number; middle: number; text: string; first: number; held: boolean }[] = []
    let before: string | undefined
    for (const group of named.groups) {
      const own = places.slice(group.from, group.to).filter(shown)
      if (!own.length) continue
      const text = this.#shortOf(group)
      const last = own[own.length - 1]
      // The hours of a day have its text, and the weeks of a month: it is written once, for all of them.
      const first = text === before ? (groups.pop()?.first ?? own[0]) : own[0]
      before = text
      groups.push({
        at: horizontal ? first : (first + last) / 2,
        middle: (first + last) / 2,
        text,
        first,
        held: group.held !== undefined,
      })
    }
    // A word in place of a date may be of any length: it has the room its neighbours leave, or that of a date.
    const least = Math.min(
      DATE_ROOM,
      groups.reduce((most, { held, text }) => (held ? most : Math.max(most, width(text))), width(this.#missing)),
    )
    const edge = self.bbox.left / devicePixelRatio
    groups.forEach((group, index) => {
      let room = DATE_ROOM
      if (group.held && !horizontal) {
        const at = position(group.middle)
        const free = [groups[index - 1], groups[index + 1]].map((next) => (next ? 2 * (Math.abs(position(next.middle) - at) - 8) - least : Infinity))
        room = Math.max(least, Math.min(...free, 2 * (edge + at), 2 * (self.width - edge - at)))
      }
      group.text = cut(group.text, room, width)
    })
    const dates = groups.reduce((most, { held, text }) => (held && !horizontal ? most : Math.max(most, width(text))), horizontal ? 0 : least)
    const need = horizontal ? size * 1.6 : dates + 8
    /** The dates there is room for. Bars without one, past the others, would be taken for the next: their word comes first. */
    const spaced = (all: { at: number; held: boolean }[]) => {
      const dated = all.filter(({ held }) => !held).map(({ at }) => at)
      const words = all.filter(({ held }) => held).map(({ at }) => at)
      const outside = (at: number) => !(at > dated[0] && at < dated[dated.length - 1])
      const clear = (others: number[]) => (at: number) => others.every((other) => Math.abs(position(other) - position(at)) >= need)
      const first = thinned(words.filter(outside), need, position)
      const kept = [...first, ...thinned(dated, need, position).filter(clear(first))]
      return [...kept, ...words.filter((at) => !outside(at)).filter(clear(kept))].sort((a, b) => a - b)
    }

    const names = new Map(named.names.map((name, band) => [places[band], name ?? noName]))
    const ticks = places.filter(shown)
    const widthAt = (index: number) => width(names.get(ticks[index]) as string)
    const left = self.bbox.left / devicePixelRatio
    /** The room of a name: up to its neighbours, which keep what they need of the way when that is less than half. */
    const roomAt = (index: number) => {
      if (horizontal) return Math.max(NAME_LEAST, self.width * NAME_SHARE - dates - COLUMN_GAP)
      const at = position(ticks[index])
      const side = (next: number, edge: number) => {
        if (ticks[next] === undefined) return edge
        const way = Math.abs(position(ticks[next]) - at) - NAME_GAP
        return way - Math.min(widthAt(next), way) / 2
      }
      return 2 * Math.min(side(index - 1, left + at), side(index + 1, self.width - left - at))
    }
    // The start of the chart's own words says nothing. A dash leaves more room to the others.
    const nameless = new Set(places.filter((_, band) => named.names[band] === undefined))
    if (nameless.size > 0) ticks.forEach((place, index) => nameless.has(place) && widthAt(index) > roomAt(index) && names.set(place, '–'))
    // Every name or none: the ones between two others cannot be told from those.
    const fits = horizontal ? bar >= size * 1.15 : bar >= NAME_LEAST || ticks.every((_, index) => widthAt(index) <= roomAt(index))
    let splits = ticks
    if (fits) {
      // The empty line keeps the room of the dates.
      ticks.forEach((place, index) => {
        this.texts.set(place, cut(names.get(place) as string, roomAt(index), width) + (horizontal ? '' : '\n'))
      })
      const kept = new Set(spaced(groups))
      this.#dates = groups.filter(({ at }) => kept.has(at))
      if (horizontal) this.#column = Math.ceil(dates) + COLUMN_GAP
    } else {
      splits = spaced(groups.map(({ middle, held }) => ({ at: middle, held })))
      for (const { middle, text } of groups) this.texts.set(middle, text)
    }
    self.ctx.restore()
    return splits
  }

  /** Writes the dates: the axis has one text for a tick, and these are at none. */
  draw(self: uPlot, context: ChartBuildContext): void {
    const { axes } = this.#chart
    if (!(axes === 'both' || axes === 'x')) return
    const horizontal = this.#horizontal
    const size = context.theme.axisFontSize
    const { ctx, bbox } = self
    ctx.save()
    ctx.font = this.#font(context)
    ctx.fillStyle = context.theme.axisColor
    ctx.textAlign = horizontal ? 'left' : 'center'
    ctx.textBaseline = horizontal ? 'middle' : 'top'
    // Past the tick, its gap and the line of the names.
    const under = bbox.top + bbox.height + (15 + size * 1.5) * devicePixelRatio
    const before = bbox.left - this.#axisSize * devicePixelRatio
    for (const { at, text } of this.#dates) {
      const place = self.valToPos(at, 'x', true)
      if (horizontal) ctx.fillText(text, before, place)
      else ctx.fillText(text, place, under)
    }
    ctx.restore()
  }

  /** The names of bars that are at no date or number, where the axis has no room for all of it. */
  readonly shortened = new Map<number, string>()

  /** Keeps the start of the name at `x` that fits in `room`, with an ellipsis, cut between two characters. */
  #shorten(x: number, room: number, width: (text: string) => number): void {
    const text = this.#host.unplacedAt(x)
    const short = cut(text, room, width)
    if (short !== text) this.shortened.set(x, short)
  }

  /** Measures text in the axis font, which it sets, and the least a name may take: its band, or the chart's own name for it. */
  #nameWidths(self: uPlot, context: ChartBuildContext): { width: (text: string) => number; least: number } {
    self.ctx.font = this.#font(context)
    const widths = new Map<string, number>()
    const width = (text: string) => {
      const known = widths.get(text) ?? self.ctx.measureText(text).width / devicePixelRatio
      widths.set(text, known)
      return known
    }
    const x = Number(self.data[0][0])
    const band = Math.abs(self.valToPos(x + bandStep(self), 'x') - self.valToPos(x, 'x'))
    return { width, least: Math.max(band - 8, width(this.#missing)) }
  }

  /** The ticks of the dates or the numbers, and one for every bar that is at none: without its name it would be taken for the next. */
  unplaced(self: uPlot, bars: number[], names: Map<number, string>, context: ChartBuildContext, ticksOf: (bars: number[]) => number[]): number[] {
    this.shortened.clear()
    const named = bars.filter((x) => names.has(x))
    if (named.length === 0) return ticksOf(bars)
    const placed = bars.filter((x) => !names.has(x))
    const [low, high] = [placed[0], placed[placed.length - 1]]
    // No number is written at such a place, which may be a rounding error away from it.
    const near = bandStep(self) / 1000
    const others = (placed.length ? ticksOf(placed) : []).filter((x) => !named.some((at) => Math.abs(at - x) < near))

    const horizontal = this.#horizontal
    const position = (x: number) => self.valToPos(x, 'x')
    self.ctx.save()
    const { width, least } = this.#nameWidths(self, context)
    const nameOf = (x: number) => this.#host.unplacedAt(x)
    /** What a tick takes at the least: a name can be shortened, a date cannot. */
    const shortest = (x: number) => (names.has(x) ? Math.min(least, width(nameOf(x))) : width(this.#chart['formatAxisX'](x)))
    const clear = (x: number, other: number | undefined) =>
      other === undefined ||
      Math.abs(position(x) - position(other)) >= (horizontal ? context.theme.axisFontSize * 1.6 : (shortest(x) + shortest(other)) / 2 + 8)
    /** Adds the ticks that touch neither those that are kept already nor each other. */
    const add = (kept: number[], more: number[]) => {
      let after = 0
      let last: number | undefined
      const added = more.filter((x) => {
        while (kept[after] < x) after += 1
        if (!clear(x, kept[after - 1]) || !clear(x, kept[after]) || !clear(x, last)) return false
        last = x
        return true
      })
      return [...kept, ...added].sort((a, b) => a - b)
    }
    // A bar past the others would be taken for the next date, so its name comes first. One between two dates makes way for them.
    const outside = (x: number) => !(x >= low && x <= high)
    const kept = add(
      add(add([], named.filter(outside)), others),
      named.filter((x) => !outside(x)),
    )

    // A word may be of any length. It gets the width of its band, or what the chart's own names take, and the room there is up
    // to the next tick, but not past the edge. Lying down, the names may take a part of the chart.
    const left = self.bbox.left / devicePixelRatio
    kept.forEach((x, index) => {
      if (!names.has(x)) return
      let room = self.width * NAME_SHARE
      if (!horizontal) {
        let free = Infinity
        for (const next of [kept[index - 1], kept[index + 1]]) {
          if (next === undefined) continue
          const distance = Math.abs(position(next) - position(x))
          // Two long names share the room between them, and a short one leaves the other the rest.
          const taken = names.has(next) ? Math.max(shortest(next), Math.min(width(nameOf(next)), distance - 8)) : shortest(next)
          free = Math.min(free, 2 * distance - taken - 16)
        }
        const at = left + position(x)
        room = Math.min(Math.max(shortest(x), free), 2 * Math.min(at, self.width - at))
      }
      this.#shorten(x, room, width)
    })
    self.ctx.restore()
    return kept
  }
}
