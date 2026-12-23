/** Next.js calls it when the server starts: a missing setting stops it here, not at the first visitor. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { setting } = await import('./lib/env.ts')
  for (const name of ['DATABASE_URL', 'BETTER_AUTH_URL', 'BETTER_AUTH_SECRET'] as const) setting(name)
}
