import { rawElement, type AttributeValue } from '../../utils/raw-element'

/**
 * The charts of the Charts page, by what they show. The first of a group is the usual choice and gets the most room. The
 * cards show small pictures: nobody can point at them or focus them.
 */
export interface ChartCard {
  /** Id of the chart's docs page. */
  id: string
  title: string
  description: string
  html: string
}
export interface ChartGroup {
  id: string
  title: string
  description: string
  cards: ChartCard[]
}

type Attributes = Record<string, AttributeValue>
interface Drawing {
  attributes?: Attributes
  data?: unknown
  /** Field and label of each series. */
  series?: [string, string][]
  /** What is different at the size of a phone, where a card is a shape without its labels (`ChartCards.ts` applies it). */
  phone?: Attributes
  /** Said in place of the chart's own message when it cannot load. */
  error?: string
  /** Nothing in the middle of a ring: its number alone says nothing in a small picture. */
  emptyCenter?: boolean
}
const draw = (tag: string, { attributes, data, series = [], phone, error, emptyCenter }: Drawing) => {
  const wide: Attributes = { legend: 'none', tooltip: 'none', ...attributes, data }
  // A page made wider again gets the first value back. Taking an attribute away is not the same as its default.
  for (const name of Object.keys(phone ?? {})) if (wide[name] === undefined) throw new Error(`charts.ts: give c2-${tag} its "${name}" for a wide page too`)
  return rawElement(
    `c2-${tag}`,
    { ...wide, 'data-phone': phone },
    series.map(([field, label]) => rawElement('c2-chart-series', { field, label })).join('') +
      (error ? `<span slot="error">${error}</span>` : '') +
      (emptyCenter ? '<span slot="center"></span>' : ''),
  )
}
const card = (id: string, title: string, description: string, drawing: Drawing): ChartCard => ({ id, title, description, html: draw(id, drawing) })
/** Rows from a first line of field names and a line of values each. */
const rows = (fields: string, ...values: (string | number)[][]) =>
  values.map((row) => Object.fromEntries(fields.split(' ').map((field, index) => [field, row[index]])))

// Numbers that look measured and are the same at every build.
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const REVENUE = [82, 88, 91, 97, 104, 108, 117, 121, 133, 139, 148, 156]
const COSTS = [61, 63, 66, 68, 70, 75, 77, 80, 84, 86, 91, 94]
/** Twelve months of a business: the rows of the live example too. */
export const months = MONTHS.map((month, index) => ({ month, revenue: REVENUE[index]!, costs: COSTS[index]! }))

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const HOURS = ['8', '10', '12', '14', '16', '18']
const orders = DAYS.flatMap((day, y) =>
  HOURS.map((hour, x) => ({
    day,
    hour,
    orders: Math.round(20 + 60 * Math.exp(-((x - 2.4 - (y % 2)) ** 2) / 4) + random() * 14),
  })),
)
const students = Array.from({ length: 46 }, () => {
  const hours = 2 + random() * 28
  return { hours: Number(hours.toFixed(1)), score: Number((28 + hours * 1.5 + (random() - 0.5) * 22).toFixed(1)) }
})
const latencies = Array.from({ length: 260 }, () => Math.round(300 + (random() + random() + random() - 1.5) * 170 + (random() > 0.9 ? random() * 260 : 0)))
const services = (
  [
    ['API', 60],
    ['Search', 150],
    ['Cart', 190],
    ['Pay', 110],
  ] as const
).map(([service, middle]) => ({ service, time: Array.from({ length: 24 }, () => Math.round(middle + (random() + random() - 0.6) * 110)) }))
/** An order book around 100: the price of each level and the size waiting at it, more as it goes away from the middle. */
const book = (side: 1 | -1) =>
  Array.from({ length: 26 }, (_, level) => [100 + side * (0.02 + level * 0.075), Number((0.6 + random() * 2 + (level % 9 === 8 ? 7 : 0)).toFixed(2))])
