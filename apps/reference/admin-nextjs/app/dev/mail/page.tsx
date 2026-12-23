import { desc } from 'drizzle-orm'
import type { Metadata } from 'next'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { db, schema } from '@/db/client'
import { outboxEnabled } from '@/lib/mail'

export const metadata: Metadata = { title: 'Mail', referrer: 'no-referrer' }

const linked = (body: string) =>
  body.split(/(https?:\/\/\S+)/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part}>
        {part}
      </a>
    ) : (
      part
    ),
  )

/** The emails kept by MAIL_OUTBOX=1, in place of a mailbox. It does not exist without it. */
export default async function MailPage() {
  // Read at each request, not when the app is built.
  await connection()
  if (!outboxEnabled()) notFound()
  const mails = await db.select().from(schema.outbox).orderBy(desc(schema.outbox.id)).limit(20)
  return (
    <main className="page page--narrow">
      <h1>Mail</h1>
      <p className="muted">Emails kept on this computer because MAIL_OUTBOX is set. Nothing was sent.</p>
      {mails.map(({ id, recipient, subject, body }) => (
        <c2-card key={id}>
          <h2 className="section-title">{subject}</h2>
          <p className="muted">To {recipient}</p>
          <p className="mail">{linked(body)}</p>
        </c2-card>
      ))}
    </main>
  )
}
