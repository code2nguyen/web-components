'use client'

import { useCallback, useEffect, useState } from 'react'
import { authClient, problem } from '@/lib/auth-client'

interface Entry {
  kind: 'passkey' | 'computer' | 'phone'
  id: string
  title: string
  detail: string
  current?: boolean
  remove?: () => Promise<unknown>
}
const when = (date: Date | string | null | undefined) =>
  date ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date)) : 'unknown'
/** "Firefox on Linux": enough to tell one's own devices apart. */
function device(userAgent: string | null | undefined): string {
  const agent = userAgent ?? ''
  const name = [
    ['Edg', 'Edge'],
    ['Firefox', 'Firefox'],
    ['Chrome', 'Chrome'],
    ['Safari', 'Safari'],
  ].find(([key]) => agent.includes(key))?.[1]
  const system = [
    ['iPhone', 'iPhone'],
    ['iPad', 'iPad'],
    ['Android', 'Android'],
    ['Windows', 'Windows'],
    ['Mac', 'macOS'],
    ['Linux', 'Linux'],
  ].find(([key]) => agent.includes(key))?.[1]
  return [name ?? 'Unknown browser', system].filter(Boolean).join(' on ')
}

function Entries({ entries, action }: Readonly<{ entries: Entry[]; action: string }>) {
  return (
    <ul className="entries">
      {entries.map(({ id, kind, title, detail, current, remove }) => (
        <li key={id} className="entry">
          <span className="entry__icon">
            {kind === 'passkey' ? (
              <c2-feather-key aria-hidden="true"></c2-feather-key>
            ) : kind === 'phone' ? (
              <c2-feather-smartphone aria-hidden="true"></c2-feather-smartphone>
            ) : (
              <c2-feather-monitor aria-hidden="true"></c2-feather-monitor>
            )}
          </span>
          <div className="entry__text">
            <strong>{title}</strong>
            <span className="muted">{detail}</span>
          </div>
          {current && <c2-badge tone="success">This device</c2-badge>}
          {remove && (
            <c2-button className="button-outline" aria-label={`${action} ${title}`} onClick={() => void remove()}>
              {action}
            </c2-button>
          )}
        </li>
      ))}
    </ul>
  )
}

export function Account() {
  const [sessions, setSessions] = useState<Entry[]>()
  const [passkeys, setPasskeys] = useState<Entry[]>()
  const [message, setMessage] = useState<string>()

  const load = useCallback(async () => {
    const [current, all, keys] = await Promise.all([authClient.getSession(), authClient.listSessions(), authClient.passkey.listUserPasskeys()])
    const failure = problem(current) ?? problem(all) ?? problem(keys)
    if (failure) return setMessage(failure)
    const after = (call: () => Promise<unknown>) => async () => {
      setMessage(problem((await call()) as Parameters<typeof problem>[0]))
      await load()
    }
    setSessions(
      all.data?.map(({ id, token, userAgent, updatedAt }) => {
        const here = id === current.data?.session.id
        return {
          id,
          kind: /iPhone|iPad|Android/.test(userAgent ?? '') ? ('phone' as const) : ('computer' as const),
          title: device(userAgent),
          detail: `Last active ${when(updatedAt)}`,
          current: here,
          remove: here ? undefined : after(() => authClient.revokeSession({ token })),
        }
      }),
    )
    setPasskeys(
      keys.data?.map(({ id, name, createdAt }) => ({
        id,
        kind: 'passkey' as const,
        title: name || 'Passkey',
        detail: `Added ${when(createdAt)}`,
        remove: after(() => authClient.passkey.deletePasskey({ id })),
      })),
    )
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const addPasskey = async () => {
    const result = await authClient.passkey.addPasskey({ name: device(navigator.userAgent) })
    setMessage(problem(result as Parameters<typeof problem>[0]))
    await load()
  }
  const endOthers = async () => {
    setMessage(problem(await authClient.revokeOtherSessions()))
    await load()
  }

  return (
    <>
      {message && <c2-banner variant="error" message={message} callout role="alert"></c2-banner>}
      <section className="panel" aria-labelledby="passkeys">
        <div className="panel__head">
          <div>
            <h2 id="passkeys" className="panel__title">
              Passkeys
            </h2>
            <p className="muted">Sign in with your fingerprint, your face or the PIN of your device, without a password.</p>
          </div>
          <c2-button className="button-outline" onClick={() => void addPasskey()}>
            <c2-feather-plus slot="prefix-icon"></c2-feather-plus>
            Add a passkey
          </c2-button>
        </div>
        {passkeys?.length ? <Entries entries={passkeys} action="Delete" /> : <p className="panel__empty muted">{passkeys ? 'No passkey yet.' : 'Loading…'}</p>}
      </section>
      <section className="panel" aria-labelledby="sessions">
        <div className="panel__head">
          <div>
            <h2 id="sessions" className="panel__title">
              Where you are signed in
            </h2>
            <p className="muted">Sign out a device you do not know or no longer use.</p>
          </div>
          {sessions && sessions.length > 1 && (
            <c2-button className="button-outline" onClick={() => void endOthers()}>
              Sign out everywhere else
            </c2-button>
          )}
        </div>
        {sessions ? <Entries entries={sessions} action="Sign out" /> : <p className="panel__empty muted">Loading…</p>}
      </section>
    </>
  )
}
