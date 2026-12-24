import { sql } from 'drizzle-orm'
import { check, date, index, integer, numeric, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { organization } from './auth-schema.ts'

export const ORDER_STATUSES = ['draft', 'paid', 'shipped', 'cancelled'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const orders = pgTable(
  'orders',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    /** The tenant. Every query filters by it: see `lib/orders.ts`. */
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    number: text().notNull(),
    customer: text().notNull(),
    email: text().notNull(),
    city: text(),
    status: text({ enum: ORDER_STATUSES }).notNull(),
    amount: numeric({ precision: 12, scale: 2, mode: 'number' }).notNull(),
    placedOn: date('placed_on', { mode: 'string' }).notNull(),
    note: text(),
    /** Raised by every save. A save that names an older one is refused: someone else saved in between. */
    version: integer().notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('orders_number').on(table.organizationId, table.number),
    index('orders_placed').on(table.organizationId, table.placedOn, table.id),
    check('orders_status', sql`${table.status} in ('draft', 'paid', 'shipped', 'cancelled')`),
  ],
)

/** The emails that would have been sent, with `MAIL_OUTBOX=1`. */
export const outbox = pgTable('outbox', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  recipient: text().notNull(),
  subject: text().notNull(),
  body: text().notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
})
