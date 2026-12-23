import { formatCompactMoney, formatCount } from '@/lib/format'
import type { OrderSummary } from '@/lib/orders'

/** How the last 30 days compare with the 30 before: green up, red down, with a sign so the colour is not alone. */
function Trend({ current, previous }: Readonly<{ current: number; previous: number }>) {
  if (!previous) return null
  const change = current / previous - 1
  const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(change)
  return (
    <c2-badge slot="trend" tone={change < 0 ? 'danger' : 'success'}>
      {change < 0 ? (
        <c2-feather-trending-down slot="prefix-icon"></c2-feather-trending-down>
      ) : (
        <c2-feather-trending-up slot="prefix-icon"></c2-feather-trending-up>
      )}
      {percent}
    </c2-badge>
  )
}

export function OrderFigures({ summary }: Readonly<{ summary: OrderSummary }>) {
  const { revenue, placed, statuses, toShip } = summary
  return (
    <section className="figures" aria-label="Key figures">
      <div className="figure figure--wide">
        <c2-stat label="Revenue, last 30 days" value={formatCompactMoney(revenue.current)}>
          <Trend {...revenue} />
        </c2-stat>
        <c2-sparkline
          type="area"
          tone="neutral"
          aria-label="Revenue per day over the last 30 days"
          data={JSON.stringify(revenue.daily) as never}
        ></c2-sparkline>
      </div>
      <c2-stat className="figure" label="Orders, last 30 days" value={formatCount(placed.current)}>
        <Trend {...placed} />
      </c2-stat>
      <c2-stat className="figure" label="To ship" value={formatCount(statuses.paid)}>
        <span slot="description">worth {formatCompactMoney(toShip)}</span>
      </c2-stat>
      <c2-stat className="figure" label="Drafts" value={formatCount(statuses.draft)}>
        <span slot="description">not paid yet</span>
      </c2-stat>
    </section>
  )
}
