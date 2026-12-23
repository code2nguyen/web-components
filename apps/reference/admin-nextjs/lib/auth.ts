import { passkey } from '@better-auth/passkey'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { APIError } from 'better-auth/api'
import { emailOTP, organization } from 'better-auth/plugins'
import { and, asc, eq, gt } from 'drizzle-orm'
import { db, schema } from '../db/client.ts'
import { setting } from './env.ts'
import { sendMail } from './mail.ts'
import { accessControl, roles } from './permissions.ts'
import { IDLE_SECONDS, REFRESH_SECONDS } from './session-config.ts'

// The build only needs an address that parses.
const baseURL = setting('BETTER_AUTH_URL') || 'http://localhost'

async function isInvited(email: string): Promise<boolean> {
  const { invitation } = schema
  const [found] = await db
    .select({ id: invitation.id })
    .from(invitation)
    .where(and(eq(invitation.email, email.toLowerCase()), eq(invitation.status, 'pending'), gt(invitation.expiresAt, new Date())))
    .limit(1)
  return Boolean(found)
}

async function isUser(email: string): Promise<boolean> {
  const [found] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email.toLowerCase())).limit(1)
  return Boolean(found)
}

export const auth = betterAuth({
  appName: 'Orders',
  baseURL,
  secret: setting('BETTER_AUTH_SECRET') || 'only while the app is built, no session is signed with it',
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  // A session ends after IDLE_SECONDS without activity. The browser reports activity: see components/SessionGuard.tsx.
  session: { expiresIn: IDLE_SECONDS, updateAge: REFRESH_SECONDS },
  emailAndPassword: {
    enabled: true,
    // Nobody creates an account with a password: an invited person proves their address with a code first.
    disableSignUp: true,
    minPasswordLength: 12,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: ({ user, url }) =>
      sendMail({
        recipient: user.email,
        subject: 'Reset your password',
        body: `Choose a new password:\n${url}\n\nIf you did not ask for this, ignore this email.`,
      }),
  },
  plugins: [
    emailOTP({
      allowedAttempts: 5,
      storeOTP: 'hashed',
      // Silent about an address nobody knows: a stranger gets no mail, and the page cannot tell who has an account.
      sendVerificationOTP: async ({ email, otp }) => {
        if ((await isUser(email)) || (await isInvited(email)))
          await sendMail({ recipient: email, subject: 'Your sign-in code', body: `${otp}\n\nIt works once, for 5 minutes.` })
      },
    }),
    passkey({ rpName: 'Orders' }),
    organization({
      ac: accessControl,
      roles,
      allowUserToCreateOrganization: false,
      cancelPendingInvitationsOnReInvite: true,
      requireEmailVerificationOnInvitation: true,
      sendInvitationEmail: ({ id, email, organization, inviter }) =>
        sendMail({
          recipient: email,
          subject: `Join ${organization.name}`,
          body: `${inviter.user.name} invites you to ${organization.name}:\n${baseURL}/invite/${id}`,
        }),
    }),
  ],
  databaseHooks: {
    user: {
      create: {
        // A code signs up whoever asks for one. Only an invited address may become a user.
        before: async (user) => {
          if (!(await isInvited(user.email))) throw new APIError('FORBIDDEN', { message: 'This address has no invitation.' })
          return { data: { ...user, name: user.name || user.email.split('@')[0] } }
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const [membership] = await db
            .select({ id: schema.member.organizationId })
            .from(schema.member)
            .where(eq(schema.member.userId, session.userId))
            .orderBy(asc(schema.member.createdAt))
            .limit(1)
          return { data: { ...session, activeOrganizationId: membership?.id ?? null } }
        },
      },
    },
  },
})
