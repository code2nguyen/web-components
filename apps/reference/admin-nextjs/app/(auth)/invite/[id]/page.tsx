import { and, eq, gt } from 'drizzle-orm'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { AcceptInvitation } from '@/components/AcceptInvitation'
import { db, schema } from '@/db/client'
import { auth } from '@/lib/auth'

export const metadata: Metadata = { title: 'Invitation', referrer: 'no-referrer' }

export default async function InvitePage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params
  // The id was sent to the address it names, and cannot be guessed: whoever has it may read who was invited.
  const [invitation] = await db
    .select({ email: schema.invitation.email, organization: schema.organization.name })
    .from(schema.invitation)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.invitation.organizationId))
    .where(and(eq(schema.invitation.id, id), eq(schema.invitation.status, 'pending'), gt(schema.invitation.expiresAt, new Date())))
    .limit(1)
  if (!invitation) {
    return (
      <main className="auth">
        <c2-status-panel
          status="error"
          heading="This invitation is no longer valid"
          description="It was used, cancelled or has expired. Ask for another one."
          heading-level={1}
        ></c2-status-panel>
      </main>
    )
  }
  const session = await auth.api.getSession({ headers: await headers(), query: { disableRefresh: true } })
  return <AcceptInvitation id={id} {...invitation} signedInAs={session?.user.email} />
}
