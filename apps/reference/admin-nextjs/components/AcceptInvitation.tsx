'use client'

import { useState } from 'react'
import { authClient, problem } from '@/lib/auth-client'
import { SubmitForm } from './SubmitForm'

/** An invited person proves the address is theirs with a code, which also creates their account, then joins. */
export function AcceptInvitation({ id, email, organization, signedInAs }: Readonly<{ id: string; email: string; organization: string; signedInAs?: string }>) {
  const [codeSent, setCodeSent] = useState(false)
  const [message, setMessage] = useState<string>()

  const join = async () => {
    const failure = problem(await authClient.organization.acceptInvitation({ invitationId: id }))
    if (failure) setMessage(failure)
    else location.assign('/orders')
  }
  const send = async () => {
    const failure = problem(await authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' }))
    setMessage(failure)
    setCodeSent(!failure)
  }
  const verify = async ({ otp }: Record<string, string>) => {
    const failure = problem(await authClient.signIn.emailOtp({ email, otp }))
    if (failure) setMessage(failure)
    else await join()
  }

  const signOut = async () => {
    const failure = problem(await authClient.signOut())
    if (failure) setMessage(failure)
    else location.reload()
  }

  const other = signedInAs && signedInAs.toLowerCase() !== email.toLowerCase()
  return (
    <main className="auth">
      <h1>Join {organization}</h1>
      {message && <c2-banner variant="error" message={message} callout role="alert"></c2-banner>}
      {other ? (
        <>
          <p>
            This invitation is for {email}, and you are signed in as {signedInAs}.
          </p>
          <c2-button className="button-wide" onClick={() => void signOut()}>
            Sign out
          </c2-button>
        </>
      ) : signedInAs ? (
        <c2-button className="button-wide" onClick={() => void join()}>
          Join
        </c2-button>
      ) : codeSent ? (
        <SubmitForm onSubmit={verify}>
          <c2-form-field label="6-digit code" hint={`Sent to ${email}`}>
            <c2-otp-input name="otp" length={6} required></c2-otp-input>
          </c2-form-field>
          <c2-button className="button-wide" type="submit">
            Join
          </c2-button>
        </SubmitForm>
      ) : (
        <>
          <p>We send a code to {email} to check that it is yours.</p>
          <c2-button className="button-wide" onClick={() => void send()}>
            Send the code
          </c2-button>
        </>
      )}
    </main>
  )
}
