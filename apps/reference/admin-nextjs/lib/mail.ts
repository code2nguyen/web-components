import { db, schema } from '../db/client.ts'

export const outboxEnabled = () => process.env.MAIL_OUTBOX === '1'

/** Replace this with your provider. Nothing is logged: a code or a reset link in a log signs its reader in. */
export async function sendMail(mail: { recipient: string; subject: string; body: string }): Promise<void> {
  if (!outboxEnabled()) throw new Error('No email provider: write one in lib/mail.ts, or set MAIL_OUTBOX=1 on your own computer.')
  await db.insert(schema.outbox).values(mail)
}
