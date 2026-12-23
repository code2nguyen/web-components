import { and, asc, eq, gt } from 'drizzle-orm'
import type { Metadata } from 'next'
import { Members } from '@/components/Members'
import { db, schema } from '@/db/client'
import { currentViewer } from '@/lib/page-access'
import { can } from '@/lib/permissions'

export const metadata: Metadata = { title: 'Members' }

export default async function MembersPage() {
  const { userId, organizationId, organizationName, role } = await currentViewer()
  const manage = can(role, 'member:manage')
  const [members, invitations] = await Promise.all([
    db
      .select({ id: schema.member.id, userId: schema.member.userId, role: schema.member.role, name: schema.user.name, email: schema.user.email })
      .from(schema.member)
      .innerJoin(schema.user, eq(schema.user.id, schema.member.userId))
      .where(eq(schema.member.organizationId, organizationId))
      .orderBy(asc(schema.member.createdAt), asc(schema.member.id)),
    // Not even sent to someone who may not manage them: the id in an invitation is what opens it.
    manage
      ? db
          .select({ id: schema.invitation.id, email: schema.invitation.email, role: schema.invitation.role })
          .from(schema.invitation)
          .where(
            and(eq(schema.invitation.organizationId, organizationId), eq(schema.invitation.status, 'pending'), gt(schema.invitation.expiresAt, new Date())),
          )
          .orderBy(asc(schema.invitation.createdAt))
      : [],
  ])
  return (
    <div className="page page--narrow">
      <Members
        members={members}
        invitations={invitations.map((invitation) => ({ ...invitation, role: invitation.role ?? 'member' }))}
        viewerId={userId}
        organizationId={organizationId}
        organizationName={organizationName}
        manage={manage}
      />
    </div>
  )
}
