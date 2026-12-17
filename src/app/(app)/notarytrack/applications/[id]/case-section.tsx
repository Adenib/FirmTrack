'use client'

import { useState } from 'react'
import { button, card, input, json } from './shared'

// Lets any staff member log a complaint or an exception against this application.
export default function CaseSection({ applicationId }: { applicationId: string }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ kind: 'exception', title: '', description: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const res = await fetch('/api/notarytrack/cases', json('POST', { ...form, application_id: applicationId }))
    const body = await res.json()
    if (res.ok) {
      setMessage(`Logged as ${body.case.reference}. Owners and admins can follow it up under Cases.`)
      setForm({ kind: 'exception', title: '', description: '' })
      setOpen(false)
    } else setMessage(body.error)
    setBusy(false)
  }

  return (
    <section className={card}>
      <div className="flex justify-between items-center">
        <h2 className="font-semibold text-gray-900">Complaints and exceptions</h2>
        {!open && <button onClick={() => { setOpen(true); setMessage('') }} className="text-sm text-blue-600">Log a case</button>}
      </div>
      {open && (
        <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3">
          <select className={input} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            <option value="exception">Exception</option><option value="complaint">Complaint</option>
          </select>
          <input required placeholder="Title" className={`${input} sm:col-span-2`} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <textarea rows={2} placeholder="What happened" className={`${input} sm:col-span-3`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="sm:col-span-3 flex gap-2">
            <button disabled={busy} className={button}>Log case</button>
            <button type="button" onClick={() => setOpen(false)} className="text-sm text-gray-600 px-3">Cancel</button>
          </div>
        </form>
      )}
      {message && <p className="text-sm text-gray-600 mt-2">{message}</p>}
    </section>
  )
}
