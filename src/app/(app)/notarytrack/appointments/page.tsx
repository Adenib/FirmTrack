'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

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
type Bookable = { id: string; reference: string; status: string; client: { full_name: string } | null; service: { name: string } | null }
const input = 'border border-gray-300 rounded-md px-3 py-2 text-sm'
// The value a datetime-local box wants, in the browser's own time.
const localValue = (iso: string) => {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const LABELS: Record<string, string> = { requested: 'Requested', confirmed: 'Booked', attended: 'Attended', no_show: 'Did not attend', cancelled: 'Cancelled' }

export default function AppointmentsPage() {
  const [items, setItems] = useState<Appointment[] | null>(null)
  const [bookable, setBookable] = useState<Bookable[]>([])
  const [form, setForm] = useState({ application_id: '', when: '', office: '' })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [appointments, applications] = await Promise.all([fetch('/api/notarytrack/appointments'), fetch('/api/notarytrack/applications')])
      const body = await appointments.json()
      if (appointments.ok) setItems(body.appointments)
      else setError(body.error)
      if (applications.ok) {
        const list: Bookable[] = (await applications.json()).applications
        setBookable(list.filter((a) => a.status === 'paid' || a.status === 'scheduled'))
      }
    } catch {
      setError('Could not load appointments')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const book = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    // The browser gives local time; send an absolute one.
    const res = await fetch(`/api/notarytrack/applications/${form.application_id}/appointments`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirmed_at: new Date(form.when).toISOString(), office: form.office }),
    })
    if (res.ok) {
      setMessage('Appointment booked. The client and Notary have been emailed.')
      setForm({ application_id: '', when: '', office: '' })
      await load()
    } else setError((await res.json().catch(() => ({ error: 'That did not work. Try again' }))).error)
    setBusy(false)
  }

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
          <li key={a.id} className="relative">
            <Link href={`/notarytrack/applications/${a.application_id}`} className="flex justify-between gap-4 bg-white border border-gray-200 rounded-lg p-4 hover:border-blue-300">
              <div>
                <p className="font-medium text-gray-900">{new Date((a.confirmed_at || a.requested_at)!).toLocaleString()} · {a.application?.client?.full_name}</p>
                <p className="text-xs text-gray-500">{a.application?.reference}{a.office ? ` · ${a.office}` : ''}{a.notary_name ? ` · ${a.notary_name}` : ''}</p>
              </div>
              <span className="text-xs text-gray-500 shrink-0">{LABELS[a.status]}</span>
            </Link>
            {a.status === 'requested' && bookable.some((b) => b.id === a.application_id) && (
              <button
                onClick={() => { setForm({ application_id: a.application_id, when: localValue(a.requested_at!), office: form.office }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                className="absolute right-4 bottom-3 text-sm text-blue-600 bg-white"
              >
                Book this time
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Appointments</h1>
      <p className="text-gray-600 mb-6">Book a time for any application whose fee is paid or waived. Mark attendance from the application.</p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {message && <p className="text-sm text-green-700 mb-4">{message}</p>}

      <form onSubmit={book} className="bg-white border border-gray-200 rounded-lg p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <h2 className="font-semibold text-gray-900 sm:col-span-2">Book an appointment</h2>
        <label className="text-sm text-gray-700 sm:col-span-2">Application
          <select required className={`${input} w-full`} value={form.application_id} onChange={(e) => setForm({ ...form, application_id: e.target.value })}>
            <option value="">{bookable.length ? 'Choose...' : 'No application is ready to book'}</option>
            {bookable.map((b) => (
              <option key={b.id} value={b.id}>{b.reference} · {b.client?.full_name} · {b.service?.name}{b.status === 'scheduled' ? ' (already booked, will be rescheduled)' : ''}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-gray-700">Date and time
          <input required type="datetime-local" className={`${input} w-full`} value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} />
        </label>
        <label className="text-sm text-gray-700">Office or place
          <input required className={`${input} w-full`} value={form.office} onChange={(e) => setForm({ ...form, office: e.target.value })} />
        </label>
        <div className="sm:col-span-2">
          <button disabled={busy} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">Book appointment</button>
        </div>
      </form>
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
