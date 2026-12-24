'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { authClient, problem } from '@/lib/auth-client'
import { ROLES } from '@/lib/format'
import { useCustomEvent } from './c2n/useCustomEvent'
import { SubmitForm } from './SubmitForm'

interface Props {
  members: { id: string; userId: string; name: string; email: string; role: string }[]
  invitations: { id: string; email: string; role: string }[]
  viewerId: string
  organizationId: string
  organizationName: string
  manage: boolean
}

function MemberMenu({
  member,
  onRole,
  onRemove,
}: Readonly<{ member: Props['members'][number]; onRole: (role: 'admin' | 'member') => void; onRemove: () => void }>) {
  const menu = useRef<HTMLElementTagNameMap['c2-menu']>(null)
  const other = member.role === 'admin' ? 'member' : 'admin'
  useCustomEvent(menu, 'menu-select', ({ detail }) => (detail.value === 'remove' ? onRemove() : onRole(other)))
  return (
    <c2-menu ref={menu} placement="bottom-end" aria-label={`Actions for ${member.name}`}>
      <c2-icon-button slot="trigger" className="icon-button" aria-label={`Actions for ${member.name}`}>
        <c2-feather-more-horizontal></c2-feather-more-horizontal>
      </c2-icon-button>
      <c2-menu-item value="role">
        <c2-feather-shield slot="prefix-icon"></c2-feather-shield>
        {other === 'admin' ? 'Make admin' : 'Make member'}
      </c2-menu-item>
      <hr />
      <c2-menu-item value="remove" destructive>
        <c2-feather-log-out slot="prefix-icon"></c2-feather-log-out>
        Remove
      </c2-menu-item>
    </c2-menu>
  )
}

export function Members({ members, invitations, viewerId, organizationId, organizationName, manage }: Readonly<Props>) {
  const router = useRouter()
  const confirm = useRef<HTMLElementTagNameMap['c2-confirm-dialog']>(null)
  const dialog = useRef<HTMLElementTagNameMap['c2-modal']>(null)
  const [asked, setAsked] = useState('')
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'success' }>()

  /** Shows how a call went, and reads the page again either way: a refusal often means the page was out of date. */
  const report = async (call: Promise<unknown>, done: string) => {
    const failure = problem((await call) as Parameters<typeof problem>[0])
    setMessage({ text: failure ?? done, tone: failure ? 'error' : 'success' })
    router.refresh()
  }
  const invite = async ({ email, role }: Record<string, string>) => {
    await report(authClient.organization.inviteMember({ email, role: role === 'admin' ? 'admin' : 'member', organizationId }), `Invitation sent to ${email}.`)
    dialog.current?.close()
  }
  const remove = async (id: string, name: string) => {
    setAsked(name)
    if (await confirm.current?.show()) await report(authClient.organization.removeMember({ memberIdOrEmail: id, organizationId }), `${name} was removed.`)
  }

  return (
    <>
      <c2-page-header>
        <h1>Members</h1>
        <span slot="description">
          {members.length} {members.length === 1 ? 'person works' : 'people work'} on the orders of {organizationName}.
        </span>
        {manage && (
          <c2-button slot="actions" onClick={() => dialog.current?.show()}>
            <c2-feather-user-plus slot="prefix-icon"></c2-feather-user-plus>
            Invite someone
          </c2-button>
        )}
      </c2-page-header>
      {message && <c2-banner variant={message.tone} message={message.text} callout role={message.tone === 'error' ? 'alert' : 'status'}></c2-banner>}
      <section className="panel" aria-labelledby="people">
        <h2 id="people" className="panel__title">
          People
        </h2>
        <ul className="entries">
          {members.map((member) => (
            <li key={member.id} className="entry">
              <c2-avatar name={member.name} initial-count={2} auto-color aria-hidden="true"></c2-avatar>
              <div className="entry__text">
                <strong>
                  {member.name}
                  {member.userId === viewerId && <span className="muted"> (you)</span>}
                </strong>
                <span className="muted">{member.email}</span>
              </div>
              <c2-badge tone={member.role === 'member' ? 'neutral' : 'primary'}>{ROLES[member.role] ?? member.role}</c2-badge>
              {manage && (
                <span className="entry__menu">
                  {member.userId !== viewerId && member.role !== 'owner' && (
                    <MemberMenu
                      member={member}
                      onRole={(role) =>
                        void report(authClient.organization.updateMemberRole({ memberId: member.id, role, organizationId }), `${member.name} has a new role.`)
                      }
                      onRemove={() => void remove(member.id, member.name)}
                    />
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      {invitations.length > 0 && (
        <section className="panel" aria-labelledby="invited">
          <h2 id="invited" className="panel__title">
            Waiting for an answer
          </h2>
          <ul className="entries">
            {invitations.map(({ id, email, role }) => (
              <li key={id} className="entry">
                <span className="entry__icon">
                  <c2-feather-mail aria-hidden="true"></c2-feather-mail>
                </span>
                <div className="entry__text">
                  <strong>{email}</strong>
                  <span className="muted">Invited as {(ROLES[role] ?? role).toLowerCase()}</span>
                </div>
                <c2-button
                  className="button-outline"
                  aria-label={`Cancel the invitation of ${email}`}
                  onClick={() => void report(authClient.organization.cancelInvitation({ invitationId: id }), `The invitation of ${email} was cancelled.`)}
                >
                  Cancel
                </c2-button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <c2-modal ref={dialog}>
        <span slot="title">Invite someone</span>
        <SubmitForm onSubmit={invite}>
          <p className="muted">They get an email with a link, and join once they have proved the address is theirs.</p>
          <c2-form-field label="Email">
            <c2-text-field name="email" type="email" required></c2-text-field>
          </c2-form-field>
          <c2-form-field label="Role" hint="An admin also imports orders and manages the members.">
            <c2-select name="role" value="member" required>
              <c2-list-item value="member">Member</c2-list-item>
              <c2-list-item value="admin">Admin</c2-list-item>
            </c2-select>
          </c2-form-field>
          <div className="row row--end">
            <c2-button className="button-outline" onClick={() => dialog.current?.close()}>
              Cancel
            </c2-button>
            <c2-button type="submit">Send the invitation</c2-button>
          </div>
        </SubmitForm>
      </c2-modal>
      <c2-confirm-dialog ref={confirm} destructive heading={`Remove ${asked}?`} message="They lose access at once." confirm-label="Remove"></c2-confirm-dialog>
    </>
  )
}
