'use client'

import { useCallback, useEffect, useState } from 'react'

type Money = Record<string, number>
type Line = { label: string; applications: number; completed: number; collected: Money; averageDays: number | null }
type Report = {
  from: string; to: string; truncated: boolean
  totals: { applications: number; completed: number; closedUnfinished: number; averageDays: number | null; billed: Money; collected: Money; outstanding: Money }
  byStatus: Record<string, number>; byService: Line[]; byNotary: Line[]; byMonth: Line[]
}

const money = (m: Money) => Object.entries(m).map(([c, v]) => `${c} ${v.toLocaleString('en-GB')}`).join(', ') || '0'
const day = (d: Date) => d.toISOString().slice(0, 10)
const input = 'border border-gray-300 rounded-md px-3 py-2 text-sm'

function Table({ title, lines }: { title: string; lines: Line[] }) {
  return (
    <section className="bg-white border border-gray-200 rounded-lg p-4 mb-4">
      <h2 className="font-semibold text-gray-900 mb-2">{title}</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-gray-500"><tr><th className="py-1">Name</th><th>Applications</th><th>Completed</th><th>Avg days</th><th>Collected</th></tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.label} className="border-t border-gray-100">
              <td className="py-1">{l.label}</td><td>{l.applications}</td><td>{l.completed}</td><td>{l.averageDays ?? '-'}</td><td>{money(l.collected)}</td>
            </tr>
          ))}
          {lines.length === 0 && <tr><td className="py-2 text-gray-500" colSpan={5}>Nothing in this period.</td></tr>}
        </tbody>
      </table>
    </section>
  )
}

export default function ReportsPage() {
  const [to, setTo] = useState(day(new Date()))
  const [from, setFrom] = useState(day(new Date(Date.now() - 89 * 86400000)))
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const res = await fetch(`/api/notarytrack/reports?from=${from}&to=${to}`)
    const body = await res.json()
    if (res.ok) { setReport(body); setError('') } else setError(body.error)
  }, [from, to])
  useEffect(() => { load() }, [load])

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Reports</h1>
      <p className="text-gray-600 mb-4">Applications opened in the period, by service, Notary and month.</p>
      <div className="flex flex-wrap items-center gap-3 mb-6 text-sm">
        <label>From <input type="date" className={input} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To <input type="date" className={input} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <a href={`/api/notarytrack/reports?from=${from}&to=${to}&format=csv`} className="text-blue-600">Download CSV</a>
      </div>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {report && (
        <>
          {report.truncated && <p className="text-sm text-amber-700 mb-3">This period has more applications than a report can hold. Choose a shorter period.</p>}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4 text-sm">
            {[
              ['Applications', report.totals.applications], ['Completed', report.totals.completed], ['Rejected or cancelled', report.totals.closedUnfinished],
              ['Average days to complete', report.totals.averageDays ?? '-'], ['Fees billed', money(report.totals.billed)], ['Collected', money(report.totals.collected)],
              ['Approved, not yet paid', money(report.totals.outstanding)],
            ].map(([label, value]) => (
              <div key={String(label)} className="bg-white border border-gray-200 rounded-lg p-3"><p className="text-gray-500">{label}</p><p className="font-semibold text-gray-900">{value}</p></div>
            ))}
          </div>
          <Table title="By service" lines={report.byService} />
          <Table title="By Notary" lines={report.byNotary} />
          <Table title="By month opened" lines={report.byMonth} />
        </>
      )}
    </div>
  )
}
