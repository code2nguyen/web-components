'use client'

import { passkeyClient } from '@better-auth/passkey/client'
import { createAuthClient } from 'better-auth/react'
import { emailOTPClient, organizationClient } from 'better-auth/client/plugins'
import { accessControl, roles } from './permissions'

export const authClient = createAuthClient({
  // A request that could not be sent is an `error` like the others, not a rejection.
  fetchOptions: { customFetchImpl: (input, init) => fetch(input, init).catch(() => new Response(null, { status: 503 })) },
  plugins: [emailOTPClient(), passkeyClient(), organizationClient({ ac: accessControl, roles })],
})

/** What to tell the user, or `undefined` when all went well. */
export function problem({ error }: { error: { message?: string; status?: number } | null }): string | undefined {
  if (!error) return undefined
  if (error.status === 429) return 'Too many attempts. Wait a minute, then try again.'
  return error.message || 'The server could not be reached. Check your connection and try again.'
}
