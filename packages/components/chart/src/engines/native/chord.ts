/** Flows between groups on a circle: an arc a group, a ribbon a flow. */
import { arcTo, datumKey, round, sectorPath, type Datum, type Gradient } from './scene.js'
import { amount, at, circleOf, labelStyle, list, num, overlaps, radians, type Box, type Options, type SeriesModule } from './stage.js'
import { layoutText, textMark, type TextStyle } from './text.js'

/** How far a ribbon's sides are pulled towards the centre. */
const PULL = 0.7

export const chord: SeriesModule = (series, stage) => {
  const { option } = series
  const { x, y, inner, outer } = circleOf(option, stage, ['70%', '80%'])
  const nodes = series.data as Options[]
  const indexOf = new Map(nodes.map((node, index) => [String(node.name), index]))
  const links = list(option.links).flatMap((link, index) => {
    const [source, target] = [indexOf.get(String(link.source)), indexOf.get(String(link.target))]
    return source === undefined || target === undefined ? [] : [{ index, option: link, source, target, value: Math.max(0, amount(link.value) || 0) }]
  })
  const values = nodes.map((node) => amount(node.value) || 0)
  const flows = nodes.map(() => 0)
  for (const link of links) {
    flows[link.source] += link.value
    flows[link.target] += link.value
  }
  flows.forEach((flow, index) => (values[index] = Math.max(values[index], flow)))
  const sum = values.reduce((all, value) => all + value, 0)
  if (sum <= 0 || links.length === 0) return
  const drawn = values.filter((value) => value > 0).length
  const pad = Math.min(radians(num(option.padAngle, 0)), (Math.PI * 2) / drawn)
  const unit = (Math.PI * 2 - pad * drawn) / sum
  let angle = -radians(num(option.startAngle, 90))
  const arcs = values.map((value) => {
    const arc = { start: angle, end: angle + value * unit }
    if (value > 0) angle = arc.end + pad
    return arc
  })
  // Each ribbon takes the next free part of the arcs it joins.
  const next = arcs.map((arc) => arc.start)
  const take = (index: number, value: number): [number, number] => {
    const from = next[index]
    next[index] += value * unit
    return [from, next[index]]
  }

  const colorOf = (index: number) =>
    (at(nodes[index], 'itemStyle').color as string | undefined) ?? stage.palette[index % Math.max(1, stage.palette.length)] ?? '#888'
  const nodeDatum = (index: number): Datum => ({
    seriesIndex: series.index,
    dataIndex: index,
    name: String(nodes[index].name ?? ''),
    component: 'series',
    dataType: 'node',
  })
  const linkDatum = (link: { index: number; option: Options }): Datum => ({
    seriesIndex: series.index,
    dataIndex: link.index,
    name: `${String(link.option.source)} > ${String(link.option.target)}`,
    component: 'series',
    dataType: 'edge',
  })
  const [line, over] = [at(option, 'lineStyle'), at(option, 'emphasis', 'lineStyle')]
  const [fadedNode, fadedLink] = [at(option, 'blur', 'itemStyle').opacity as number | undefined, at(option, 'blur', 'lineStyle').opacity as number | undefined]

  const spot = (at_: number) => [x + inner * Math.cos(at_), y + inner * Math.sin(at_)]
  const write = ([px, py]: number[]) => `${round(px)} ${round(py)}`
  const pulled = ([px, py]: number[]) => write([px + (x - px) * PULL, py + (y - py) * PULL])
  for (const link of links) {
    const [s, t] = [take(link.source, link.value), take(link.target, link.value)]
    if (link.value <= 0) continue
    const [s1, s2, t1, t2] = [spot(s[0]), spot(s[1]), spot(t[0]), spot(t[1])]
    const own = { ...line, ...at(link.option, 'lineStyle') }
    const [a, b] = [colorOf(link.source), colorOf(link.target)]
    const [from, to] = [spot((s[0] + s[1]) / 2), spot((t[0] + t[1]) / 2)]
    const gradient: Gradient = {
      from: [from[0], from[1]],
      to: [to[0], to[1]],
      stops: [
        [0, a],
        [1, b],
      ],
    }
    const opacity = num(own.opacity, 0.2)
    stage.push({
      path:
        `M${write(s1)}${arcTo(x, y, inner, s[0], s[1])}C${pulled(s2)} ${pulled(t1)} ${write(t1)}` +
        `${arcTo(x, y, inner, t[0], t[1])}C${pulled(t2)} ${pulled(s1)} ${write(s1)}Z`,
      style: {
        fill: own.color === 'target' ? b : own.color === 'gradient' ? gradient : own.color === 'source' ? a : (own.color as string),
        opacity: opacity,
      },
      hover: { opacity: num(over.opacity, opacity) },
      dim: fadedLink === undefined ? undefined : { opacity: fadedLink },
      datum: linkDatum(link),
    })
  }

  const taken: Box[] = []
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => b.value - a.value)
  for (const { value, index } of order) {
    if (value <= 0) continue
    const { start, end } = arcs[index]
    const datum = nodeDatum(index)
    const own = { ...at(option, 'itemStyle'), ...at(nodes[index], 'itemStyle') }
    const opacity = num(own.opacity, 1)
    const dim = fadedNode === undefined ? undefined : { opacity: fadedNode }
    stage.push({
      path: sectorPath({ x, y, inner, outer, start, end, corner: num(own.borderRadius, 5) }),
      style: { fill: colorOf(index), opacity: opacity },
      dim,
      datum,
      z2: 2,
    })
    const label = { ...at(option, 'label'), ...at(nodes[index], 'label') }
    if (label.show === false) continue
    const middle = (start + end) / 2
    const [dx, dy] = [Math.cos(middle), Math.sin(middle)]
    const reach = outer + num(label.distance, 5)
    const text = typeof label.formatter === 'function' ? String(label.formatter({ name: datum.name, dataIndex: index }) ?? '') : (datum.name ?? '')
    const style: TextStyle = {
      ...labelStyle(label),
      text,
      x: x + dx * reach,
      y: y + dy * reach,
      align: dx > 0 ? 'left' : 'right',
      verticalAlign: dy > 0 ? 'top' : 'bottom',
      opacity: opacity,
    }
    const box = layoutText(style, stage.text)?.box
    if (!box || taken.some((other) => overlaps(other, box))) continue
    taken.push(box)
    stage.push(textMark(style, stage.text, { datum, silent: true, z2: 3, dim }))
  }

  return {
    related(datum) {
      if (at(option, 'emphasis').focus !== 'adjacency') return null
      const own =
        datum.dataType === 'edge'
          ? links.filter((link) => link.index === datum.dataIndex)
          : links.filter((link) => link.source === datum.dataIndex || link.target === datum.dataIndex)
      return own.flatMap((link) => [datumKey(linkDatum(link)), datumKey(nodeDatum(link.source)), datumKey(nodeDatum(link.target))])
    },
  }
}
