/**
 * What each role may do. The server asks before every action; the interface reads the same table to hide what would be
 * refused, which is a courtesy and protects nothing.
 *
 * Roles: `member` works with orders, `admin` also imports them and manages the members. (`owner` is Better Auth's
 * name for whoever created the organization: an admin who cannot be removed.)
 */
import { createAccessControl } from 'better-auth/plugins/access'
import { adminAc, defaultStatements, memberAc, ownerAc } from 'better-auth/plugins/organization/access'

export const accessControl = createAccessControl({ ...defaultStatements, order: ['read', 'update', 'import'] })
export const roles = {
  owner: accessControl.newRole({ ...ownerAc.statements, order: ['read', 'update', 'import'] }),
  admin: accessControl.newRole({ ...adminAc.statements, order: ['read', 'update', 'import'] }),
  member: accessControl.newRole({ ...memberAc.statements, order: ['read', 'update'] }),
}
export type Role = keyof typeof roles

const GRANTS = {
  member: ['order:read', 'order:update'],
  admin: ['order:read', 'order:update', 'order:import', 'member:manage'],
  owner: ['order:read', 'order:update', 'order:import', 'member:manage'],
} as const
export type Permission = (typeof GRANTS)['owner'][number]

export const can = (role: string, permission: Permission): boolean =>
  Object.hasOwn(GRANTS, role) && (GRANTS[role as Role] as readonly Permission[]).includes(permission)
