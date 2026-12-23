'use client'

import { useState } from 'react'
import { authClient, problem } from '@/lib/auth-client'
import { Brand } from './Brand'
import { SubmitForm } from './SubmitForm'

type Mode = 'password' | 'code' | 'reset'
const SUBTITLES: Record<Mode, string> = {
  password: 'Sign in to manage your orders.',
  code: 'We send a 6-digit code to your address: no password needed.',
  reset: 'We send you a link to choose a new one.',
}
const enter = () => location.assign('/orders')

export function SignIn({ notice }: Readonly<{ notice?: string }>) {
  const [mode, setMode] = useState<Mode>('password')
  const [email, setEmail] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [message, setMessage] = useState<{ text: string; tone: 'error' | 'success' | 'info' } | undefined>(notice ? { text: notice, tone: 'info' } : undefined)

  const fail = (text: string) => setMessage({ text, tone: 'error' })
  const change = (next: Mode) => {
    setMode(next)
    setCodeSent(false)
    setMessage(undefined)
  }

  const withPassword = async ({ email, password }: Record<string, string>) => {
    setEmail(email)
    const failure = problem(await authClient.signIn.email({ email, password }))
    if (failure) fail(failure)
    else enter()
  }
  const sendCode = async ({ email }: Record<string, string>) => {
    setEmail(email)
    const failure = problem(await authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' }))
    if (failure) return fail(failure)
    setCodeSent(true)
    setMessage({ text: `If ${email} has an account, a code is on its way.`, tone: 'success' })
  }
  const withCode = async ({ otp }: Record<string, string>) => {
    const failure = problem(await authClient.signIn.emailOtp({ email, otp }))
    if (failure) fail(failure)
    else enter()
  }
  const reset = async ({ email }: Record<string, string>) => {
    setEmail(email)
    const failure = problem(await authClient.requestPasswordReset({ email, redirectTo: '/reset-password' }))
    if (failure) fail(failure)
    // The same words whether or not the address is known: the page must not tell who has an account.
    else setMessage({ text: `If ${email} has an account, a link to choose a new password is on its way.`, tone: 'success' })
  }
  const withPasskey = async () => {
    const failure = problem((await authClient.signIn.passkey()) as Parameters<typeof problem>[0])
    if (failure) fail(failure)
    else enter()
  }

  const emailField = (
    <c2-form-field label="Email">
      <c2-text-field name="email" type="email" autocomplete="username webauthn" required value={email}></c2-text-field>
    </c2-form-field>
  )
  return (
    <main className="auth">
      <div className="auth__heading">
        <Brand name="Orders" />
        <h1>{mode === 'reset' ? 'Reset your password' : 'Welcome back'}</h1>
        <p className="muted">{SUBTITLES[mode]}</p>
      </div>
      {message && <c2-banner variant={message.tone} message={message.text} callout role={message.tone === 'error' ? 'alert' : 'status'}></c2-banner>}
      {mode === 'password' && (
        <SubmitForm key="password" onSubmit={withPassword}>
          {emailField}
          <div className="auth__password">
            <c2-form-field label="Password">
              <c2-password-field name="password" autocomplete="current-password" required></c2-password-field>
            </c2-form-field>
            <c2-link-button onClick={() => change('reset')}>Forgot your password?</c2-link-button>
          </div>
          <c2-button className="button-wide" type="submit">
            Sign in
          </c2-button>
        </SubmitForm>
      )}
      {mode === 'code' && !codeSent && (
        <SubmitForm key="address" onSubmit={sendCode}>
          {emailField}
          <c2-button className="button-wide" type="submit">
            Email me a code
          </c2-button>
        </SubmitForm>
      )}
      {mode === 'code' && codeSent && (
        <SubmitForm key="code" onSubmit={withCode}>
          <c2-form-field label="6-digit code">
            <c2-otp-input name="otp" length={6} required></c2-otp-input>
          </c2-form-field>
          <c2-button className="button-wide" type="submit">
            Sign in
          </c2-button>
        </SubmitForm>
      )}
      {mode === 'reset' && (
        <SubmitForm key="reset" onSubmit={reset}>
          {emailField}
          <c2-button className="button-wide" type="submit">
            Send the link
          </c2-button>
        </SubmitForm>
      )}
      {mode === 'reset' ? (
        <c2-link-button className="auth__back" onClick={() => change('password')}>
          Back to signing in
        </c2-link-button>
      ) : (
        <>
          <p className="or">or</p>
          <div className="stack stack--tight">
            <c2-button className="button-outline button-wide" onClick={() => void withPasskey()}>
              <c2-feather-key slot="prefix-icon"></c2-feather-key>
              Use a passkey
            </c2-button>
            {mode === 'password' ? (
              <c2-button className="button-outline button-wide" onClick={() => change('code')}>
                <c2-feather-mail slot="prefix-icon"></c2-feather-mail>
                Email me a code
              </c2-button>
            ) : (
              <c2-button className="button-outline button-wide" onClick={() => change('password')}>
                <c2-feather-lock slot="prefix-icon"></c2-feather-lock>
                Use a password
              </c2-button>
            )}
          </div>
        </>
      )}
    </main>
  )
}
