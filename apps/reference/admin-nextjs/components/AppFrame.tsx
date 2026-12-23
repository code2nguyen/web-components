'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { authClient, problem as problemOf } from '@/lib/auth-client'
import { ROLES } from '@/lib/format'
import { can } from '@/lib/permissions'
import { Brand } from './Brand'
import { useCustomEvent } from './c2n/useCustomEvent'
import { SessionGuard } from './SessionGuard'

/** Follows the links of c2 elements without a page load. Their `<a>` is in a shadow root, where Next.js's `Link` cannot be. */
function useSoftNavigation() {
  const router = useRouter()
  useEffect(() => {
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement)
      if (!link?.href || link.origin !== location.origin || (link.target && link.target !== '_self') || link.hasAttribute('download')) return
      // A form with unsaved changes asks before the page is left, which only a page load triggers.
      if ([...document.querySelectorAll('c2-form[warn-unsaved]')].some((form) => (form as HTMLElementTagNameMap['c2-form']).dirty)) return
      // A link to a place in this page is the browser's.
      if (link.hash && link.pathname === location.pathname) return
      event.preventDefault()
      router.push(link.pathname + link.search + link.hash)
    }
    document.addEventListener('click', follow)
    return () => document.removeEventListener('click', follow)
  }, [router])
}

interface Props {
  viewer: { name: string; role: string; organizationName: string }
  idleSeconds: number
  refreshSeconds: number
  children: ReactNode
}

export function AppFrame({ viewer, idleSeconds, refreshSeconds, children }: Readonly<Props>) {
  useSoftNavigation()
  const path = usePathname()
  const menu = useRef<HTMLElementTagNameMap['c2-menu']>(null)
  const [failure, setFailure] = useState<string>()
  const current = (href: string) => path.startsWith(href) || undefined
  useEffect(() => setFailure(undefined), [path])
  const signOut = async () => {
    setFailure(undefined)
    const problem = problemOf(await authClient.signOut())
    if (problem) setFailure(`You are still signed in. ${problem}`)
    else location.assign('/sign-in')
  }
  useCustomEvent(menu, 'menu-select', ({ detail }) => {
    if (detail.value === 'sign-out') void signOut()
  })
  return (
    <c2-app-shell className="shell" layout="navigation-first" scrolling="main" tablet-mode="over" close-on-navigate navigation-label="Main">
      <a slot="navigation-header" className="shell__brand navy" href="/orders">
        <Brand name={viewer.organizationName} detail="Order management" />
      </a>
      <c2-list slot="navigation" className="shell__navigation navy">
        <h2>Sales</h2>
        <c2-list-item href="/orders" current={current('/orders')}>
          <c2-feather-shopping-bag slot="prefix-icon"></c2-feather-shopping-bag>
          Orders
        </c2-list-item>
        {can(viewer.role, 'order:import') && (
          <c2-list-item href="/import" current={current('/import')}>
            <c2-feather-upload slot="prefix-icon"></c2-feather-upload>
            Import
          </c2-list-item>
        )}
        <h2>Organization</h2>
        <c2-list-item href="/members" current={current('/members')}>
          <c2-feather-users slot="prefix-icon"></c2-feather-users>
          Members
        </c2-list-item>
        <c2-list-item href="/account" current={current('/account')}>
          <c2-feather-shield slot="prefix-icon"></c2-feather-shield>
          Your account
        </c2-list-item>
      </c2-list>
      <div slot="navigation-footer" className="shell__user navy">
        <c2-menu ref={menu} placement="top-start" aria-label="Your account">
          <c2-button slot="trigger" className="user-button" aria-label={`${viewer.name}, account menu`}>
            <c2-avatar slot="prefix-icon" name={viewer.name} initial-count={2} auto-color aria-hidden="true"></c2-avatar>
            <span className="user-button__text">
              <strong>{viewer.name}</strong>
              <small>{ROLES[viewer.role] ?? viewer.role}</small>
            </span>
            <c2-feather-more-horizontal slot="suffix-icon"></c2-feather-more-horizontal>
          </c2-button>
          <c2-menu-item href="/account">
            <c2-feather-shield slot="prefix-icon"></c2-feather-shield>
            Security and sessions
          </c2-menu-item>
          <hr />
          <c2-menu-item value="sign-out">
            <c2-feather-log-out slot="prefix-icon"></c2-feather-log-out>
            Sign out
          </c2-menu-item>
        </c2-menu>
        <c2-theme-select storage-key="orders-theme" theme-attribute="data-theme"></c2-theme-select>
      </div>
      <c2-header slot="header" className="shell__header">
        <c2-app-shell-toggle slot="brand"></c2-app-shell-toggle>
        <span slot="brand" className="shell__organization">
          {viewer.organizationName}
        </span>
      </c2-header>
      {failure && <c2-banner variant="error" message={failure} role="alert"></c2-banner>}
      {children}
      <SessionGuard idleSeconds={idleSeconds} refreshSeconds={refreshSeconds} />
    </c2-app-shell>
  )
}
