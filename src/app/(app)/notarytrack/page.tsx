import { redirect } from 'next/navigation'
import { getUserContext } from '@/lib/get-user-context'
import DashboardView from './dashboard-view'
import OperationsSettings from './operations-settings'
import PortalSettings from './portal-settings'

export default async function NotaryTrackDashboardPage() {
  const { activeModules } = await getUserContext()
  if (!activeModules.has('notarytrack')) redirect('/dashboard')

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">NotaryTrack</h1>
      <DashboardView />
      <PortalSettings />
      <OperationsSettings />
    </div>
  )
}
