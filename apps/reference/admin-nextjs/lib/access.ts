import { and, eq } from 'drizzle-orm'
import { db, schema } from '../db/client.ts'
import { auth } from './auth.ts'
import { HttpError } from './http.ts'
import { can, type Permission } from './permissions.ts'

export interface Viewer {
  userId: string
  name: string
  email: string
  organizationId: string
  organizationName: string
  role: string
}

/**
 * Who asks, or `null`. The role is read from the database each time, so a member who was removed or demoted loses their
 * rights at their next request, not when their session ends.
 *
 * `disableRefresh`: prolonging the session also moves the expiry of its cookie, which a page or a route of ours does not
 * send. The database would then outlive the cookie, and an active user be signed out. Only `/api/auth` prolongs it.
 */
export async function getViewer(headers: Headers): Promise<Viewer | null> {
  const session = await auth.api.getSession({ headers, query: { disableRefresh: true } })
  const organizationId = session?.session.activeOrganizationId
  if (!session || !organizationId) return null
  const [membership] = await db
    .select({ role: schema.member.role, organizationName: schema.organization.name })
    .from(schema.member)
    .innerJoin(schema.organization, eq(schema.organization.id, schema.member.organizationId))
    .where(and(eq(schema.member.organizationId, organizationId), eq(schema.member.userId, session.user.id)))
    .limit(1)
  return membership ? { userId: session.user.id, name: session.user.name, email: session.user.email, organizationId, ...membership } : null
}

/** For route handlers: a 401 without a session, a 403 without the permission. */
export async function requireViewer(request: Request, permission: Permission): Promise<Viewer> {
  const viewer = await getViewer(request.headers)
  if (!viewer) throw new HttpError(401, 'Sign in to continue.')
  if (!can(viewer.role, permission)) throw new HttpError(403, 'Your role does not allow this.')
  return viewer
}
