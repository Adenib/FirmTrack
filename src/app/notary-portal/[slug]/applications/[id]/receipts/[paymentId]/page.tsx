'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import Receipt from '@/components/notarytrack/receipt'
import { METHOD_LABELS, type PaymentMethod } from '@/lib/notarytrack/payments'
import type { PortalDetail } from '../../../../types'

export default function PortalReceipt() {
  const { slug, id, paymentId } = useParams<{ slug: string; id: string; paymentId: string }>()
  const [data, setData] = useState<PortalDetail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(`/api/notary-portal/${slug}/applications/${id}`)
      .then(async (res) => {
        const body = await res.json()
        if (res.ok) setData(body)
        else setError(body.error)
      })
      .catch(() => setError('Could not load the receipt'))
  }, [slug, id])

  const payment = data?.payments.find((p) => p.id === paymentId && p.receipt_number)
  if (!data || !payment) {
    return <main className="p-8 text-sm text-gray-500">{error || (data ? 'Receipt not found' : 'Loading...')}</main>
  }
  const a = data.application

  return (
    <main className="max-w-xl mx-auto p-6">
      <div className="flex justify-between mb-4 print:hidden">
        <Link href={`/notary-portal/${slug}/applications/${id}`} className="text-sm text-blue-600">← {a.reference}</Link>
        <button onClick={() => window.print()} className="text-sm text-blue-600">Print</button>
      </div>
      <Receipt firmName={data.firmName} reversed={payment.reversed} rows={[
        ['Receipt number', payment.receipt_number!],
        ['Date received', payment.received_on],
        ['Received from', data.clientName],
        ['For', `${data.service.name} (${a.reference})`],
        ['Amount', `${a.currency} ${Number(payment.amount).toLocaleString()}`],
        ['Paid by', METHOD_LABELS[payment.method as PaymentMethod]],
        ['Reference', payment.reference || '—'],
      ]} />
    </main>
  )
}
