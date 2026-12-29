/** Flows between columns of nodes: every node as tall as what passes through it, every link as wide as what it carries. */
import { datumKey, rectPath, round, type Datum, type Gradient } from './scene.js'
import { amount, at, labelStyle, length, list, num, overlaps, type Box, type Options, type SeriesModule } from './stage.js'
import { layoutText, textMark, type TextStyle } from './text.js'

interface Node {
  index: number
  option: Options
  value: number
  column: number
  /** The place and the size across the flow: up and down when it runs sideways. */
  at: number
  size: number
  incoming: Link[]
  outgoing: Link[]
}

interface Link {
  index: number
  option: Options
  source: Node
  target: Node
  value: number
  width: number
  /** Where it leaves the source and enters the target, from the start of each. */
  from: number
  to: number
}

const centre = (node: Node): number => node.at + node.size / 2
const total = (links: readonly Link[]): number => links.reduce((sum, link) => sum + link.value, 0)

/** The column each node is in: the chart says (`node-align`), and otherwise it is one after the last node that feeds it. */
function assignColumns(nodes: readonly Node[]): void {
  const waiting = new Map(nodes.map((node) => [node, node.incoming.length]))
  let front = nodes.filter((node) => node.incoming.length === 0)
  for (let column = 0; front.length > 0; column += 1) {
    const next: Node[] = []
    for (const node of front) {
      node.column = num(node.option.depth, column)
      for (const { target } of node.outgoing) {
        const left = (waiting.get(target) ?? 0) - 1
        waiting.set(target, left)
        if (left === 0) next.push(target)
      }
    }
    front = next
  }
}

/** Pushes the nodes of a column apart, down first, then back up from the end. */
function separate(column: Node[], gap: number, room: number): void {
  column.sort((a, b) => a.at - b.at)
  let edge = 0
  for (const node of column) {
    node.at = Math.max(node.at, edge)
    edge = node.at + node.size + gap
  }
  edge = room
  for (let index = column.length - 1; index >= 0; index -= 1) {
    const node = column[index]
    if (node.at + node.size <= edge) break
    node.at = edge - node.size
    edge = node.at - gap
  }
}

/** Sizes the nodes to the room, then pulls each towards what it is linked to until the links lie calm. */
function relax(columns: Node[][], links: readonly Link[], gap: number, room: number, iterations: number): void {
  const scale = Math.min(...columns.map((column) => Math.max(0, room - (column.length - 1) * gap) / column.reduce((sum, node) => sum + node.value, 0)))
  const unit = Number.isFinite(scale) ? scale : 0
  for (const column of columns)
    column.forEach((node, index) => {
      node.at = index
      node.size = node.value * unit
    })
  for (const link of links) link.width = link.value * unit
  const settle = () => columns.forEach((column) => separate(column, gap, room))
  const pull = (nodes: readonly Node[], strength: number, side: 'incoming' | 'outgoing') => {
    for (const node of nodes) {
      const near = node[side]
      if (near.length === 0) continue
      const sum = total(near)
      const other = (link: Link) => centre(side === 'incoming' ? link.source : link.target)
      const wanted =
        sum > 0 ? near.reduce((at_, link) => at_ + other(link) * link.value, 0) / sum : near.reduce((at_, link) => at_ + other(link), 0) / near.length
      node.at += (wanted - centre(node)) * strength
    }
  }
  settle()
  for (let step = 0, strength = 0.99; step < iterations; step += 1, strength *= 0.99) {
    for (const column of [...columns].reverse()) pull(column, strength, 'outgoing')
    settle()
    for (const column of columns) pull(column, strength, 'incoming')
    settle()
  }
}

