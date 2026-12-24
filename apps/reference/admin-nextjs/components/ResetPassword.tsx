'use client'

import { useState } from 'react'
import { authClient, problem } from '@/lib/auth-client'
import { SubmitForm } from './SubmitForm'

export function ResetPassword({ token }: Readonly<{ token?: string }>) {
  const [message, setMessage] = useState<string>()
  if (!token) {
    return (
      <main className="auth">
        <c2-status-panel status="error" heading="This link has expired" description="A reset link works once, for an hour." heading-level={1}>
          <c2-link-button slot="actions" href="/sign-in">
            Ask for another one
          </c2-link-button>
        </c2-status-panel>
      </main>
    )
  }
  const save = async ({ password }: Record<string, string>) => {
    const failure = problem(await authClient.resetPassword({ token, newPassword: password }))
    if (failure) setMessage(failure)
    else location.assign('/sign-in?reason=reset')
  }
  return (
    <main className="auth">
      <h1>Choose a new password</h1>
      {message && <c2-banner variant="error" message={message} callout role="alert"></c2-banner>}
      <SubmitForm onSubmit={save}>
        <c2-form-field label="New password" hint="At least 12 characters. You are signed out everywhere else.">
          <c2-password-field name="password" autocomplete="new-password" minlength={12} required></c2-password-field>
        </c2-form-field>
        <c2-button className="button-wide" type="submit">
          Save
        </c2-button>
      </SubmitForm>
    </main>
  )
}
