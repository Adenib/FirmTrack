'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

type Appointment = {
  id: string
  application_id: string
  office: string
  confirmed_at: string | null
  requested_at: string | null
  status: string
  notary_name: string | null
  application: { reference: string; client: { full_name: string } | null } | null
}
const LABELS: Record<string, string> = { requested: 'Requested', confirmed: 'Booked', attended: 'Attended', no_show: 'Did not attend', cancelled: 'Cancelled' }

export default function AppointmentsPage() {
  const [items, setItems] = useState<Appointment[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/notarytrack/appointments')
      .then(async (res) => {
        const body = await res.json()
        if (res.ok) setItems(body.appointments)
        else setError(body.error)
      })
      .catch(() => setError('Could not load appointments'))
  }, [])

  // Still booked, soonest first; then everything closed, newest first.
  const open = items?.filter((a) => a.status === 'confirmed').reverse() || []
  const requested = items?.filter((a) => a.status === 'requested') || []
  const closed = items?.filter((a) => a.status !== 'confirmed' && a.status !== 'requested') || []
  const list = (title: string, rows: Appointment[], empty: string) => (
    <section className="mb-6">
      <h2 className="font-semibold text-gray-900 mb-2">{title}</h2>
      {rows.length === 0 && <p className="text-sm text-gray-500">{empty}</p>}
      <ul className="space-y-2">
        {rows.map((a) => (
          <li key={a.id}>
            <Link href={`/notarytrack/applications/${a.application_id}`} className="flex justify-between gap-4 bg-white border border-gray-200 rounded-lg p-4 hover:border-blue-300">
              <div>
                <p className="font-medium text-gray-900">{new Date((a.confirmed_at || a.requested_at)!).toLocaleString()} · {a.application?.client?.full_name}</p>
                <p className="text-xs text-gray-500">{a.application?.reference}{a.office ? ` · ${a.office}` : ''}{a.notary_name ? ` · ${a.notary_name}` : ''}</p>
              </div>
              <span className="text-xs text-gray-500 shrink-0">{LABELS[a.status]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Appointments</h1>
      <p className="text-gray-600 mb-6">Book and update them from the application.</p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {!items ? !error && <p className="text-sm text-gray-500">Loading...</p> : (
        <>
          {requested.length > 0 && list('Requested by clients', requested, '')}
          {list('Booked', open, 'Nothing booked.')}
          {closed.length > 0 && list('Past and cancelled', closed, '')}
        </>
      )}
    </div>
  )
}
