'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { METHOD_LABELS, type PaymentMethod } from '@/lib/notarytrack/payments'

type Payment = {
  id: string
  application_id: string
  amount: number
  currency: string
  method: PaymentMethod
  reference: string | null
  received_on: string
  reverses_id: string | null
  application: { reference: string; client: { full_name: string } | null } | null
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/notarytrack/payments')
      .then(async (res) => {
        const body = await res.json()
        if (res.ok) setPayments(body.payments)
        else setError(body.error)
      })
      .catch(() => setError('Could not load payments'))
  }, [])

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Payments received</h1>
      <p className="text-gray-600 mb-6">
        Money clients paid your firm directly, newest first. Record a payment from its application; filter{' '}
        <Link href="/notarytrack/applications" className="text-blue-600">Applications</Link> by Approved to see who still owes.
      </p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {!payments ? (
        !error && <p className="text-sm text-gray-500">Loading...</p>
      ) : payments.length === 0 ? (
        <p className="text-sm text-gray-500">No payments recorded.</p>
      ) : (
        <ul className="space-y-2">
          {payments.map((p) => (
            <li key={p.id}>
              <Link href={`/notarytrack/applications/${p.application_id}`} className="flex justify-between gap-4 bg-white border border-gray-200 rounded-lg p-4 hover:border-blue-300">
                <div>
                  <p className="font-medium text-gray-900">{p.application?.client?.full_name} · {p.application?.reference}</p>
                  <p className="text-xs text-gray-500">
                    {p.received_on} · {METHOD_LABELS[p.method]}{p.reference ? ` · ${p.reference}` : ''}{p.reverses_id ? ' · Reversal' : ''}
                  </p>
                </div>
                <span className={`shrink-0 text-sm ${p.reverses_id ? 'text-red-600' : 'text-gray-900'}`}>{p.currency} {Number(p.amount).toLocaleString()}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
