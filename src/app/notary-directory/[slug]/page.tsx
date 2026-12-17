import type { Metadata } from 'next'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { loadDirectory } from '@/lib/notarytrack/directory'

export const metadata: Metadata = { title: 'Our Notaries' }

const day = (value: string) => new Date(value).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'Africa/Lagos' })

export default async function DirectoryPage({ params }: { params: Promise<{ slug: string }> }) {
  // Looked up fresh, so unlisting a Notary takes effect at once.
  await connection()
  const directory = await loadDirectory((await params).slug)
  if (!directory) notFound()

  return (
    <main className="max-w-3xl mx-auto p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">{directory.firm.name}</h1>
      <p className="text-gray-600 mb-6">Notarial services</p>
      {directory.intro && <p className="text-sm text-gray-700 mb-6 whitespace-pre-line">{directory.intro}</p>}

      <h2 className="font-semibold text-gray-900 mb-2">Our Notaries</h2>
      {directory.notaries.length === 0 ? (
        <p className="text-sm text-gray-600 mb-6">No Notaries are listed at the moment.</p>
      ) : (
        <ul className="space-y-3 mb-6">
          {directory.notaries.map((n) => (
            <li key={n.registrationNumber} className="bg-white border border-gray-200 rounded-lg p-4">
              <p className="font-medium text-gray-900">{n.name}</p>
              <p className="text-sm text-gray-600">
                Registration number {n.registrationNumber}
                {n.state ? ` · ${n.state}` : ''}
                {n.appointedOn ? ` · Appointed ${day(n.appointedOn)}` : ''}
              </p>
              {n.bio && <p className="text-sm text-gray-700 mt-2 whitespace-pre-line">{n.bio}</p>}
            </li>
          ))}
        </ul>
      )}

      <h2 className="font-semibold text-gray-900 mb-2">Services and fees</h2>
      {directory.services.length === 0 ? (
        <p className="text-sm text-gray-600 mb-6">No services are listed at the moment.</p>
      ) : (
        <ul className="divide-y divide-gray-200 bg-white border border-gray-200 rounded-lg mb-6">
          {directory.services.map((s) => (
            <li key={`${s.category}-${s.name}`} className="p-3 flex justify-between gap-4 text-sm">
              <span>
                <span className="font-medium text-gray-900">{s.name}</span>
                {s.description && <span className="block text-gray-600">{s.description}</span>}
              </span>
              <span className="text-gray-800 shrink-0">{Number(s.fee) > 0 ? `${s.currency} ${Number(s.fee).toLocaleString('en-GB')}` : 'Free'}</span>
            </li>
          ))}
        </ul>
      )}

      <a href={`/notary-portal/${directory.firm.slug}`} className="inline-block bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700">
        Apply online
      </a>
    </main>
  )
}
