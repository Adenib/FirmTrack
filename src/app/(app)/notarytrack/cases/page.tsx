'use client'

import { useCallback, useEffect, useState } from 'react'

type Case = {
  id: string; reference: string; kind: 'complaint' | 'exception'; category: string | null; title: string; description: string | null
  status: string; priority: string; source: string; assigned_to: string | null; resolution: string | null; created_at: string
  application: { reference: string } | null
}
type Note = { id: string; body: string; author: string; created_at: string }
type Staff = { id: string; full_name: string | null; email: string }

const input = 'border border-gray-300 rounded-md px-3 py-2 text-sm'
const send = (method: string, payload: unknown): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
const STATUS = { open: 'Open', investigating: 'Investigating', resolved: 'Resolved', dismissed: 'Dismissed' } as Record<string, string>
const when = (v: string) => new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })

export default function CasesPage() {
  const [cases, setCases] = useState<Case[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [filter, setFilter] = useState('active')
  const [openId, setOpenId] = useState<string | null>(null)
  const [notes, setNotes] = useState<Note[]>([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [form, setForm] = useState({ kind: 'exception', title: '', description: '', priority: 'normal' })
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const res = await fetch(`/api/notarytrack/cases?status=${filter}`)
    const body = await res.json()
    if (res.ok) { setCases(body.cases); setStaff(body.staff); setError('') } else setError(body.error)
    setLoading(false)
  }, [filter])
  useEffect(() => { load() }, [load])

  const loadNotes = useCallback(async (id: string) => {
    const res = await fetch(`/api/notarytrack/cases/${id}`)
    if (res.ok) setNotes((await res.json()).notes)
  }, [])

  const act = async (id: string, payload: unknown) => {
    const res = await fetch(`/api/notarytrack/cases/${id}`, send('PATCH', payload))
    if (!res.ok) setError((await res.json()).error)
    else setError('')
    await load()
    await loadNotes(id)
    return res.ok
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    const res = await fetch('/api/notarytrack/cases', send('POST', form))
    if (!res.ok) return setError((await res.json()).error)
    setForm({ kind: 'exception', title: '', description: '', priority: 'normal' })
    await load()
  }

  const close = async (c: Case, status: 'resolved' | 'dismissed') => {
    const resolution = window.prompt(status === 'resolved' ? 'How was it resolved?' : 'Why is it dismissed?')
    if (resolution?.trim()) await act(c.id, { status, resolution })
  }

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Cases</h1>
      <p className="text-gray-600 mb-6">Complaints from clients and exceptions to the normal process, each tracked to a resolution. You can also raise a case from an application.</p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <form onSubmit={create} className="bg-white border border-gray-200 rounded-lg p-4 mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select className={input} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          <option value="exception">Exception</option>
          <option value="complaint">Complaint</option>
        </select>
        <input required placeholder="Title" className={`${input} sm:col-span-2`} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <textarea rows={2} placeholder="What happened" className={`${input} sm:col-span-3`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <select className={input} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
          <option value="low">Low priority</option><option value="normal">Normal priority</option><option value="high">High priority</option>
        </select>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 sm:col-span-2 sm:w-fit">Log case</button>
      </form>

      <div className="flex gap-3 text-sm mb-3">
        {[['active', 'Active'], ['resolved', 'Resolved'], ['dismissed', 'Dismissed'], ['', 'All']].map(([value, label]) => (
          <button key={value} onClick={() => setFilter(value)} className={filter === value ? 'font-semibold text-blue-700' : 'text-gray-600'}>{label}</button>
        ))}
      </div>

      {loading ? <p className="text-sm text-gray-500">Loading...</p> : cases.length === 0 ? <p className="text-sm text-gray-500">No cases.</p> : (
        <ul className="space-y-2">
          {cases.map((c) => (
            <li key={c.id} className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between gap-4">
                <div>
                  <p className="font-medium text-gray-900">{c.reference} · {c.title}</p>
                  <p className="text-xs text-gray-500 capitalize">
                    {c.kind}{c.category ? ` · ${c.category}` : ''}{c.application ? ` · ${c.application.reference}` : ''} · {c.priority} priority · {when(c.created_at)}
                    {c.source === 'client' ? ' · from the client' : ''}
                  </p>
                </div>
                <span className="text-xs px-2 py-1 h-fit rounded-full bg-blue-100 text-blue-700">{STATUS[c.status]}</span>
              </div>
              {c.description && <p className="text-sm text-gray-700 mt-2 whitespace-pre-line">{c.description}</p>}
              {c.resolution && <p className="text-sm text-gray-700 mt-2"><span className="font-medium">Outcome:</span> {c.resolution}</p>}
              <div className="flex flex-wrap items-center gap-3 mt-3 text-sm">
                <select className={input} value={c.assigned_to || ''} onChange={(e) => act(c.id, { assigned_to: e.target.value || null })}>
                  <option value="">Unassigned</option>
                  {staff.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
                </select>
                {c.status === 'open' && <button onClick={() => act(c.id, { status: 'investigating' })} className="text-blue-600">Start investigating</button>}
                {['open', 'investigating'].includes(c.status) && (
                  <>
                    <button onClick={() => close(c, 'resolved')} className="text-green-700">Resolve</button>
                    <button onClick={() => close(c, 'dismissed')} className="text-gray-600">Dismiss</button>
                  </>
                )}
                {['resolved', 'dismissed'].includes(c.status) && <button onClick={() => act(c.id, { status: 'open' })} className="text-blue-600">Reopen</button>}
                <button onClick={() => { const next = openId === c.id ? null : c.id; setOpenId(next); if (next) loadNotes(next) }} className="text-gray-600">
                  {openId === c.id ? 'Hide notes' : 'Notes'}
                </button>
              </div>
              {openId === c.id && (
                <div className="mt-3 border-t border-gray-100 pt-3 text-sm">
                  <ul className="space-y-1 mb-2">
                    {notes.map((n) => <li key={n.id}><span className="text-gray-500">{n.author}, {when(n.created_at)}:</span> {n.body}</li>)}
                    {notes.length === 0 && <li className="text-gray-500">No notes yet.</li>}
                  </ul>
                  <form onSubmit={async (e) => { e.preventDefault(); if (await act(c.id, { note })) setNote('') }} className="flex gap-2">
                    <input required className={`${input} flex-1`} placeholder="Add a note" value={note} onChange={(e) => setNote(e.target.value)} />
                    <button className="text-blue-600">Add</button>
                  </form>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
