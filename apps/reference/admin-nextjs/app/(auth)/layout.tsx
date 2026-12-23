import type { ReactNode } from 'react'
import { Brand } from '@/components/Brand'

/** The pages before signing in: what the app is on one side, on a wide screen, and the form on the other. */
export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="auth-split">
      <aside className="auth-panel navy" aria-label="About Orders">
        <Brand name="Orders" />
        <div className="auth-panel__pitch">
          <p className="auth-panel__title">Every order, from the first draft to the parcel leaving.</p>
          <ul>
            <li>
              <c2-feather-package aria-hidden="true"></c2-feather-package>
              See what is paid and waits to be shipped
            </li>
            <li>
              <c2-feather-upload aria-hidden="true"></c2-feather-upload>
              Bring in a spreadsheet, and know which rows were refused
            </li>
            <li>
              <c2-feather-users aria-hidden="true"></c2-feather-users>
              Work on the same order without losing each other’s words
            </li>
          </ul>
        </div>
        <p className="auth-panel__foot">A reference application, built with c2n.</p>
      </aside>
      {children}
    </div>
  )
}
