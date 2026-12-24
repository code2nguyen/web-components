import type { OrderStatus } from '../db/schema.ts'

const money = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' })
const compactMoney = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat('en')
const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

export const formatMoney = (value: number) => money.format(value)
export const formatCompactMoney = (value: number) => compactMoney.format(value)
export const formatCount = (value: number) => whole.format(value)
/** A calendar day, `2026-03-01`: the same one in every time zone. */
export const formatDay = (value: string) => day.format(new Date(`${value}T00:00:00Z`))

export const STATUSES: Record<OrderStatus, { label: string; tone: 'neutral' | 'warning' | 'success' | 'danger' }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  paid: { label: 'To ship', tone: 'warning' },
  shipped: { label: 'Shipped', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
}

export const ROLES: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' }
