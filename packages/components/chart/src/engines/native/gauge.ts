/** A dial: a ring, how far a value has come along it, and the value written in the middle. */
import { clean } from './scale.js'
import { linePath, rectPath, sectorPath, type Datum, type Mark } from './scene.js'
import { amount, at, circleOf, labelStyle, length, list, markStyle, num, radians, type Options, type SeriesModule } from './stage.js'
import { textMark, type TextStyle } from './text.js'

export const gauge: SeriesModule = (series, stage) => {
  const { option } = series
  const { x, y, outer } = circleOf(option, stage, [0, '75%'])
  const [low, high] = [num(option.min, 0), num(option.max, 100)]
  const start = -radians(num(option.startAngle, 225))
  let end = -radians(num(option.endAngle, -45))
  while (end <= start) end += Math.PI * 2
  end = Math.min(end, start + Math.PI * 2)
  const share = (value: number) => Math.min(1, Math.max(0, high !== low ? (value - low) / (high - low) : 0))
  const angleOf = (value: number) => start + (end - start) * share(value)
  const format = (value: number, formatter: unknown) => (typeof formatter === 'function' ? String(formatter(value)) : String(value))

  const track = at(option, 'axisLine', 'lineStyle')
  const width = num(track.width, 10)
  let from = start
  for (const [until, color] of list<[number, string]>(track.color)) {
    const to = start + (end - start) * until
    stage.push({ path: sectorPath({ x, y, inner: outer - width, outer, start: from, end: to }), style: { fill: color }, silent: true })
    from = to
  }

  // The scale: long marks with their values, short ones between them.
  const count = Math.max(1, Math.trunc(num(option.splitNumber, 10)))
  const line = (angle: number, distance: number, size: number, style: Options) =>
    stage.push({
      path: linePath([distance, distance + size].map((off) => [x + Math.cos(angle) * (outer - off), y + Math.sin(angle) * (outer - off)])),
      style: { stroke: style.color as string, lineWidth: num(style.width, 1) },
      silent: true,
    })
  const [split, tick, label] = [at(option, 'splitLine'), at(option, 'axisTick'), at(option, 'axisLabel')]
  // The chart has made room for the labels. A turned one is centred on its point, and `padding` moves it from there.
  const reach = outer - 20 - num(label.distance, 15)
  const turned = num(label.rotate, 0) !== 0
  for (let index = 0; index <= count; index += 1) {
    const angle = start + ((end - start) * index) / count
    if (split.show !== false) line(angle, width + 10, 10, { width: 3, ...at(split, 'lineStyle') })
    if (tick.show !== false && index < count)
      for (let part = 1; part < 5; part += 1) line(angle + ((end - start) * part) / count / 5, width + 10, 6, at(tick, 'lineStyle'))
    if (label.show === false) continue
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const words: TextStyle = {
      ...labelStyle(label),
      text: format(clean(low + ((high - low) * index) / count), label.formatter),
      x: x + cos * reach,
      y: y + sin * reach,
      align: turned ? 'center' : cos < -0.4 ? 'left' : cos > 0.4 ? 'right' : 'center',
      verticalAlign: turned ? 'middle' : sin < -0.8 ? 'top' : sin > 0.8 ? 'bottom' : 'middle',
    }
    stage.push(textMark(words, stage.text, { silent: true }))
  }

  series.data.forEach((item, dataIndex) => {
    const row = (typeof item === 'object' && item !== null ? item : { value: item }) as Options
    const value = amount(row.value)
    const datum: Datum = { seriesIndex: series.index, dataIndex, name: String(row.name ?? ''), component: 'series' }
    const angle = start + (angleOf(Number.isFinite(value) ? value : low) - start)
    const progress = at(option, 'progress')
    if (progress.show === true) {
      const ring = num(progress.width, 10)
      const sector = { x, y, inner: outer - ring, outer, start, end: angle, round: progress.roundCap === true }
      if (angle > start) stage.push({ path: sectorPath(sector), style: markStyle(at(progress, 'itemStyle')), datum, z2: 10 })
    }
    const pointer = at(option, 'pointer')
    if (pointer.show !== false) {
      const [thick, long] = [length(pointer.width, outer, 6), length(pointer.length, outer, outer * 0.6)]
      const [dx, dy] = list<unknown>(pointer.offsetCenter ?? [0, 0]).map((part) => length(part, outer))
      const mark: Mark = {
        path: rectPath(x + dx - thick / 2, y + dy - long, thick, long, Math.min(thick, long) / 4),
        turn: { angle: angle + Math.PI / 2, x, y },
        style: markStyle(at(pointer, 'itemStyle')),
        datum,
        z2: 11,
      }
      stage.push(mark)
    }
    for (const [part, text] of [
      ['title', String(row.name ?? '')],
      ['detail', Number.isFinite(value) ? format(value, at(option, 'detail').formatter) : '-'],
    ]) {
      const style = at(option, part)
      if (style.show === false) continue
      const [dx, dy] = list<unknown>(style.offsetCenter ?? [0, 0]).map((offset) => length(offset, outer))
      stage.push(textMark({ ...labelStyle(style), text, x: x + dx, y: y + dy, align: 'center', verticalAlign: 'middle' }, stage.text, { silent: true, z2: 12 }))
    }
  })
}
