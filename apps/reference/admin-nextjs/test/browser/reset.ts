/** Empties and seeds the test database, and leaves a signed-in browser state per role for the tests. */
import { signIn } from '../integration/setup.ts'
import { mkdir, writeFile } from 'node:fs/promises'

await mkdir('test-results', { recursive: true })
for (const role of ['admin', 'member']) {
  const { cookies } = await signIn(`${role}@example.com`)
  const state = [...cookies].map(([name, value]) => ({
    name,
    value,
    domain: 'localhost',
    path: '/',
    expires: -1,
    httpOnly: true,
    secure: false,
    sameSite: 'Lax',
  }))
  await writeFile(`test-results/${role}.json`, JSON.stringify({ cookies: state, origins: [] }))
}

const { pool } = await import('../../db/client.ts')
await pool.end()
