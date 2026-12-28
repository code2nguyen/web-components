import '@c2n/components/tabs'
import '@c2n/components/switch'
import '@c2n/components/icon-button'
import { loaders } from 'virtual:component-loaders'
import type { LineChart } from '@c2n/components/chart/line-chart'
import type { Switch } from '@c2n/components/switch'
import type { Tabs } from '@c2n/components/tabs'
import { linesHtml } from '../../utils/example-lines'
import { observePreviews } from '../../utils/reveal-previews'
import { codeOf, FIRST, type ChartType } from './code'

type Row = { month: string; revenue: number; costs: number }

const root = document.querySelector<HTMLElement>('.chart-example')!
const tabs = root.querySelector<Tabs>('c2-tabs')!
const code = root.querySelector('[data-code]')!
const coloured = JSON.parse(root.querySelector('.chart-example__lines')!.textContent!) as Record<string, string>
const charts = [...root.querySelectorAll<LineChart>('.chart-example__plot > *')]
const choice = { ...FIRST }
const year = JSON.parse(charts[0]!.getAttribute('data')!) as Row[]

// Each chart loads when its tab is seen.
// c2n-workaround: a chart that starts inside a c2-tabs which has not rendered yet reads the default colours, and keeps
// them in dark mode. The tabs go first.
void tabs.updateComplete.then(() => observePreviews(root.querySelectorAll('.chart-example__plot'), loaders))

/** The year again, with what the month in progress has reached by now. */
function latest(): Row[] {
  const last = year.at(-1)!
  const now = (value: number) => Math.round(value * (0.8 + Math.random() * 0.25))
  return [...year.slice(0, -1), { ...last, revenue: now(last.revenue), costs: now(last.costs) }]
}
let feed: number | undefined

function apply() {
  // Attributes, which a chart that has not loaded yet reads when it does.
  for (const chart of charts) chart.setAttribute('legend', choice.legend ? 'bottom' : 'none')
  code.innerHTML = linesHtml(codeOf(choice), coloured)
  clearInterval(feed)
  if (!choice.live) return
  const move = () => {
    if (document.hidden) return
    const rows = latest()
    for (const chart of charts)
      if (chart.matches(':defined')) chart.updateData(rows)
      else chart.setAttribute('data', JSON.stringify(rows))
  }
  move()
  feed = window.setInterval(move, 1500)
}

tabs.addEventListener('selection-change', () => {
  choice.type = tabs.selectedTab!.replace('chart-example-', '') as ChartType
  apply()
})
for (const option of root.querySelectorAll<Switch>('c2-switch'))
  option.addEventListener('change', () => {
    choice[option.dataset.option as 'legend' | 'live'] = option.checked
    apply()
  })
