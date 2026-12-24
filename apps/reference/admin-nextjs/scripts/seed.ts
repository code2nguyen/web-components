/**
 * Fills an empty database: two organizations, three people and 120,000 orders. They are the same each time, but for
 * their dates, which end today. It does nothing to a database that already holds an organization.
 */
import { hashPassword } from 'better-auth/crypto'
import { sql } from 'drizzle-orm'
import { db, pool, schema } from '../db/client.ts'

export const PASSWORD = 'reference-app-1'
const PEOPLE = [
  { id: 'user-ada', name: 'Ada Admin', email: 'admin@example.com', organizationId: 'org-north', role: 'admin' },
  { id: 'user-max', name: 'Max Member', email: 'member@example.com', organizationId: 'org-north', role: 'member' },
  { id: 'user-eve', name: 'Eve Elsewhere', email: 'other@example.com', organizationId: 'org-south', role: 'admin' },
]

/**
 * The orders are made in the database: sending 120,000 rows would take far longer. Everything comes from `i` and from
 * today: the business grows, so more orders are recent; the latest are still drafts or wait to be shipped, and almost
 * all the older ones were shipped.
 */
const makeOrders = (organizationId: string, prefix: string, count: number) => sql`
  insert into orders (organization_id, number, customer, email, city, status, amount, placed_on, updated_at)
  select ${organizationId}, ${prefix}::text || lpad(i::text, 6, '0'), first || ' ' || last, lower(first || '.' || replace(last, '''', '')) || (i % 900) || '@example.com',
    nullif((array['Paris', 'Lyon', 'Berlin', 'Madrid', 'Oslo', 'Zürich', 'Kraków', ''])[1 + (i * 7) % 8], ''),
    case
      when i * 5 % 17 = 0 then 'cancelled'
      when age < 4 then (array['draft', 'paid', 'paid', 'shipped'])[1 + (i * 3 + i / 7) % 4]
      when age < 12 then (array['paid', 'shipped', 'shipped', 'draft', 'shipped'])[1 + (i * 3 + i / 7) % 5]
      else 'shipped'
    end,
    round((12 + 480 * power((i::bigint * 7919 % 100003) / 100003.0, 3))::numeric, 2),
    current_date - age,
    least(now(), current_date - age + interval '9 hours' + (i % 600) * interval '1 minute')
  from generate_series(1, ${count}::int) i,
  -- The highest number is the latest order, as in any shop.
  lateral (select floor(900 * power(1 - i / (${count}::int + 1.0), 1.5))::int as age) placed,
  lateral (select (array['Ada', 'Grace', 'Alan', 'Katherine', 'Linus', 'Margaret', 'Edsger', 'Barbara', 'Tim', 'Radia', 'Ken'])[1 + i % 11] as first,
    (array['Lovelace', 'Hopper', 'Turing', 'Johnson', 'Hamilton', 'Liskov', 'Perlman', 'Thompson', 'O''Neil', 'Dijkstra', 'Berners', 'Ritchie', 'Kay'])[1 + i % 13] as last) names`

export async function seed(count = 120_000): Promise<boolean> {
  const [existing] = await db.select({ id: schema.organization.id }).from(schema.organization).limit(1)
  if (existing) return false
  const password = await hashPassword(PASSWORD)
  await db.transaction(async (tx) => {
    await tx.insert(schema.organization).values([
      { id: 'org-north', name: 'Northwind', slug: 'northwind' },
      { id: 'org-south', name: 'Southridge', slug: 'southridge' },
    ])
    await tx.insert(schema.user).values(PEOPLE.map(({ id, name, email }) => ({ id, name, email, emailVerified: true })))
    await tx.insert(schema.account).values(PEOPLE.map(({ id }) => ({ id: `account-${id}`, accountId: id, providerId: 'credential', userId: id, password })))
    await tx.insert(schema.member).values(PEOPLE.map(({ id, organizationId, role }) => ({ id: `member-${id}`, organizationId, userId: id, role })))
    await tx.execute(makeOrders('org-north', 'N-', count))
    await tx.execute(makeOrders('org-south', 'S-', 50))
  })
  await db.execute(sql`analyze orders`)
  return true
}

if (import.meta.main) {
  console.log(
    (await seed()) ? `Seeded. Sign in as admin@example.com or member@example.com, password ${PASSWORD}` : 'The database already has data: nothing to seed.',
  )
  await pool.end()
}
