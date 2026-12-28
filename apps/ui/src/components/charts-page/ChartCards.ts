import { loaders } from 'virtual:component-loaders'
import { observePreviews } from '../../utils/reveal-previews'

// At the size of a phone a card shows the shape of its chart: `charts.ts` says which attributes leave the labels out.
const phone = matchMedia('(max-width: 699.98px)')
const charts = [...document.querySelectorAll<HTMLElement>('.chart-card [data-phone]')].map((chart) => {
  const changes = Object.entries(JSON.parse(chart.dataset.phone!) as Record<string, unknown>)
  return { chart, changes, wide: changes.map(([name]) => [name, chart.getAttribute(name)] as const) }
})
function fit() {
  for (const { chart, changes, wide } of charts)
    for (const [name, value] of phone.matches ? changes : wide)
      if (value === null) chart.removeAttribute(name)
      else chart.setAttribute(name, typeof value === 'object' ? JSON.stringify(value) : String(value))
}
if (phone.matches) fit()
phone.addEventListener('change', fit)

// Each chart loads, and draws, when its card is about to be seen.
observePreviews(document.querySelectorAll('.chart-card__plot'), loaders)
