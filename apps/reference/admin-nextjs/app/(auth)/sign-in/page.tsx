import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { SignIn } from '@/components/SignIn'
import { getViewer } from '@/lib/access'

export const metadata: Metadata = { title: 'Sign in' }

// The address only chooses among these: a page that shows any text it is given is a page others can write.
const NOTICES: Record<string, string> = {
  idle: 'You were signed out because you were away.',
  expired: 'Your session ended. Sign in to continue.',
  reset: 'Your password was changed. Sign in with the new one.',
  'no-access': 'Your account belongs to no organization. Ask an administrator for an invitation.',
}

export default async function SignInPage({ searchParams }: Readonly<{ searchParams: Promise<{ reason?: string | string[] }> }>) {
  if (await getViewer(await headers())) redirect('/orders')
  const { reason } = await searchParams
  return <SignIn notice={typeof reason === 'string' && Object.hasOwn(NOTICES, reason) ? NOTICES[reason] : undefined} />
}
