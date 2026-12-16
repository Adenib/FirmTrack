'use client'

import { useCallback, useEffect, useState } from 'react'

type Service = {
  id: string
  name: string
  category: string
  description: string | null
  fee: number
  currency: string
  required_documents: string[]
  witnesses_required: number
  is_active: boolean
}

const CATEGORIES = [
  'Affidavit', 'Power of Attorney', 'Corporate document', 'Property document', 'Financial document',
  'Educational document', 'Immigration document', 'International document', 'Other',
]
const EMPTY = { name: '', category: CATEGORIES[0], fee: '', witnesses_required: '0', documents: '', description: '' }
const input = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm'

export default function NotaryServicesPage() {
  const [services, setServices] = useState<Service[]>([])
  const [canManage, setCanManage] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const res = await fetch('/api/notarytrack/services')
    const body = await res.json()
    if (!res.ok) setError(body.error)
    else {
      setServices(body.services)
      setCanManage(body.canManage)
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const send = async (method: 'POST' | 'PATCH', payload: Record<string, unknown>) => {
    setSaving(true)
    setError('')
    const res = await fetch('/api/notarytrack/services', {
      method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
    })
    if (res.ok) await load()
    else setError((await res.json()).error)
    setSaving(false)
    return res.ok
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const { documents, ...rest } = form
    const payload = { ...rest, required_documents: documents.split('\n'), ...(editingId ? { id: editingId } : {}) }
    if (await send(editingId ? 'PATCH' : 'POST', payload)) {
      setForm(EMPTY)
      setEditingId(null)
    }
  }

  const edit = (s: Service) => {
    setEditingId(s.id)
    setForm({
      name: s.name, category: s.category, fee: String(s.fee), witnesses_required: String(s.witnesses_required),
      documents: s.required_documents.join('\n'), description: s.description || '',
    })
  }

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Notarisation services</h1>
      <p className="text-gray-600 mb-6">What clients can apply for, and what each costs.</p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {canManage && (
        <form onSubmit={submit} className="bg-white border border-gray-200 rounded-lg p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm text-gray-700">Name
            <input required className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700">Category
            <select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-sm text-gray-700">Fee (NGN)
            <input required type="number" min="0" step="0.01" className={input} value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700">Witnesses needed
            <input required type="number" min="0" step="1" className={input} value={form.witnesses_required} onChange={(e) => setForm({ ...form, witnesses_required: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700">Documents the client must bring (one per line)
            <textarea rows={3} className={input} value={form.documents} onChange={(e) => setForm({ ...form, documents: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700">Description
            <textarea rows={3} className={input} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <div className="sm:col-span-2 flex gap-2">
            <button disabled={saving} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">
              {editingId ? 'Save changes' : 'Add service'}
            </button>
            {editingId && (
              <button type="button" onClick={() => { setEditingId(null); setForm(EMPTY) }} className="text-sm text-gray-600 px-3">Cancel</button>
            )}
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : services.length === 0 ? (
        <p className="text-sm text-gray-500">No services yet.</p>
      ) : (
        <ul className="space-y-2">
          {services.map((s) => (
            <li key={s.id} className="bg-white border border-gray-200 rounded-lg p-4 flex justify-between gap-4">
              <div>
                <p className="font-medium text-gray-900">
                  {s.name} {!s.is_active && <span className="text-xs text-gray-500">(not offered)</span>}
                </p>
                <p className="text-xs text-gray-500">
                  {s.category} · {s.currency} {Number(s.fee).toLocaleString()} · Witnesses: {s.witnesses_required}
                </p>
                {s.required_documents.length > 0 && <p className="text-xs text-gray-500">Bring: {s.required_documents.join(', ')}</p>}
              </div>
              {canManage && (
                <div className="flex gap-3 text-sm shrink-0">
                  <button onClick={() => edit(s)} className="text-blue-600">Edit</button>
                  <button disabled={saving} onClick={() => send('PATCH', { id: s.id, is_active: !s.is_active })} className="text-gray-600">
                    {s.is_active ? 'Stop offering' : 'Offer again'}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
