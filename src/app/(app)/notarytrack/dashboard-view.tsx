'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { Dashboard } from '@/lib/notarytrack/dashboard'

const card = 'bg-white border border-gray-200 rounded-lg p-4'
const money = (totals: Record<string, number>) =>
  Object.entries(totals).map(([currency, amount]) => `${currency} ${amount.toLocaleString()}`).join(', ') || '0'
const days = (n: number | null) => (n === null ? '—' : `${n} day${n === 1 ? '' : 's'}`)

function Tile({ label, value, href, note }: { label: string; value: number | string; href?: string; note?: string }) {
  const body = (
    <>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-sm text-gray-600">{label}</p>
      {note && <p className="text-xs text-gray-500 mt-1">{note}</p>}
    </>
  )
  return href
    ? <Link href={href} className={`${card} hover:border-blue-300`}>{body}</Link>
    : <div className={card}>{body}</div>
}

const applications = (status: string) => `/notarytrack/applications?status=${status}`
const grid = 'grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6'
const heading = 'font-semibold text-gray-900 mb-2'

export default function DashboardView() {
  const [data, setData] = useState<Dashboard | null>(null)
  const [range, setRange] = useState({ from: '', to: '' })
  const [error, setError] = useState('')

  useEffect(() => {
    // An older, slower answer must not replace a newer one.
    let stale = false
    fetch(`/api/notarytrack/dashboard?${new URLSearchParams(range)}`)
      .then(async (res) => {
        const body = await res.json()
        if (stale) return
        setError(res.ok ? '' : body.error)
        if (res.ok) setData(body)
      })
      .catch(() => !stale && setError('Could not load the dashboard'))
    return () => { stale = true }
  }, [range])

  if (!data) return <p className="text-sm text-gray-500">{error || 'Loading...'}</p>
  const { counts, mine, period } = data
  const count = (status: keyof typeof counts) => counts[status] || 0

  return (
    <>
      {data.expiring.map((n) => (
        <p key={n.name} className="text-sm text-amber-700 mb-2">
          {n.name}&apos;s Notary appointment {n.expired ? 'expired' : 'expires'} on {n.expires_on}.{' '}
          <Link href="/notarytrack/notaries" className="underline">Notaries</Link>
        </p>
      ))}

      {mine && (
        <>
          <h2 className={heading}>Waiting for you</h2>
          <div className={grid}>
            <Tile label="To approve or return" value={mine.toDecide} href={applications('under_review')} />
            <Tile label="Identity checks pending" value={mine.identityPending} />
            <Tile label="Acts to record" value={mine.toPerform} href={applications('awaiting_notary_action')} />
            <Tile label="To register (ENR)" value={mine.toRegister} href={applications('awaiting_enr')} />
          </div>
        </>
      )}

      <h2 className={heading}>Firm work queue</h2>
      <div className={grid}>
        <Tile label="New requests" value={count('submitted')} href={applications('submitted')} note={data.unassigned ? `${data.unassigned} without a Notary` : undefined} />
        <Tile label="Under review" value={count('under_review')} href={applications('under_review')} note={data.identityPending ? `Identity checks pending: ${data.identityPending}` : undefined} />
        <Tile label="Back with client" value={count('correction_required')} href={applications('correction_required')} />
        <Tile label="Awaiting payment" value={count('approved')} href={applications('approved')} note={`${money(data.outstanding)} outstanding`} />
        <Tile label="Paid, to be booked" value={count('paid')} href={applications('paid')} note={data.requestedTimes ? `${data.requestedTimes} asked for a time` : undefined} />
        <Tile label="Scheduled" value={count('scheduled')} href="/notarytrack/appointments" />
        <Tile label="Awaiting Notary" value={count('awaiting_notary_action')} href={applications('awaiting_notary_action')} />
        <Tile label="Awaiting ENR" value={count('awaiting_enr')} href={applications('awaiting_enr')} />
      </div>

      <h2 className={heading}>Appointments in the next 7 days</h2>
      {data.upcoming.length === 0 ? (
        <p className="text-sm text-gray-500 mb-6">None booked.</p>
      ) : (
        <ul className="space-y-2 mb-6">
          {data.upcoming.map((p) => (
            <li key={p.id}>
              <Link href={`/notarytrack/applications/${p.application_id}`} className={`${card} block text-sm text-gray-800 hover:border-blue-300`}>
                {p.today && <span className="font-semibold text-blue-700">Today · </span>}
                {new Date(p.confirmed_at).toLocaleString()} · {p.client} · {p.reference}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h2 className="font-semibold text-gray-900">Report</h2>
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <input type="date" aria-label="From" className="border border-gray-300 rounded-md px-2 py-1" value={range.from || period.from}
            onChange={(e) => e.target.value && setRange({ from: e.target.value, to: range.to || period.to })} />
          to
          <input type="date" aria-label="To" className="border border-gray-300 rounded-md px-2 py-1" value={range.to || period.to}
            onChange={(e) => e.target.value && setRange({ from: range.from || period.from, to: e.target.value })} />
        </div>
      </div>
      {error && <p className="text-sm text-red-600 mb-2">{error}</p>}
      <div className={grid}>
        <Tile label="Requests received" value={period.received} />
        <Tile label="Completed" value={period.completed} />
        <Tile label="Average time to complete" value={days(period.averageDays)} />
        <Tile label="Money received" value={money(period.money)} />
      </div>

      {period.byCategory.length > 0 && (
        <div className={`${card} mb-4 overflow-x-auto`}>
          <table className="w-full text-sm text-left">
            <thead className="text-gray-500"><tr><th className="font-normal py-1">Type of document</th><th className="font-normal">Received</th><th className="font-normal">Completed</th><th className="font-normal text-right">Money received</th></tr></thead>
            <tbody>
              {period.byCategory.map((c) => (
                <tr key={c.name} className="border-t border-gray-100"><td className="py-1">{c.name}</td><td>{c.received}</td><td>{c.completed}</td><td className="text-right">{money(c.money)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {period.byNotary.length > 0 && (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full text-sm text-left">
            <thead className="text-gray-500"><tr><th className="font-normal py-1">Notary</th><th className="font-normal">Acts performed</th><th className="font-normal">To review now</th><th className="font-normal text-right">Average time to complete</th></tr></thead>
            <tbody>
              {period.byNotary.map((n) => (
                <tr key={n.name} className="border-t border-gray-100"><td className="py-1">{n.name}</td><td>{n.acts}</td><td>{n.toDecide}</td><td className="text-right">{days(n.averageDays)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
