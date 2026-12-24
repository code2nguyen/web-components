'use client'

import type { ReactNode } from 'react'
import { useRef } from 'react'
import { useCustomEvent } from './c2n/useCustomEvent'

/**
 * A `c2-form` whose valid submits go to `onSubmit`, with the fields as text. The form stays busy until it resolves; if
 * it throws `{ field: message }`, the messages show on their fields, or above the form when no field has the name.
 */
export function SubmitForm({ onSubmit, children }: Readonly<{ onSubmit: (values: Record<string, string>) => Promise<unknown>; children: ReactNode }>) {
  const ref = useRef<HTMLElementTagNameMap['c2-form']>(null)
  useCustomEvent(ref, 'valid-submit', ({ detail }) => {
    detail.waitUntil(onSubmit(Object.fromEntries([...detail.formData].map(([name, value]) => [name, String(value)]))))
  })
  return (
    <c2-form ref={ref}>
      <form className="stack" noValidate>
        {children}
      </form>
    </c2-form>
  )
}
