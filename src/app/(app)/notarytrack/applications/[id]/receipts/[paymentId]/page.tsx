'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import Receipt from '@/components/notarytrack/receipt'
import { METHOD_LABELS, type PaymentMethod } from '@/lib/notarytrack/payments'
import type { Detail } from '../../shared'

export default function ReceiptPage() {
  const { id, paymentId } = useParams<{ id: string; paymentId: string }>()
  const [data, setData] = useState<Detail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(`/api/notarytrack/applications/${id}`)
      .then(async (res) => {
        const body = await res.json()
        if (res.ok) setData(body)
        else setError(body.error)
      })
      .catch(() => setError('Could not load the receipt'))
  }, [id])

  const payment = data?.payments.find((p) => p.id === paymentId && p.receipt_number)
  if (!data || !payment) {
    return <div className="p-8 text-sm text-gray-500">{error || (data ? 'Receipt not found' : 'Loading...')}</div>
  }
  const a = data.application
  const rows: [string, string][] = [
    ['Receipt number', payment.receipt_number!],
    ['Date received', payment.received_on],
    ['Received from', a.client.company_name ? `${a.client.full_name} for ${a.client.company_name}` : a.client.full_name],
    ['For', `${a.service.name} (${a.reference})`],
    ['Amount', `${a.currency} ${Number(payment.amount).toLocaleString()}`],
    ['Paid by', METHOD_LABELS[payment.method as PaymentMethod]],
    ['Reference', payment.reference || '—'],
    ['Recorded by', payment.recorded_by_name || '—'],
  ]

  return (
    <div className="p-8 max-w-xl">
      <div className="flex justify-between mb-4 print:hidden">
        <Link href={`/notarytrack/applications/${id}`} className="text-sm text-blue-600">← {a.reference}</Link>
        <button onClick={() => window.print()} className="text-sm text-blue-600">Print</button>
      </div>
      <Receipt firmName={data.firmName} reversed={payment.reversed} rows={rows} />
    </div>
  )
}
