import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { getViewer, type Viewer } from './access.ts'
import { auth } from './auth.ts'
import { can, type Permission } from './permissions.ts'

/**
 * Who opens the page. Every page calls it, not only the layout: Next.js keeps a layout while the user moves between its
 * pages, so a check there does not run again. `cache` makes it one query per request.
 */
export const currentViewer = cache(async (): Promise<Viewer> => {
  const requestHeaders = await headers()
  const viewer = await getViewer(requestHeaders)
  if (viewer) return viewer
  const session = await auth.api.getSession({ headers: requestHeaders, query: { disableRefresh: true } })
  redirect(session ? '/sign-in?reason=no-access' : '/sign-in')
})

/** For a page that not every role may open: the others get a 404. */
export async function viewerWith(permission: Permission): Promise<Viewer> {
  const viewer = await currentViewer()
  if (!can(viewer.role, permission)) notFound()
  return viewer
}
