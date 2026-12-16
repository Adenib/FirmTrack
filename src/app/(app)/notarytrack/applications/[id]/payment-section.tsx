'use client'

import Link from 'next/link'
import { useState } from 'react'
import { METHOD_LABELS, type PaymentMethod } from '@/lib/notarytrack/payments'
import { button, card, input, json, type Detail, type Run } from './shared'

const today = () => new Date().toLocaleDateString('en-CA') // YYYY-MM-DD, local

export default function PaymentSection({ id, data, busy, run }: { id: string; data: Detail; busy: boolean; run: Run }) {
  const { application: a, payments, balance, canManage } = data
  const [form, setForm] = useState({ amount: '', method: 'bank_transfer', reference: '', received_on: today() })
  const url = `/api/notarytrack/applications/${id}/payments`
  const money = (n: number) => `${a.currency} ${Number(n).toLocaleString()}`
  const canRecord = canManage && balance > 0 && ['approved', 'paid', 'scheduled', 'awaiting_notary_action'].includes(a.status)

  const reverse = (paymentId: string) => {
    const reason = window.prompt('Reverse this payment: give a reason')
    if (reason?.trim()) run(url, json('POST', { action: 'reversal', payment_id: paymentId, reason }))
  }
  const waive = () => {
    const reason = window.prompt(`Waive ${money(balance)}: give a reason. This cannot be undone.`)
    if (reason?.trim()) run(url, json('POST', { action: 'waiver', reason }))
  }

  return (
    <section className={card}>
      <h2 className="font-semibold text-gray-900 mb-1">Payment</h2>
      <p className="text-sm text-gray-600 mb-2">
        Fee {money(a.fee)} · Outstanding {money(balance)}
        {a.fee_waived_reason ? ` · Balance waived: ${a.fee_waived_reason}` : ''}
      </p>
      <ul className="space-y-1 mb-3">
        {payments.map((p) => (
          <li key={p.id} className="flex justify-between gap-3 text-sm">
            <span className={p.reversed || p.reverses_id ? 'text-gray-500' : 'text-gray-800'}>
              {p.received_on} · {money(p.amount)} · {METHOD_LABELS[p.method as PaymentMethod]}
              <span className="text-xs text-gray-500">
                {p.reference ? ` · ${p.reference}` : ''}{p.recorded_by_name ? ` · ${p.recorded_by_name}` : ''}
                {p.reverses_id ? ` · Reversal: ${p.reason}` : p.reversed ? ' · Reversed' : ''}
              </span>
            </span>
            {!p.reverses_id && (
              <span className="shrink-0 flex gap-3">
                <Link href={`/notarytrack/applications/${id}/receipts/${p.id}`} className="text-blue-600">Receipt</Link>
                {canManage && !p.reversed && <button disabled={busy} onClick={() => reverse(p.id)} className="text-red-600">Reverse</button>}
              </span>
            )}
          </li>
        ))}
        {payments.length === 0 && <li className="text-sm text-gray-500">Nothing recorded.</li>}
      </ul>
      {canRecord && (
        <form className="flex flex-wrap gap-2" onSubmit={async (e) => {
          e.preventDefault()
          if (await run(url, json('POST', { action: 'payment', ...form }))) setForm({ ...form, amount: '', reference: '' })
        }}>
          <input required type="number" min="0.01" max={balance} step="0.01" aria-label="Amount received" placeholder="Amount" className={input}
            value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <select aria-label="How it was paid" className={input} value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
            {Object.entries(METHOD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <input aria-label="Bank or receipt reference" placeholder="Reference (optional)" className={input}
            value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          <input required type="date" max={today()} aria-label="Date received" className={input}
            value={form.received_on} onChange={(e) => setForm({ ...form, received_on: e.target.value })} />
          <button disabled={busy} className={button}>Record payment</button>
          {a.status === 'approved' && (
            <button type="button" disabled={busy} onClick={waive} className="text-sm text-blue-600">Waive balance</button>
          )}
        </form>
      )}
    </section>
  )
}
