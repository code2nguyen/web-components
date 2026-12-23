/** Points the app at the test database, emptied and seeded again. Imported first, before anything that reads the environment. */
import pg from 'pg'

const url = process.env.TEST_DATABASE_URL ?? 'postgres://admin:admin@127.0.0.1:5433/admin_test'
// It drops everything: never the database someone works in.
if (!new URL(url).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL must name a database that ends with "_test".')
process.env.DATABASE_URL = url
process.env.BETTER_AUTH_URL = 'http://localhost:3000'
process.env.BETTER_AUTH_SECRET = 'only-for-the-tests-of-this-app-0123456789'
process.env.MAIL_OUTBOX = '1'

const client = new pg.Client({ connectionString: url })
await client.connect()
await client.query('drop schema public cascade; drop schema if exists drizzle cascade; create schema public')
await client.end()

const { migrate } = await import('drizzle-orm/node-postgres/migrator')
const { db } = await import('../../db/client.ts')
const { seed, PASSWORD } = await import('../../scripts/seed.ts')
await migrate(db, { migrationsFolder: new URL('../../db/migrations', import.meta.url).pathname })
await seed(3000)

export const ORIGIN = 'http://localhost:3000'

/** A browser, as far as the server can tell: it keeps its cookies and names its origin. */
export function browser() {
  const cookies = new Map<string, string>()
  return {
    cookies,
    request(path: string, { method = 'GET', body, headers }: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
      return new Request(new URL(path, ORIGIN), {
        method,
        headers: {
          origin: ORIGIN,
          cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; '),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
      })
    },
    keep(response: Response) {
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(';')
        const at = pair.indexOf('=')
        if (/max-age=0/i.test(cookie)) cookies.delete(pair.slice(0, at))
        else cookies.set(pair.slice(0, at), pair.slice(at + 1))
      }
      return response
    },
    async auth(path: string, body?: unknown) {
      const { auth } = await import('../../lib/auth.ts')
      return this.keep(await auth.handler(this.request(`/api/auth/${path}`, body === undefined ? {} : { method: 'POST', body })))
    },
  }
}

export async function signIn(email: string) {
  const client = browser()
  const response = await client.auth('sign-in/email', { email, password: PASSWORD })
  if (!response.ok) throw new Error(`Sign-in failed: ${response.status} ${await response.text()}`)
  return client
}

export async function lastMail(recipient: string): Promise<{ subject: string; body: string }> {
  const { pool } = await import('../../db/client.ts')
  const { rows } = await pool.query('select subject, body from outbox where recipient = $1 order by id desc limit 1', [recipient])
  return rows[0]
}
