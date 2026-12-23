import type { ReactNode } from 'react'
import { AppFrame } from '@/components/AppFrame'
import { currentViewer } from '@/lib/page-access'
import { IDLE_SECONDS, REFRESH_SECONDS } from '@/lib/session-config'

export default async function AppLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { name, role, organizationName } = await currentViewer()
  return (
    <AppFrame viewer={{ name, role, organizationName }} idleSeconds={IDLE_SECONDS} refreshSeconds={REFRESH_SECONDS}>
      {children}
    </AppFrame>
  )
}
