import { messageLocales, type MessageCatalog, type Messages } from '@c2n/core/localize.js'

/** One message of a component, as an app translates it: its key, its English text with `{0}`… for its arguments. */
export interface ComponentMessage {
  key: string
  /** The English text, each argument shown as `{0}`, `{1}`… as a translation writes it. */
  text: string
  /** The arguments' names, in order: `{0}` is the first. Empty for plain text. */
  args: string[]
}

export interface ComponentMessages {
  /** The name translations are registered under: `addTranslations({ fr: { [name]: … } })`. */
  name: string
  messages: ComponentMessage[]
  /** Languages the component carries itself besides English (the planners); others come from the app. */
  builtIn: string[]
  /** Further shared catalogs the element also draws from, each translated under its own name (a line chart's reference lines). */
  more?: ComponentMessages[]
}

// Every component that has interface text keeps it in `src/messages.ts`, exporting its catalog.
const modules = import.meta.glob<Record<string, unknown>>(
  // The suggestion list of the mention fields is drawn by a controller of `@c2n/core`, with its text.
  ['../../../../packages/components/*/src/{messages,*-messages}.ts', '../../../../packages/core/src/controllers/text-triggers.ts'],
  { eager: true },
)

const isCatalog = (value: unknown): value is MessageCatalog<Messages> =>
  !!value && typeof value === 'object' && typeof (value as MessageCatalog<Messages>).name === 'string' && 'en' in value

/** The names of a function's parameters, from its source: `(closed, total) => …` gives `closed`, `total`. */
function parameterNames(fn: (...args: never[]) => string): string[] {
  const source = fn.toString()
  const list = source.startsWith('(') ? source.slice(1, source.indexOf(')')) : source.slice(0, source.indexOf('=>'))
  return list
    .split(',')
    .map((name) =>
      name
        .trim()
        .replace(/[:=].*$/, '')
        .trim(),
    )
    .filter(Boolean)
}

function describe(catalog: MessageCatalog<Messages>): ComponentMessages {
  const messages = Object.entries(catalog.en).map(([key, value]) => {
    if (typeof value === 'string') return { key, text: value, args: [] }
    const args = parameterNames(value)
    let text: string
    try {
      // Called with its placeholders, an English message reads as the template a translation writes.
      text = (value as (...values: string[]) => string)(...args.map((_, index) => `{${index}}`))
    } catch {
      text = ''
    }
    return { key, text, args }
  })
  return { name: catalog.name, messages, builtIn: messageLocales(catalog).filter((locale) => locale !== 'en') }
}

const byName = new Map<string, ComponentMessages>()
for (const module of Object.values(modules)) {
  for (const value of Object.values(module)) {
    if (isCatalog(value)) byName.set(value.name, describe(value))
  }
}

/**
 * Catalogs shared by sibling elements whose tags do not start with the catalog's name: every cartesian chart draws its
 * annotations with the text of `chart`. A shared catalog is never a prefix parent, so `c2-chart-series` does not get it.
 */
const SHARED: Record<string, readonly string[]> = {
  // Every chart draws its empty and loading states, and the cartesian ones their annotations, with the text of `chart`.
  chart: [
    'area-chart',
    'bar-chart',
    'boxplot-chart',
    'bubble-chart',
    'bullet-chart',
    'butterfly-chart',
    'candlestick-chart',
    'chord-chart',
    'depth-chart',
    'gauge-chart',
    'heatmap-chart',
    'histogram-chart',
    'line-chart',
    'map-chart',
    'overlap-chart',
    'pie-chart',
    'pyramid-chart',
    'radar-chart',
    'radial-bar-chart',
    'sankey-chart',
    'scatter-chart',
    'sparkline',
    'sunburst-chart',
    'treemap-chart',
    'waterfall-chart',
  ],
  'chart-reference-lines': ['area-chart', 'line-chart'],
  // The map's notices are drawn by the map and the Street View only; a marker or a route shows none.
  'google-map': ['google-street-view'],
  // The mention fields: the text of their list, and for the one-line field its clear button.
  'text-suggestions': ['mention-field', 'mention-textarea'],
  avatar: ['avatar-group', 'editable-avatar'],
  masonry: ['masonry-item', 'editable-masonry'],
  'chat-message-list': ['chat-history'],
  markdown: ['streaming-markdown'],
  'mind-map': ['mind-map-editor'],
  'todo-list': ['custom-todo-list'],
  flow: ['flow-editor'],
  'page-header': ['condensing-page-header'],
  'recurrence-editor': ['cron-editor'],
  slider: ['range-slider'],
  'float-button': ['speed-dial'],
  pagination: ['table-pagination'],
  'password-field': ['new-password-field'],
  'search-field': ['recent-search-field'],
  'text-field': ['mention-field', 'text-field-clear'],
  tree: ['sortable-tree'],
}

/**
 * The interface text of a component tag: its own catalog (`c2-todo-list` → `todo-list`), or the catalog of the element
 * it belongs to (`c2-checkbox-group` → `checkbox`, `c2-toast-region` → `toast`) unless `orParent` is false.
 */
export function componentMessages(tag: string, orParent = true): ComponentMessages | undefined {
  const name = tag.replace(/^c2-/, '')
  const own = byName.get(name)
  const shared = orParent
    ? Object.keys(SHARED)
        .filter((catalog) => SHARED[catalog].includes(name))
        .flatMap((catalog) => byName.get(catalog) ?? [])
    : []
  // An element with a catalog of its own (`heatmap-chart`) still draws the shared ones (the chart's empty state).
  const all = own ? [own, ...shared] : shared
  if (all.length > 0) return all.length === 1 ? all[0] : { ...all[0], more: all.slice(1) }
  if (!orParent) return undefined
  const parent = [...byName.keys()].filter((candidate) => !(candidate in SHARED) && name.startsWith(`${candidate}-`)).sort((a, b) => b.length - a.length)[0]
  return parent ? byName.get(parent) : undefined
}