const uptime = (label: string, ...segments: [string, string][]) => ({
  label,
  segments: segments.map(([time, state]) => ({ start: `2026-10-08T${time}:00Z`, state })),
})
const COUNTRIES =
  'USA 482 CAN 91 MEX 64 BRA 127 ARG 31 CHL 22 COL 26 PER 14 GBR 173 FRA 139 DEU 221 ESP 78 ITA 87 NLD 69 SWE 42 NOR 36 POL 45 PRT 19 CHE 52 AUT 28 BEL 33 FIN 21 TUR 34 ZAF 29 NGA 12 EGY 16 KEN 7 MAR 9 SAU 61 ARE 54 IND 146 CHN 295 JPN 188 KOR 96 IDN 41 VNM 23 THA 27 PHL 15 MYS 20 AUS 112 NZL 24'
    .split(/ (?=[A-Z])/)
    .map((entry) => ({ country: entry.slice(0, 3), sales: Number(entry.slice(4)) }))

const bare = { axes: 'none', grid: 'none' }

export const groups: ChartGroup[] = [
  {
    id: 'compare-values',
    title: 'Compare values',
    description: 'Which is bigger, and by how much.',
    cards: [
      card('bar-chart', 'Bar', 'A value for each category, one or several side by side.', {
        attributes: { 'label-field': 'quarter', legend: 'top' },
        data: rows('quarter last now', ['Q1', 214, 261], ['Q2', 238, 309], ['Q3', 262, 371], ['Q4', 291, 443]),
        series: [
          ['last', 'Last year'],
          ['now', 'This year'],
        ],
      }),
      card('butterfly-chart', 'Butterfly', 'Two sides: a population pyramid.', {
        attributes: { 'label-field': 'age' },
        data: rows('age men women', ['60+', 19, 26], ['40\u201359', 25, 25], ['20\u201339', 30, 29], ['0\u201319', 24, 23]),
        series: [
          ['men', 'Men'],
          ['women', 'Women'],
        ],
        phone: { data: rows('age men women', ['', 19, 26], ['', 25, 25], ['', 30, 29], ['', 24, 23]) },
      }),
      card('radar-chart', 'Radar', 'A few profiles on the same scales.', {
        attributes: { 'label-field': 'measure', max: 100, points: 'none' },
        data: rows('measure a b', ['Speed', 86, 60], ['Cost', 52, 90], ['Quality', 92, 66], ['Help', 64, 82], ['Reach', 78, 56]),
        series: [
          ['a', 'First'],
          ['b', 'Second'],
        ],
        phone: { data: rows('measure a b', ['', 86, 60], ['', 52, 90], ['', 92, 66], ['', 64, 82], ['', 78, 56]) },
      }),
      card('heatmap-chart', 'Heatmap', 'Two dimensions at once, by colour.', {
        attributes: { 'cell-labels': 'none', 'y-field': 'day', 'x-field': 'hour', 'value-field': 'orders' },
        data: orders,
        // A name of spaces for each row and column: they stay apart, with nothing to read.
        phone: { data: orders.map(({ day, hour, orders }) => ({ day: ' '.repeat(DAYS.indexOf(day) + 1), hour: ' '.repeat(HOURS.indexOf(hour) + 1), orders })) },
      }),
      card('map-chart', 'Map', 'A value for each place.', {
        attributes: { 'region-field': 'country', 'value-field': 'sales', 'value-label': 'Sales' },
        data: COUNTRIES,
        // Its own is the error of the browser, with the address of a file.
        error: 'Could not load chart',
      }),
    ],
  },
  {
    id: 'change-over-time',
    title: 'Change over time',
    description: 'What happened, and where it is going.',
    cards: [
      card('line-chart', 'Line', 'One or several values over time.', {
        attributes: { 'label-field': 'month', legend: 'top' },
        data: months,
        series: [
          ['revenue', 'Revenue'],
          ['costs', 'Costs'],
        ],
      }),
      card('area-chart', 'Area', 'One value over time, with its volume.', {
        attributes: { points: 'none', axes: 'x', grid: 'none', 'y-min': 0, 'label-field': 'month' },
        data: months.slice(0, 8),
        series: [['revenue', 'Revenue']],
        phone: bare,
      }),
      {
        id: 'sparkline',
        title: 'Sparkline',
        description: 'A trend beside a number or in a cell.',
        html: `<div class="chart-card__number"><p><span>Revenue</span><strong>$156k</strong></p>${draw('sparkline', { attributes: { tone: 'positive' }, data: REVENUE })}</div>`,
      },
      {
        id: 'state-timeline',
        title: 'State timeline',
        description: 'The state things were in, and when.',
        html: rawElement('c2-state-timeline', {
          'aria-label': 'Services',
          'hide-legend': true,
          'hide-summary': true,
          // Hours without AM and PM: two of those almost touch in a small card.
          locale: 'en-GB',
          start: '2026-10-08T09:00:00Z',
          end: '2026-10-08T12:00:00Z',
          states: [
            { value: 'up', label: 'Up', tone: 'success', baseline: true },
            { value: 'slow', label: 'Slow', tone: 'warning' },
            { value: 'planned', label: 'Planned', tone: 'neutral' },
            { value: 'down', label: 'Down', tone: 'danger' },
          ],
          series: [
            uptime('API', ['09:00', 'up'], ['10:05', 'slow'], ['10:40', 'up']),
            uptime('Web', ['09:00', 'up'], ['11:10', 'planned'], ['11:40', 'up']),
            uptime('Data', ['09:00', 'up'], ['10:15', 'down'], ['10:45', 'up']),
          ],
          'data-phone': { 'hide-axis': '' },
        }),
      },
      card('candlestick-chart', 'Candlestick', 'Open, close, high and low of a price.', {
        attributes: { 'label-field': 'day' },
        data: rows(
          'day open close low high',
          ['5', 248, 256, 246, 258],
          ['6', 256, 253, 251, 259],
          ['7', 253, 250, 248, 255],
          ['8', 250, 257, 249, 259],
          ['9', 257, 261, 255, 263],
          ['12', 261, 258, 256, 264],
          ['13', 258, 266, 257, 268],
          ['14', 266, 270, 264, 271],
        ),
      }),
    ],
  },
  {
    id: 'parts-of-a-whole',
    title: 'Parts of a whole',
    description: 'What it is made of.',
    cards: [
      card('pie-chart', 'Pie', 'Up to five parts at a glance, as a pie or a donut.', {
        // The names are in the legend, as those of Bar and Line, and the shares on the ring: around it, a small laptop has no room for them.
        attributes: { 'label-field': 'part', 'inner-radius': 0.48, 'outer-radius': 0.84, labels: 'inside', 'label-content': 'percent', legend: 'top' },
        data: rows('part share', ['Plans', 52], ['Services', 24], ['Goods', 14], ['Courses', 10]),
        series: [['share', 'Share']],
        // A small ring is thinner than its text, and has room around it.
        phone: { labels: 'outside', 'outer-radius': 0.7, legend: 'bottom' },
      }),
      card('treemap-chart', 'Treemap', 'Parts in groups, each area its share.', {
        attributes: { 'label-field': 'name', 'group-field': 'team' },
        data: rows('team name budget', ['Product', 'Web', 36], ['Product', 'App', 30], ['Sales', 'EU', 24], ['Sales', 'US', 18], ['Ops', 'IT', 34]),
        series: [['budget', 'Budget']],
      }),
      card('sunburst-chart', 'Sunburst', 'Parts of parts, ring by ring.', {
        attributes: { 'label-field': 'name', labels: 'none', breadcrumb: 'none', levels: 2 },
        emptyCenter: true,
        data: [
          { name: 'Product', children: rows('name budget', ['Web', 20], ['Mobile', 14], ['Data', 10]) },
          { name: 'Sales', children: rows('name budget', ['Field', 16], ['Inside', 9]) },
          { name: 'Brand', children: rows('name budget', ['Events', 9], ['Search', 7], ['Social', 5]) },
          { name: 'Office', children: rows('name budget', ['Finance', 8], ['People', 6]) },
        ],
        series: [['budget', 'Budget']],
      }),
      card('pyramid-chart', 'Pyramid', 'Ranked levels, the few on top.', {
        attributes: { 'label-field': 'plan', labels: 'outside', 'label-content': 'name' },
        data: rows('plan accounts', ['Enterprise', 320], ['Business', 760], ['Team', 1260], ['Starter', 1870]),
        series: [['accounts', 'Accounts']],
        phone: { labels: 'none' },
      }),
      card('waterfall-chart', 'Waterfall', 'The steps from one total to the next.', {
        attributes: { 'label-field': 'step', 'total-field': 'total', 'total-label': 'Q2' },
        data: [{ step: 'Q1', amount: 120, total: true }, ...rows('step amount', ['In', 46], ['Out', -27])],
        series: [['amount', 'Amount']],
      }),
    ],
  },
  {
    id: 'distribution',
    title: 'Distribution',
    description: 'How values are spread out.',
    cards: [
      card('histogram-chart', 'Histogram', 'How often each value comes up, which an average hides.', {
        attributes: { 'bin-count': 16 },
        data: latencies,
        series: [['value', 'Latency (ms)']],
      }),
      card('boxplot-chart', 'Box plot', 'The spread of several groups.', {
        attributes: { 'label-field': 'service' },
        data: services,
        series: [['time', 'ms']],
      }),
      card('depth-chart', 'Depth', 'Orders to buy and to sell, by price.', {
        attributes: { bids: book(-1), asks: book(1), axes: 'x', grid: 'none', 'price-precision': 2 },
        phone: bare,
      }),
    ],
  },
  {
    id: 'relationship',
    title: 'Relationship',
    description: 'Whether two measures move together.',
    cards: [
      card('scatter-chart', 'Scatter', 'Two measures, one dot for each item.', {
        attributes: { 'x-field': 'hours', 'symbol-size': 6 },
        data: students,
        series: [['score', 'Score']],
      }),
      card('bubble-chart', 'Bubble', 'Two measures, and a third as size.', {
        attributes: { 'bubble-labels': 'none', 'x-field': 'price', 'y-field': 'rating', 'size-field': 'sales' },
        data: rows('price rating sales', [14, 30, 6], [26, 68, 22], [40, 44, 12], [52, 80, 40], [68, 52, 18], [82, 74, 30]),
      }),
    ],
  },
  {
    id: 'connections',
    title: 'Connections',
    description: 'Where things come from, where they go, what they share.',
    cards: [
      card('sankey-chart', 'Sankey', 'Amounts through stages, from start to end.', {
        data: rows(
          'source target value',
          ['Plans', 'Revenue', 84],
          ['Services', 'Revenue', 16],
          ['Revenue', 'Costs', 31],
          ['Revenue', 'Team', 45],
          ['Revenue', 'Profit', 24],
        ),
      }),
      card('chord-chart', 'Chord', 'Exchanges between groups.', {
        attributes: { 'source-field': 'from', 'target-field': 'to', 'value-field': 'people', labels: 'outside' },
        data: rows(
          'from to people',
          ['Sales', 'Help', 42],
          ['Sales', 'Data', 18],
          ['Help', 'Sales', 31],
          ['Help', 'Web', 15],
          ['Data', 'Sales', 21],
          ['Data', 'Help', 16],
          ['Web', 'Help', 10],
        ),
        phone: { labels: 'none' },
      }),
      card('overlap-chart', 'Overlap', 'What sets share: a Venn diagram.', {
        attributes: { labels: 'none' },
        data: [
          { sets: ['web'], size: 184 },
          { sets: ['app'], size: 130 },
          { sets: ['shop'], size: 63 },
          { sets: ['web', 'app'], size: 69 },
          { sets: ['web', 'shop'], size: 27 },
          { sets: ['app', 'shop'], size: 20 },
          { sets: ['web', 'app', 'shop'], size: 10 },
        ],
        series: [
          ['web', 'Web'],
          ['app', 'App'],
          ['shop', 'Shop'],
        ],
      }),
    ],
  },
  {
    id: 'progress-to-a-goal',
    title: 'Progress to a goal',
    description: 'How far along, and what is left.',
    cards: [
      card('bullet-chart', 'Bullet', 'Several measures against their targets, a row each.', {
        attributes: { axis: 'none', 'label-field': 'measure', 'target-field': 'target', 'bands-field': 'bands' },
        data: [
          { measure: 'Revenue', actual: 270, target: 250, bands: [150, 225, 300] },
          { measure: 'Profit', actual: 22.5, target: 27, bands: [20, 25, 30] },
          { measure: 'Customers', actual: 1650, target: 2100, bands: [1400, 2000, 2500] },
        ],
        series: [['actual', 'Actual']],
      }),
      card('gauge-chart', 'Gauge', 'One number on a dial.', {
        attributes: { 'label-field': 'metric', pointer: 'none', marks: 'none', 'value-suffix': '%', 'split-number': 1 },
        data: [{ metric: 'Done', value: 68 }],
        series: [['value', 'Done']],
        phone: { data: [{ metric: ' ', value: 68 }] },
      }),
      card('radial-bar-chart', 'Radial bar', 'A few goals, a ring each.', {
        attributes: { 'label-field': 'ring', 'max-field': 'goal', labels: 'none' },
        data: rows('ring value goal', ['Move', 420, 600], ['Exercise', 24, 30], ['Stand', 11, 12]),
        series: [['value', 'Today']],
      }),
    ],
  },
]
