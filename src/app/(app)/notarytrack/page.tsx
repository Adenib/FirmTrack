import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getUserContext } from '@/lib/get-user-context'
import PortalSettings from './portal-settings'

export default async function NotaryTrackOverviewPage() {
  const { activeModules } = await getUserContext()
  if (!activeModules.has('notarytrack')) redirect('/dashboard')

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">NotaryTrack</h1>
      <p className="text-gray-600 mb-6">
        Take applications from the client&apos;s request through to a certificate anyone can verify.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/notarytrack/applications" className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700">Applications</Link>
        <Link href="/notarytrack/notaries" className="border border-gray-300 text-gray-700 px-4 py-2 rounded-md text-sm hover:bg-gray-50">Notaries</Link>
        <Link href="/notarytrack/services" className="border border-gray-300 text-gray-700 px-4 py-2 rounded-md text-sm hover:bg-gray-50">Services</Link>
      </div>
      <PortalSettings />
    </div>
  )
}
