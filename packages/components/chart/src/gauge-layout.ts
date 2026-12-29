import { measureText } from './chart-measure.js'

/** Pixels the mark on the ring is long, with its border: a little more than the ring is thick. */
const MARK_LENGTH = 16

/** Pixels left free between two texts, and between a text and the ring. */
const GAP = 4

/** The name gets this small before it is cut. */
const NAME_MIN_SIZE = 10

/** Below this many pixels, about five letters and the dots, a cut name says nothing. */
const NAME_MIN_WIDTH = 36

/** Points along the ring a text is compared with. */
const RING_POINTS = 180

/** A text in pixels from the middle of the gauge, y down. */
interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

type Point = readonly [x: number, y: number]

export interface GaugeLayoutInput {
  width: number
  height: number
  /** Pixels the ring is thick. */
  ringWidth: number
  /** Degrees, counter-clockwise from the right, as ECharts takes them. */
  startAngle: number
  endAngle: number
  /** The labels of the scale, from the lowest to the highest. */
  labels: string[]
  /** The widest values: both ends of the scale, and any value outside it. */
  values: string[]
  /** The names under the value, one per row. */
  names: string[]
  /** Whether ticks are asked for between the ring and the labels. */
  marks: boolean
  fontFamily: string
  labelSize: number
  nameSize: number
  valueSize: number
  valueWeight: number
}

export interface GaugeLayout {
  /** `scale`: every label inside the ring. `ends`: the lowest and the highest, at the ends of the ring. `none`: no room for either. */
  labels: 'scale' | 'ends' | 'none'
  /** Whether the highest label is left out, because it would be written over the lowest: the ring is closed, or nearly. */
  closed: boolean
  /** Whether there is room for ticks: they go with the labels they stand for. */
  marks: boolean
  axisLabel: Record<string, unknown>
  /** Space around the label of each end, which moves it from the ring to its place: top, right, bottom, left. */
  endPaddings: [number[], number[]]
  pointer: { offsetCenter: [number, number]; length: number }
  title: Record<string, unknown>
  detail: Record<string, unknown>
}

interface Name {
  y: number
  size: number
  /** Pixels it is cut at. */
  width: number
}

/** Degrees ECharts draws between the two angles: always clockwise, and a full circle at most. */
function clockwiseSweep(startAngle: number, endAngle: number): number {
  const sweep = startAngle - endAngle
  return sweep >= 0 ? Math.min(sweep, 360) : 360 - (-sweep % 360)
}

/** Pixels from one line of a text to the next. */
const lineHeight = (size: number): number => Math.round(size * 1.15)

/** Pixels a text of so many lines is high. */
const blockHeight = (lines: number, size: number): number => (lines === 1 ? size : lines * lineHeight(size))

const linesOf = (texts: string[]): string[][] => texts.map((text) => text.split('\n'))

const longest = (texts: string[][]): number => Math.max(1, ...texts.map((lines) => lines.length))

const box = (x: number, y: number, width: number, height: number): Box => ({
  left: x - width / 2,
  right: x + width / 2,
  top: y - height / 2,
  bottom: y + height / 2,
})

const apart = (a: Box, b: Box): boolean => a.right + GAP <= b.left || b.right + GAP <= a.left || a.bottom + GAP <= b.top || b.bottom + GAP <= a.top

const clearOf = (one: Box, others: Box[]): boolean => others.every((other) => apart(one, other))

/**
 * Where the texts of a gauge go in a plot of this size, in pixels. ECharts places each at a share of the radius while the
 * text keeps its size, so on a small gauge the scale would run into the value and its name.
 *
 * The value stays in the middle. The labels and the name take the first of these that has room: the whole scale, then its
 * two ends, with the name under the value; the same with the name lower down; the same with the name cut; the ends alone.
 */