export const sankey: SeriesModule = (series, stage) => {
  const { option } = series
  const standing = option.orient === 'vertical'
  const side = (name: string, whole: number) => length(option[name], whole)
  const [left, top] = [side('left', stage.width), side('top', stage.height)]
  const [width, height] = [stage.width - left - side('right', stage.width), stage.height - top - side('bottom', stage.height)]
  if (width <= 0 || height <= 0) return
  // Along the flow and across it.
  const [along, room] = standing ? [height, width] : [width, height]
  const thickness = num(option.nodeWidth, 20)

  const nodes: Node[] = (series.data as Options[]).map((node, index) => ({
    index,
    option: node,
    value: 0,
    column: 0,
    at: 0,
    size: 0,
    incoming: [],
    outgoing: [],
  }))
  const byName = new Map(nodes.map((node) => [String(node.option.name), node]))
  const links: Link[] = []
  list(option.links).forEach((link, index) => {
    const [source, target] = [byName.get(String(link.source)), byName.get(String(link.target))]
    if (!source || !target) return
    const one = { index, option: link, source, target, value: Math.max(0, amount(link.value) || 0), width: 0, from: 0, to: 0 }
    links.push(one)
    source.outgoing.push(one)
    target.incoming.push(one)
  })
  for (const node of nodes) node.value = Math.max(total(node.incoming), total(node.outgoing), amount(node.option.value) || 0)
  assignColumns(nodes)
  const last = Math.max(0, ...nodes.map((node) => node.column))
  const columns = Array.from({ length: last + 1 }, (_, column) => nodes.filter((node) => node.column === column)).filter((column) => column.length > 0)
  relax(columns, links, num(option.nodeGap, 8), room, nodes.some((node) => node.value === 0) ? 0 : num(option.layoutIterations, 32))
  for (const node of nodes) {
    let edge = 0
    for (const link of [...node.outgoing].sort((a, b) => a.target.at - b.target.at)) {
      link.from = edge
      edge += link.width
    }
    edge = 0
    for (const link of [...node.incoming].sort((a, b) => a.source.at - b.source.at)) {
      link.to = edge
      edge += link.width
    }
  }

  const step = last > 0 ? (along - thickness) / last : 0
  /** A place along and across the flow, on the plot. */
  const spot = (forward: number, across: number) =>
    standing ? `${round(left + across)} ${round(top + forward)}` : `${round(left + forward)} ${round(top + across)}`
  const boxOf = (node: Node): Box =>
    standing
      ? { x: left + node.at, y: top + node.column * step, width: node.size, height: thickness }
      : { x: left + node.column * step, y: top + node.at, width: thickness, height: node.size }
  const nodeDatum = (node: Node): Datum => ({
    seriesIndex: series.index,
    dataIndex: node.index,
    name: String(node.option.name ?? ''),
    component: 'series',
    dataType: 'node',
  })
  const linkDatum = (link: Link): Datum => ({
    seriesIndex: series.index,
    dataIndex: link.index,
    name: `${String(link.option.source)} > ${String(link.option.target)}`,
    component: 'series',
    dataType: 'edge',
  })
  const [item, line, over] = [at(option, 'itemStyle'), at(option, 'lineStyle'), at(option, 'emphasis', 'lineStyle')]
  const [fadedNode, fadedLink] = [at(option, 'blur', 'itemStyle').opacity as number | undefined, at(option, 'blur', 'lineStyle').opacity as number | undefined]
  const colorOf = (node: Node) =>
    (at(node.option, 'itemStyle').color as string | undefined) ?? stage.palette[node.index % Math.max(1, stage.palette.length)] ?? '#888'
  const bend = num(line.curveness, 0.5)

  for (const link of links) {
    if (link.width <= 0) continue
    const [start, end] = [link.source.column * step + thickness, link.target.column * step]
    const [near, far] = [start * (1 - bend) + end * bend, start * bend + end * (1 - bend)]
    const [from, to] = [link.source.at + link.from, link.target.at + link.to]
    const own = { ...line, ...at(link.option, 'lineStyle') }
    const [a, b] = [colorOf(link.source), colorOf(link.target)]
    const gradient: Gradient = {
      from: standing ? [0, top + start] : [left + start, 0],
      to: standing ? [0, top + end] : [left + end, 0],
      stops: [
        [0, a],
        [1, b],
      ],
    }
    stage.push({
      path:
        `M${spot(start, from)}C${spot(near, from)} ${spot(far, to)} ${spot(end, to)}` +
        `L${spot(end, to + link.width)}C${spot(far, to + link.width)} ${spot(near, from + link.width)} ${spot(start, from + link.width)}Z`,
      style: {
        fill: own.color === 'target' ? b : own.color === 'gradient' ? gradient : own.color === 'source' ? a : (own.color as string),
        opacity: num(own.opacity, 0.2),
      },
      hover: { opacity: num(over.opacity, num(own.opacity, 0.2)) },
      dim: fadedLink === undefined ? undefined : { opacity: fadedLink },
      datum: linkDatum(link),
      z2: 0,
    })
  }

  const words: { style: TextStyle; box: Box; datum: Datum; size: number }[] = []
  for (const node of nodes) {
    const box = boxOf(node)
    const own = at(node.option, 'itemStyle')
    const datum = nodeDatum(node)
    const opacity = num(own.opacity, 1)
    stage.push({
      path: rectPath(box.x, box.y, box.width, box.height, num(item.borderRadius, 0)),
      style: { fill: colorOf(node), opacity: opacity },
      dim: fadedNode === undefined ? undefined : { opacity: fadedNode },
      datum,
      z2: 5,
    })
    const label = { ...at(option, 'label'), ...at(node.option, 'label') }
    if (label.show === false) continue
    const gap = num(label.distance, 5)
    const [middleX, middleY] = [box.x + box.width / 2, box.y + box.height / 2]
    const text = typeof label.formatter === 'function' ? String(label.formatter({ name: datum.name, dataIndex: node.index }) ?? '') : (datum.name ?? '')
    const place: Partial<TextStyle> =
      label.position === 'left'
        ? { x: box.x - gap, y: middleY, align: 'right', verticalAlign: 'middle' }
        : label.position === 'top'
          ? { x: middleX, y: box.y - gap, align: 'center', verticalAlign: 'bottom' }
          : label.position === 'bottom'
            ? { x: middleX, y: box.y + box.height + gap, align: 'center', verticalAlign: 'top' }
            : { x: box.x + box.width + gap, y: middleY, align: 'left', verticalAlign: 'middle' }
    const style: TextStyle = { ...labelStyle(label), ...place, text, opacity: opacity }
    const laid = layoutText(style, stage.text)
    if (laid) words.push({ style, box: laid.box, datum, size: box.width * box.height })
  }
  // The largest nodes keep their names; one that would cover another's is left out.
  const taken: Box[] = []
  for (const { style, box, datum } of words.sort((a, b) => b.size - a.size)) {
    if (at(option, 'labelLayout').hideOverlap === true && taken.some((other) => overlaps(other, box))) continue
    taken.push(box)
    stage.push(textMark(style, stage.text, { datum, silent: true, z2: 10, dim: fadedNode === undefined ? undefined : { opacity: fadedNode } }))
  }

  return {
    box: (dataIndex) => (nodes[dataIndex] ? boxOf(nodes[dataIndex]) : null),
    related(datum) {
      const { focus } = at(option, 'emphasis')
      if (focus !== 'adjacency' && focus !== 'trajectory') return null
      const kept = new Set<string>()
      const link = datum.dataType === 'edge' ? links.find((one) => one.index === datum.dataIndex) : undefined
      const start = datum.dataType === 'edge' ? undefined : nodes[datum.dataIndex]
      const follow = (node: Node, way: 'incoming' | 'outgoing', far: boolean) => {
        for (const one of node[way]) {
          const other = way === 'incoming' ? one.source : one.target
          const key = datumKey(linkDatum(one))
          if (kept.has(key)) continue
          kept.add(key).add(datumKey(nodeDatum(other)))
          if (far) follow(other, way, true)
        }
      }
      const far = focus === 'trajectory'
      if (link) {
        kept
          .add(datumKey(linkDatum(link)))
          .add(datumKey(nodeDatum(link.source)))
          .add(datumKey(nodeDatum(link.target)))
        if (far) {
          follow(link.source, 'incoming', true)
          follow(link.target, 'outgoing', true)
        }
      } else if (start) {
        kept.add(datumKey(nodeDatum(start)))
        follow(start, 'incoming', far)
        follow(start, 'outgoing', far)
      }
      return kept
    },
  }
}
