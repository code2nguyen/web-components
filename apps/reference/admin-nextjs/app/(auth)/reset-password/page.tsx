import type { Metadata } from 'next'
import { ResetPassword } from '@/components/ResetPassword'

// The token is in the address: it must not leave in the `Referer` of a link.
export const metadata: Metadata = { title: 'New password', referrer: 'no-referrer' }

export default async function ResetPasswordPage({ searchParams }: Readonly<{ searchParams: Promise<{ token?: string | string[] }> }>) {
  const { token } = await searchParams
  return <ResetPassword token={typeof token === 'string' ? token : undefined} />
}