export function gaugeLayout(input: GaugeLayoutInput): GaugeLayout {
  const { width, height, ringWidth, labels, labelSize } = input
  // ECharts draws a gauge at 75% of the box.
  const radius = (Math.min(width, height) / 2) * 0.75
  const measure = (text: string, size: number, weight = 400): number => measureText(text, `${weight} ${size}px ${input.fontFamily}`, size)
  const [lowest, highest] = [labels[0] ?? '', labels[labels.length - 1] ?? '']

  const sweep = clockwiseSweep(input.startAngle, input.endAngle)
  const direction = (share: number): Point => {
    const angle = ((input.startAngle - sweep * share) * Math.PI) / 180
    return [Math.cos(angle), -Math.sin(angle)]
  }
  const ringMiddle = Math.max(0, radius - ringWidth / 2)
  const ring = Array.from({ length: RING_POINTS + 1 }, (_, index): Point => {
    const [x, y] = direction(index / RING_POINTS)
    return [x * ringMiddle, y * ringMiddle]
  })
  // Where the ends of the ring touch, or all but, they are one place, and it takes the lowest label, as a clock does.
  const [startTip, endTip] = [ring[0]!, ring[RING_POINTS]!]
  const closed = sweep > 300 && Math.hypot(startTip[0] - endTip[0], startTip[1] - endTip[1]) < ringWidth + GAP
  /** Whether a text keeps off the band that runs along the ring, from its outer edge to `depth` pixels further in. */
  const clearOfBand = (text: Box, depth: number): boolean => {
    const share = ringMiddle > 0 ? Math.max(0, radius - depth / 2) / ringMiddle : 0
    return ring.every(([ringX, ringY]) => {
      const [x, y] = [ringX * share, ringY * share]
      return Math.hypot(Math.max(text.left - x, 0, x - text.right), Math.max(text.top - y, 0, y - text.bottom)) >= depth / 2 + GAP / 2
    })
  }
  const clearOfRing = (text: Box): boolean => clearOfBand(text, ringWidth)
  // ECharts draws the ticks 10px long, 10px in from the ring.
  const clearOfScale = (text: Box): boolean => clearOfBand(text, input.marks ? ringWidth + 20 : ringWidth)
  const inPlot = (text: Box): boolean => text.left >= -width / 2 && text.right <= width / 2 && text.top >= -height / 2 && text.bottom <= height / 2

  // The value, made smaller when the widest one, at an end of the scale or past it, would touch the ring.
  const valueY = -0.03 * radius
  // A unit can stand on a line of its own.
  const valueLines = linesOf(input.values)
  const lines = longest(valueLines)
  const widest = Math.max(0, ...valueLines.flat().map((text) => measure(text, input.valueSize, input.valueWeight)))
  const reach = Math.hypot(widest / 2, blockHeight(lines, input.valueSize) / 2)
  const inside = Math.max(0, radius - ringWidth - GAP)
  const valueSize = Math.max(Math.min(12, input.valueSize), Math.floor(input.valueSize * Math.min(1, reach > 0 ? inside / reach : 1)))
  const value = box(0, valueY, (widest * valueSize) / input.valueSize, blockHeight(lines, valueSize))

  // --- the labels ---

  // Every label inside the ring, aligned as ECharts does. It counts the ticks (10px, 10px from the ring) in the distance.
  const scaleRadius = radius - (input.marks ? 35 : ringWidth + 2 * GAP)
  const scaleBoxes = labels.map((label, index) => {
    const [x, y] = direction(index / Math.max(1, labels.length - 1))
    const size = measure(label, labelSize)
    return box(
      x * scaleRadius + (x < -0.4 ? size / 2 : x > 0.4 ? -size / 2 : 0),
      y * scaleRadius + (y < -0.8 ? labelSize / 2 : y > 0.8 ? -labelSize / 2 : 0),
      size,
      labelSize,
    )
  })
  if (closed) scaleBoxes.pop()
  const scaleFits =
    scaleRadius > 0 && clearOfScale(value) && scaleBoxes.every((one, index) => clearOf(one, [...scaleBoxes.slice(index + 1), value]) && clearOfRing(one))

  interface Ends {
    boxes: Box[]
    offsets: Point[]
    closed: boolean
  }

  /** The two labels at the ends of the ring: under them when that is free, else past, inside, outside or above them. */
  const placeEnds = (others: Box[]): Ends | null => {
    const tips = [direction(0), direction(1)]
    const sizes = [measure(lowest, labelSize), measure(highest, labelSize)]
    const place = (index: number, way: Point, extra: number): { box: Box; offset: Point } => {
      const distance = ringWidth / 2 + GAP + (Math.abs(way[0]) * sizes[index]!) / 2 + (Math.abs(way[1]) * labelSize) / 2 + extra
      const offset: Point = [way[0] * distance, way[1] * distance]
      return { box: box(tips[index]![0] * ringMiddle + offset[0], tips[index]![1] * ringMiddle + offset[1], sizes[index]!, labelSize), offset }
    }
    const ways = (index: number): Point[] => {
      const [x, y] = tips[index]!
      // Clockwise, with y down, the ring runs along (-y, x): past its start is the other way.
      const past: Point = index === 0 ? [y, -x] : [-y, x]
      return [[0, 1], past, [-x, -y], [x, y], [0, -1]]
    }
    const free = (text: Box): boolean => clearOf(text, others) && clearOfRing(text) && inPlot(text)
    const oneLabel = (): Ends | null => {
      const alone = ways(0)
        .map((way) => place(0, way, 0))
        .find((label) => free(label.box))
      return alone ? { boxes: [alone.box], offsets: [alone.offset, [0, 0]], closed: true } : null
    }
    if (closed) return oneLabel()
    // Both the same way first, a little further down if need be, then each its own.
    const choices = [
      ...[0, 4, 8, 12].map((extra) => [0, 0, extra] as const),
      ...[1, 2, 3, 4].map((way) => [way, way, 0] as const),
      ...[0, 1, 2, 3, 4].flatMap((one) => [0, 1, 2, 3, 4].map((other) => [one, other, 0] as const)),
    ]
    for (const [one, other, extra] of choices) {
      const first = place(0, ways(0)[one]!, extra)
      const last = place(1, ways(1)[other]!, extra)
      if (free(first.box) && free(last.box) && apart(first.box, last.box)) {
        return { boxes: [first.box, last.box], offsets: [first.offset, last.offset], closed: false }
      }
    }
    return sweep > 300 ? oneLabel() : null
  }

  // --- the name ---

  const nameLines = linesOf(input.names)
  const nameHeight = (size: number): number => blockHeight(longest(nameLines), size)
  const nameWidth = (size: number): number => Math.max(0, ...nameLines.flat().map((line) => measure(line, size)))
  // Without a name ECharts would write the number of the row.
  const hasName = nameWidth(input.nameSize) > 0
  const nameSizes = Array.from({ length: Math.max(1, Math.floor(input.nameSize - NAME_MIN_SIZE) + 1) }, (_, index) => input.nameSize - index)
  const underValue = (size: number): number => valueY + Math.max(0.28 * radius, (blockHeight(lines, valueSize) + nameHeight(size)) / 2 + GAP)
  const nameBox = ({ y, size, width: room }: Name): Box => box(0, y, room, nameHeight(size))

  type Stage = 'under' | 'lower' | 'cut'

  /** The name in one of its places, clear of the labels, or `null` when it has no room there. */
  const placeName = (stage: Stage, others: Box[], clear = clearOfRing): Name | null => {
    const free = (name: Name): boolean => clearOf(nameBox(name), others) && clear(nameBox(name)) && inPlot(nameBox(name))
    if (stage === 'cut') {
      const size = nameSizes[nameSizes.length - 1]!
      for (let y = underValue(size); y <= height / 2; y += 2) {
        const name = { y, size, width: Math.floor(Math.min(width, nameWidth(size))) }
        while (name.width >= NAME_MIN_WIDTH && !free(name)) name.width -= 2
        if (name.width >= NAME_MIN_WIDTH) return name
      }
      return null
    }
    for (const size of nameSizes) {
      const name = { y: underValue(size), size, width: nameWidth(size) }
      if (stage === 'under') {
        if (free(name)) return name
        continue
      }
      for (; name.y <= height / 2; name.y += 2) if (free(name)) return name
    }
    return null
  }

  // --- together ---

  interface Placed {
    labels: GaugeLayout['labels']
    name: Name | null
    ends?: Ends
  }

  const tryScale = (stage: Stage): Placed | null => {
    if (!scaleFits) return null
    if (!hasName) return { labels: 'scale', name: null }
    const name = placeName(stage, scaleBoxes, clearOfScale)
    return name && { labels: 'scale', name }
  }

  const tryEnds = (stage: Stage): Placed | null => {
    if (stage === 'under' && hasName) {
      for (const size of nameSizes) {
        const name = { y: underValue(size), size, width: nameWidth(size) }
        if (!clearOfRing(nameBox(name)) || !inPlot(nameBox(name))) continue
        const ends = placeEnds([value, nameBox(name)])
        if (ends) return { labels: 'ends', name, ends }
      }
      return null
    }
    const ends = placeEnds([value])
    if (!ends || !hasName) return ends && { labels: 'ends', name: null, ends }
    const name = placeName(stage, ends.boxes)
    return name && { labels: 'ends', name, ends }
  }

  // With the two ends as its only labels and no ticks, a scale has them at the ends of the ring at any size.
  const tries = labels.length > 2 || input.marks ? [tryScale, tryEnds] : [tryEnds, tryScale]
  const stages: Stage[] = ['under', 'lower', 'cut']
  const first = <T>(found: (() => T | null)[]): T | null => {
    for (const find of found) {
      const result = find()
      if (result) return result
    }
    return null
  }
  const nameless = (): Placed | null => {
    const ends = placeEnds([value])
    return ends && { labels: 'ends', name: null, ends }
  }
  // With room for one of the two only, the scale says more than the name.
  const placed: Placed = first([...stages.flatMap((stage) => tries.map((attempt) => () => attempt(stage))), nameless]) ?? {
    labels: 'none',
    name: hasName ? first(stages.map((stage) => () => placeName(stage, []))) : null,
  }
  const { name, ends } = placed

  // On a half circle the ends stand beside the name: less than a line apart, the three share one, where that has room.
  if (name && ends && ends.boxes.length === 2 && Math.abs(ends.boxes[0]!.top - ends.boxes[1]!.top) < 1) {
    const lower = name.y - (ends.boxes[0]!.top + ends.boxes[0]!.bottom) / 2
    const moved = { ...name, y: Math.max(name.y, name.y - lower) }
    const down = Math.max(0, lower)
    const boxes = ends.boxes.map((label) => ({ ...label, top: label.top + down, bottom: label.bottom + down }))
    const free = [...boxes, nameBox(moved)].every((text) => clearOfRing(text) && inPlot(text))
    if (Math.abs(lower) < labelSize && free && clearOf(nameBox(moved), [...boxes, value])) {
      name.y = moved.y
      ends.offsets = ends.offsets.map(([x, y]): Point => [x, y + down])
    }
  }

  const padding = ([x, y]: Point): number[] => [2 * Math.max(0, y), 2 * Math.max(0, -x), 2 * Math.max(0, -y), 2 * Math.max(0, x)]
  return {
    labels: placed.labels,
    closed: placed.labels === 'scale' ? closed : (ends?.closed ?? false),
    marks: input.marks && placed.labels === 'scale',
    axisLabel: ends
      ? // Centred on the end of the ring, which ECharts does only for a turned label, and moved from there by `endPaddings`.
        { show: true, distance: ringWidth / 2 - 20, rotate: 1e-6 }
      : { show: placed.labels === 'scale', distance: radius - scaleRadius - 20, rotate: 0 },
    endPaddings: [padding(ends?.offsets[0] ?? [0, 0]), padding(ends?.offsets[1] ?? [0, 0])],
    pointer: { offsetCenter: [0, -(ringMiddle - MARK_LENGTH / 2)], length: MARK_LENGTH },
    title: {
      show: name !== null,
      offsetCenter: [0, name?.y ?? 0],
      fontSize: name?.size ?? input.nameSize,
      lineHeight: lineHeight(name?.size ?? input.nameSize),
      // A whole name is not held to the width it was measured at: a pixel less in the engine would cut it.
      width: name && name.width < Math.floor(nameWidth(name.size)) ? name.width : width,
      overflow: 'truncate',
    },
    detail: { fontSize: valueSize, lineHeight: lineHeight(valueSize), offsetCenter: [0, valueY] },
  }
}
