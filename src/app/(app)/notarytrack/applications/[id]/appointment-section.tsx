'use client'

import { useState } from 'react'
import { button, card, input, json, type Detail, type Run } from './shared'

const LABELS: Record<string, string> = { requested: 'Requested by client', confirmed: 'Booked', attended: 'Attended', no_show: 'Did not attend', cancelled: 'Cancelled' }

export default function AppointmentSection({ id, data, busy, run }: { id: string; data: Detail; busy: boolean; run: Run }) {
  const { application: a, appointments } = data
  const [form, setForm] = useState({ when: '', office: '' })
  const url = `/api/notarytrack/applications/${id}/appointments`
  const canBook = a.status === 'paid' || a.status === 'scheduled'

  const mark = (appointmentId: string, status: string) => {
    const reason = status === 'cancelled' ? window.prompt('Cancel this appointment: give a reason') : undefined
    if (status === 'cancelled' && !reason?.trim()) return
    run(url, json('PATCH', { appointment_id: appointmentId, status, reason }))
  }

  return (
    <section className={card}>
      <h2 className="font-semibold text-gray-900 mb-2">Appointment</h2>
      <ul className="space-y-1 mb-3">
        {appointments.map((p) => (
          <li key={p.id} className="flex flex-wrap justify-between gap-3 text-sm">
            <span className={p.status === 'cancelled' ? 'text-gray-500' : 'text-gray-800'}>
              {new Date((p.confirmed_at || p.requested_at)!).toLocaleString()}{p.office ? ` · ${p.office}` : ''} <span className="text-xs text-gray-500">· {LABELS[p.status]}</span>
            </span>
            {p.status === 'confirmed' && (
              <span className="flex gap-3">
                {a.status === 'scheduled' && <button disabled={busy} onClick={() => mark(p.id, 'attended')} className="text-blue-600">Attended</button>}
                <button disabled={busy} onClick={() => mark(p.id, 'no_show')} className="text-blue-600">Did not attend</button>
                <button disabled={busy} onClick={() => mark(p.id, 'cancelled')} className="text-red-600">Cancel</button>
              </span>
            )}
          </li>
        ))}
        {appointments.length === 0 && (
          <li className="text-sm text-gray-500">{canBook ? 'None yet.' : 'Can be booked once the fee is paid or waived.'}</li>
        )}
      </ul>
      {canBook && (
        <form className="flex flex-wrap gap-2" onSubmit={async (e) => {
          e.preventDefault()
          // The browser gives local time; send an absolute one.
          const booked = await run(url, json('POST', { confirmed_at: new Date(form.when).toISOString(), office: form.office }))
          if (booked) setForm({ when: '', office: '' })
        }}>
          <input required type="datetime-local" aria-label="Date and time" className={input} value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} />
          <input required aria-label="Office or place" placeholder="Office or place" className={input} value={form.office} onChange={(e) => setForm({ ...form, office: e.target.value })} />
          <button disabled={busy} className={button}>{a.status === 'scheduled' ? 'Reschedule' : 'Book appointment'}</button>
        </form>
      )}
    </section>
  )
}
