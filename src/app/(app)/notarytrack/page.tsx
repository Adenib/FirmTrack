import { redirect } from 'next/navigation'
import { getUserContext } from '@/lib/get-user-context'

export default async function NotaryTrackOverviewPage() {
  const { activeModules } = await getUserContext()
  if (!activeModules.has('notarytrack')) redirect('/dashboard')

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">NotaryTrack</h1>
      <p className="text-gray-600">
        NotaryTrack is switched on for your firm. Notary profiles, services and applications are still being built.
      </p>
    </div>
  )
}
