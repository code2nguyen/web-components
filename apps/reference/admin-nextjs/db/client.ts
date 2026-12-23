import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { setting } from '../lib/env.ts'
import * as auth from './auth-schema.ts'
import * as app from './schema.ts'

// `next dev` reloads this module at each change: without the global, each reload would leave ten connections open.
const store = globalThis as typeof globalThis & { referencePool?: pg.Pool }
export const pool = (store.referencePool ??= new pg.Pool({ connectionString: setting('DATABASE_URL'), max: 10 }))

export const schema = { ...auth, ...app }
export const db = drizzle({ client: pool, schema })
