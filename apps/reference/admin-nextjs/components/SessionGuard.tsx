'use client'

import { SessionTimeout, type SessionExpireDetail, type SessionExtendDetail } from '@c2n/core/session-timeout.js'
import { useEffect, useRef, useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { useElementProperties } from './c2n/element-bindings'

/**
 * Warns an idle user, then signs them out, in every tab. The server ends the session by itself after `idleSeconds`:
 * this only says so before it happens, and tells the server about activity that sends no request, such as typing.
 */
export function SessionGuard({ idleSeconds, refreshSeconds }: Readonly<{ idleSeconds: number; refreshSeconds: number }>) {
  const modal = useRef<HTMLElementTagNameMap['c2-modal']>(null)
  const countdown = useRef<HTMLElementTagNameMap['c2-countdown']>(null)
  const session = useRef<SessionTimeout>(undefined)
  const [expiresAt, setExpiresAt] = useState<Date>()

  useEffect(() => {
    // The server's clock may be two intervals behind this one: it hears of activity once per interval, and prolongs the
    // session only when it did not within the last one.
    const timeout = (idleSeconds - 2 * refreshSeconds) * 1000
    const model = new SessionTimeout({ timeout, warnBefore: Math.min(60_000, timeout / 2), channel: 'orders-session' })
    session.current = model
    let refreshed = 0
    const refresh = () => {
      refreshed = Date.now()
      void authClient.getSession().then(({ data, error }) => {
        // `data` is null when the server ended the session; an error is a network that may come back.
        if (!data && !error) location.assign('/sign-in?reason=expired')
      })
    }
    model.addEventListener('change', () => setExpiresAt(model.state === 'warning' ? model.expiresAt : undefined))
    model.addEventListener('activity', () => {
      if (Date.now() - refreshed >= refreshSeconds * 1000) refresh()
    })
    model.addEventListener('extend', (event) => {
      if (!(event as CustomEvent<SessionExtendDetail>).detail.remote) refresh()
    })
    model.addEventListener('expire', (event) => {
      const { reason } = (event as CustomEvent<SessionExpireDetail>).detail
      const leave = () => location.assign(reason === 'idle' ? '/sign-in?reason=idle' : '/sign-in')
      void authClient.signOut().then(leave, leave)
    })
    model.connect()
    refresh()
    return () => model.disconnect()
  }, [idleSeconds, refreshSeconds])

  useElementProperties(modal, 'c2-modal', { open: Boolean(expiresAt) }, [expiresAt])
  useElementProperties(countdown, 'c2-countdown', { date: expiresAt }, [expiresAt])
  return (
    <c2-modal ref={modal} alert no-escape no-backdrop-close hide-close>
      <span slot="title">Are you still there?</span>
      <p>
        You will be signed out in <c2-countdown ref={countdown} display="inline" units="minutes seconds"></c2-countdown>.
      </p>
      <c2-button slot="footer" className="button-outline" onClick={() => session.current?.expire()}>
        Sign out
      </c2-button>
      <c2-button slot="footer" autoFocus onClick={() => session.current?.extend()}>
        Stay signed in
      </c2-button>
    </c2-modal>
  )
}
