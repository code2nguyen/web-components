'use client'

import { DataSourceError } from '@c2n/data/rest.js'

/** The `fetch` of every table and form: a session that ended leads to the sign-in page, wherever it is noticed. */
export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init)
  if (response.status === 401) location.assign('/sign-in?reason=expired')
  return response
}

/** Sends JSON. A refusal is a `DataSourceError`, so `toFormErrors` reads its `body` as it does for a table. */
export async function sendJson<T>(url: string, method: string, body: unknown): Promise<T> {
  const response = await apiFetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const answer: unknown = await response.json().catch(() => undefined)
  if (response.ok) return answer as T
  const message = (answer as { message?: unknown } | undefined)?.message
  throw new DataSourceError(typeof message === 'string' ? message : 'This could not be saved. Try again.', { status: response.status, body: answer })
}

export const messageOf = (error: unknown): string =>
  error instanceof DataSourceError && error.message ? error.message : 'The server could not be reached. Check your connection and try again.'
