/** A setting the app cannot run without. `next build` loads the routes too, and has none of them: it gets an empty text. */
export function setting(name: 'DATABASE_URL' | 'BETTER_AUTH_URL' | 'BETTER_AUTH_SECRET'): string {
  const value = process.env[name]
  if (value) return value
  if (process.env.NEXT_PHASE === 'phase-production-build') return ''
  throw new Error(`${name} is not set. Copy .env.example to .env, or run \`pnpm run start:local\`.`)
}
