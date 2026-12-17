'use client'

import { useCallback, useEffect, useState } from 'react'

type Entry = { id: string; reference: string | null; entity_type: string; event_type: string; actor: string; reason: string | null; created_at: string; hash: string | null }
type Result = { ok: boolean; checked: number; total: number; problem?: string }

const when = (v: string) => new Date(v).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Africa/Lagos' })

export default function AuditPage() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [event, setEvent] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/notarytrack/audit?limit=200&event=${encodeURIComponent(event)}`)
    const body = await res.json()
    if (res.ok) setEntries(body.entries)
    else setError(body.error)
  }, [event])
  useEffect(() => { load() }, [load])

  const verify = async () => {
    setBusy(true)
    setResult(null)
    const res = await fetch('/api/notarytrack/audit/verify', { method: 'POST' })
    const body = await res.json()
    if (res.ok) setResult(body)
    else setError(body.error)
    setBusy(false)
    load()
  }

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Audit log</h1>
      <p className="text-gray-600 mb-4">
        Everything done in NotaryTrack. Each entry is sealed to the one before it, so an entry that is changed, removed or slipped in afterwards shows up when you check.
      </p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
        <button disabled={busy} onClick={verify} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">
          {busy ? 'Checking...' : 'Check the log is intact'}
        </button>
        {result && (
          <p className={`text-sm mt-3 ${result.ok ? 'text-green-700' : 'text-red-700'}`}>
            {result.ok ? `Intact. ${result.checked} entries checked and none has been altered.` : `Not intact. ${result.problem}. ${result.checked} of ${result.total} entries checked before the problem.`}
          </p>
        )}
      </div>

      <input placeholder="Filter by event, e.g. payment" className="border border-gray-300 rounded-md px-3 py-2 text-sm mb-3 w-72" value={event} onChange={(e) => setEvent(e.target.value)} />
      <div className="overflow-x-auto bg-white border border-gray-200 rounded-lg">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500 border-b border-gray-200">
            <tr><th className="p-2">When</th><th className="p-2">Event</th><th className="p-2">Application</th><th className="p-2">By</th><th className="p-2">Reason</th><th className="p-2">Seal</th></tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-b border-gray-100 align-top">
                <td className="p-2 whitespace-nowrap text-gray-600">{when(e.created_at)}</td>
                <td className="p-2">{e.event_type.replace(/_/g, ' ')}</td>
                <td className="p-2">{e.reference || ''}</td>
                <td className="p-2">{e.actor}</td>
                <td className="p-2 text-gray-600">{e.reason || ''}</td>
                <td className="p-2 font-mono text-xs text-gray-400">{e.hash || 'unsealed'}</td>
              </tr>
            ))}
            {entries.length === 0 && <tr><td className="p-3 text-gray-500" colSpan={6}>No entries.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
