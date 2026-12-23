import type { Metadata } from 'next'
import { Account } from '@/components/Account'
import { currentViewer } from '@/lib/page-access'

export const metadata: Metadata = { title: 'Your account' }

export default async function AccountPage() {
  const { name, email } = await currentViewer()
  return (
    <div className="page page--narrow">
      <c2-page-header>
        <c2-avatar slot="leading" name={name} initial-count={2} auto-color aria-hidden="true"></c2-avatar>
        <h1>{name}</h1>
        <span slot="description">{email}</span>
      </c2-page-header>
      <Account />
    </div>
  )
}
