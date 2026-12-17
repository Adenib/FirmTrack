'use client'

import { useCallback, useEffect, useState } from 'react'

type Due = { id: string; reference: string; status: string; closed_on: string; client: string; service: string; file_count: number }

export default function RetentionPage() {
  const [years, setYears] = useState<number | null>(null)
  const [due, setDue] = useState<Due[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const res = await fetch('/api/notarytrack/retention')
    const body = await res.json()
    if (res.ok) { setYears(body.years); setDue(body.due); setPicked(new Set()) } else setError(body.error)
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  const purge = async () => {
    const files = due.filter((d) => picked.has(d.id)).reduce((n, d) => n + d.file_count, 0)
    if (!window.confirm(`Permanently remove ${files} files from ${picked.size} applications? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    const res = await fetch('/api/notarytrack/retention', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ application_ids: [...picked] }) })
    const body = await res.json()
    if (res.ok) setMessage(`Removed the files of ${body.purged.length} applications.${body.failed.length ? ` Could not remove: ${body.failed.join(', ')}.` : ''}`)
    else setError(body.error)
    setBusy(false)
    load()
  }

  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Retention</h1>
      <p className="text-gray-600 mb-6">
        Files of finished applications that are past your retention period. Removing them deletes the stored documents and ID copies for good.
        The application, payments, certificate and audit log stay.
      </p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {message && <p className="text-sm text-green-700 mb-4">{message}</p>}
      {loading ? <p className="text-sm text-gray-500">Loading...</p> : years === null ? (
        <p className="text-sm text-gray-600">No retention period is set, so nothing is flagged. Set one on the NotaryTrack dashboard under Keeping records.</p>
      ) : due.length === 0 ? (
        <p className="text-sm text-gray-600">Nothing is past the {years}-year retention period.</p>
      ) : (
        <>
          <p className="text-sm text-gray-600 mb-2">Past the {years}-year retention period:</p>
          <ul className="space-y-2 mb-4">
            {due.map((d) => (
              <li key={d.id} className="bg-white border border-gray-200 rounded-lg p-3 flex items-center gap-3 text-sm">
                <input type="checkbox" checked={picked.has(d.id)} onChange={() => toggle(d.id)} />
                <span className="flex-1">
                  <span className="font-medium text-gray-900">{d.reference}</span> · {d.service} · {d.client}
                  <span className="block text-xs text-gray-500 capitalize">{d.status}, closed {d.closed_on} · {d.file_count} files</span>
                </span>
              </li>
            ))}
          </ul>
          <button disabled={busy || picked.size === 0} onClick={purge} className="bg-red-600 text-white px-4 py-2 rounded-md text-sm hover:bg-red-700 disabled:opacity-50">
            Remove files of {picked.size} selected
          </button>
        </>
      )}
    </div>
  )
}
