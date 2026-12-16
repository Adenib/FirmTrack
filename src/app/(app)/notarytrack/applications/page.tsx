'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { STATUS_LABELS, type ApplicationStatus } from '@/lib/notarytrack/lifecycle'

type Application = {
  id: string
  reference: string
  status: ApplicationStatus
  created_at: string
  client: { full_name: string } | null
  service: { name: string } | null
}
type Data = {
  applications: Application[]
  services: { id: string; name: string; fee: number; currency: string }[]
  clients: { id: string; full_name: string; email: string }[]
}

const EMPTY = { service_id: '', client_id: '', full_name: '', email: '', phone: '', client_type: 'individual', company_name: '', notes: '' }
const input = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm'

export default function ApplicationsPage() {
  const router = useRouter()
  const [data, setData] = useState<Data | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [filter, setFilter] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/notarytrack/applications')
      .then(async (res) => {
        const body = await res.json()
        // The dashboard links here with a status already chosen.
        setFilter(new URLSearchParams(window.location.search).get('status') || '')
        if (res.ok) setData(body)
        else setError(body.error)
      })
      .catch(() => setError('Could not load applications'))
  }, [])

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const { service_id, client_id, notes, ...client } = form
    const res = await fetch('/api/notarytrack/applications', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ service_id, notes, ...(client_id ? { client_id } : { client }) }),
    })
    const body = await res.json()
    if (res.ok) router.push(`/notarytrack/applications/${body.application.id}`)
    else {
      setError(body.error)
      setSaving(false)
    }
  }

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: e.target.value })
  const shown = data?.applications.filter((a) => !filter || a.status === filter) || []

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Applications</h1>
      <p className="text-gray-600 mb-6">Notarisation requests, from draft to certificate.</p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {data && data.services.length === 0 ? (
        <p className="text-sm text-gray-600 mb-6">
          <Link href="/notarytrack/services" className="text-blue-600">Add a service</Link> before creating an application.
        </p>
      ) : data && (
        <form onSubmit={create} className="bg-white border border-gray-200 rounded-lg p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm text-gray-700">Service
            <select required className={input} value={form.service_id} onChange={set('service_id')}>
              <option value="">Choose...</option>
              {data.services.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.currency} {Number(s.fee).toLocaleString()})</option>)}
            </select>
          </label>
          <label className="text-sm text-gray-700">Client
            <select className={input} value={form.client_id} onChange={set('client_id')}>
              <option value="">New client</option>
              {data.clients.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.email})</option>)}
            </select>
          </label>
          {!form.client_id && (
            <>
              <label className="text-sm text-gray-700">Full name
                <input required className={input} value={form.full_name} onChange={set('full_name')} />
              </label>
              <label className="text-sm text-gray-700">Email
                <input required type="email" className={input} value={form.email} onChange={set('email')} />
              </label>
              <label className="text-sm text-gray-700">Phone
                <input className={input} value={form.phone} onChange={set('phone')} />
              </label>
              <label className="text-sm text-gray-700">Applying as
                <select className={input} value={form.client_type} onChange={set('client_type')}>
                  <option value="individual">Individual</option>
                  <option value="company">Company</option>
                  <option value="representative">Representative or agent</option>
                </select>
              </label>
              {form.client_type !== 'individual' && (
                <label className="text-sm text-gray-700">Company or principal
                  <input className={input} value={form.company_name} onChange={set('company_name')} />
                </label>
              )}
            </>
          )}
          <label className="text-sm text-gray-700 sm:col-span-2">Notes
            <textarea rows={2} className={input} value={form.notes} onChange={set('notes')} />
          </label>
          <div className="sm:col-span-2">
            <button disabled={saving} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">
              Create draft application
            </button>
          </div>
        </form>
      )}

      <select aria-label="Filter by status" className="border border-gray-300 rounded-md px-3 py-1.5 text-sm mb-3" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="">All statuses</option>
        {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {!data ? (
        !error && <p className="text-sm text-gray-500">Loading...</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-gray-500">No applications.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((a) => (
            <li key={a.id}>
              <Link href={`/notarytrack/applications/${a.id}`} className="flex justify-between gap-4 bg-white border border-gray-200 rounded-lg p-4 hover:border-blue-300">
                <div>
                  <p className="font-medium text-gray-900">{a.reference} · {a.client?.full_name}</p>
                  <p className="text-xs text-gray-500">{a.service?.name} · {new Date(a.created_at).toLocaleDateString()}</p>
                </div>
                <span className="text-xs px-2 py-1 h-fit rounded-full bg-blue-100 text-blue-700">{STATUS_LABELS[a.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
