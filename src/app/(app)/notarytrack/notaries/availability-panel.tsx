'use client'

import { useCallback, useEffect, useState } from 'react'
import { WEEKDAYS } from '@/lib/notarytrack/availability'

type Period = { weekday: number; start: string; end: string }
type Off = { id: string; starts_on: string; ends_on: string; reason: string | null }

const input = 'border border-gray-300 rounded-md px-2 py-1 text-sm'
const send = (method: string, payload: unknown): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
const hhmm = (t: string) => t.slice(0, 5)

// A Notary's weekly hours and days away. Bookings outside them are refused.
export default function AvailabilityPanel({ notaryId, canEdit }: { notaryId: string; canEdit: boolean }) {
  const [periods, setPeriods] = useState<Period[]>([])
  const [timeOff, setTimeOff] = useState<Off[]>([])
  const [away, setAway] = useState({ starts_on: '', ends_on: '', reason: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/notarytrack/notaries/availability?notary_id=${notaryId}`)
    const body = await res.json()
    if (!res.ok) return setMessage(body.error)
    setPeriods(body.hours.map((h: { weekday: number; start_time: string; end_time: string }) => ({ weekday: h.weekday, start: hhmm(h.start_time), end: hhmm(h.end_time) })))
    setTimeOff(body.timeOff)
  }, [notaryId])

  useEffect(() => { load() }, [load])

  const call = async (url: string, init: RequestInit, done: string) => {
    setBusy(true)
    setMessage('')
    const res = await fetch(url, init)
    if (res.ok) { await load(); setMessage(done) }
    else setMessage((await res.json().catch(() => ({ error: 'That did not work. Try again' }))).error)
    setBusy(false)
    return res.ok
  }

  const update = (i: number, patch: Partial<Period>) => setPeriods(periods.map((p, j) => (j === i ? { ...p, ...patch } : p)))

  return (
    <div className="mt-3 border-t border-gray-100 pt-3 text-sm">
      <p className="font-medium text-gray-900 mb-1">Working hours (Nigerian time)</p>
      <p className="text-xs text-gray-500 mb-2">With no hours set, the Notary can be booked at any time. Once you add hours, bookings outside them are refused.</p>
      <ul className="space-y-1 mb-2">
        {periods.map((p, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <select disabled={!canEdit} className={input} value={p.weekday} onChange={(e) => update(i, { weekday: Number(e.target.value) })}>
              {WEEKDAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}
            </select>
            <input type="time" disabled={!canEdit} className={input} value={p.start} onChange={(e) => update(i, { start: e.target.value })} />
            <span className="text-gray-500">to</span>
            <input type="time" disabled={!canEdit} className={input} value={p.end} onChange={(e) => update(i, { end: e.target.value })} />
            {canEdit && <button onClick={() => setPeriods(periods.filter((_, j) => j !== i))} className="text-red-600">Remove</button>}
          </li>
        ))}
        {periods.length === 0 && <li className="text-gray-500">No hours set.</li>}
      </ul>
      {canEdit && (
        <div className="flex gap-3 mb-4">
          <button onClick={() => setPeriods([...periods, { weekday: 1, start: '09:00', end: '17:00' }])} className="text-blue-600">Add hours</button>
          <button disabled={busy} onClick={() => call('/api/notarytrack/notaries/availability', send('PUT', { notary_id: notaryId, hours: periods }), 'Hours saved')}
            className="bg-blue-600 text-white px-3 py-1 rounded-md hover:bg-blue-700 disabled:opacity-50">Save hours</button>
        </div>
      )}

      <p className="font-medium text-gray-900 mb-1">Days away</p>
      <ul className="space-y-1 mb-2">
        {timeOff.map((t) => (
          <li key={t.id} className="flex gap-3">
            <span>{t.starts_on === t.ends_on ? t.starts_on : `${t.starts_on} to ${t.ends_on}`}{t.reason ? ` · ${t.reason}` : ''}</span>
            {canEdit && <button disabled={busy} onClick={() => call(`/api/notarytrack/notaries/availability?id=${t.id}`, { method: 'DELETE' }, 'Removed')} className="text-red-600">Remove</button>}
          </li>
        ))}
        {timeOff.length === 0 && <li className="text-gray-500">None.</li>}
      </ul>
      {canEdit && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await call('/api/notarytrack/notaries/availability', send('POST', { notary_id: notaryId, ...away }), 'Added')) setAway({ starts_on: '', ends_on: '', reason: '' })
          }}
        >
          <input required type="date" className={input} value={away.starts_on} onChange={(e) => setAway({ ...away, starts_on: e.target.value, ends_on: away.ends_on || e.target.value })} />
          <span className="text-gray-500">to</span>
          <input required type="date" className={input} value={away.ends_on} onChange={(e) => setAway({ ...away, ends_on: e.target.value })} />
          <input placeholder="Reason (optional)" className={input} value={away.reason} onChange={(e) => setAway({ ...away, reason: e.target.value })} />
          <button disabled={busy} className="text-blue-600">Add days away</button>
        </form>
      )}
      {message && <p className="text-xs text-gray-600 mt-2">{message}</p>}
    </div>
  )
}
