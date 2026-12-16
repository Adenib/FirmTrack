'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { Detail } from '../shared'

export default function CertificatePage() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<Detail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch(`/api/notarytrack/applications/${id}`)
      .then(async (res) => {
        const body = await res.json()
        if (res.ok) setData(body)
        else setError(body.error)
      })
      .catch(() => setError('Could not load the certificate'))
  }, [id])

  const certificate = data?.certificate
  const act = data?.act
  if (!data || !certificate || !act) {
    return <div className="p-8 text-sm text-gray-500">{error || (data ? 'No certificate has been issued' : 'Loading...')}</div>
  }
  const a = data.application
  const rows = [
    ['Certificate number', certificate.certificate_number],
    ['Application reference', a.reference],
    ['Issued to', a.client.company_name ? `${a.client.full_name} for ${a.client.company_name}` : a.client.full_name],
    ['Type of document', a.service.category],
    ['Notarial act', act.act_type],
    ['Date of act', new Date(act.performed_at).toLocaleDateString()],
    ['Notary', act.notary_name || '—'],
    ['Registration number', act.registration_number || '—'],
    ['ENR reference', act.enr_reference || `Not registered: ${act.enr_not_applicable_reason}`],
  ]

  return (
    <div className="p-8 max-w-2xl">
      <div className="flex justify-between mb-4 print:hidden">
        <Link href={`/notarytrack/applications/${id}`} className="text-sm text-blue-600">← {a.reference}</Link>
        <button onClick={() => window.print()} className="text-sm text-blue-600">Print</button>
      </div>
      <div id="notary-print-area" className="bg-white border border-gray-200 rounded-lg p-6">
        <h1 className="text-xl font-bold text-gray-900">{data.firmName}</h1>
        <p className="text-sm text-gray-600 mb-4">Certificate of notarisation record</p>
        {certificate.status !== 'valid' && <p className="text-sm font-semibold text-red-600 mb-3">WITHDRAWN</p>}
        <dl className="text-sm divide-y divide-gray-100 mb-4">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt className="text-gray-500">{label}</dt>
              <dd className="text-gray-900 text-right">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-gray-500 break-all mb-4">SHA-256 of the certified file: {certificate.document_hash}</p>
        <div className="flex gap-4 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- a generated data URL */}
          <img src={certificate.qr} alt="QR code to verify this certificate" width={120} height={120} />
          <div className="text-xs text-gray-600">
            <p>Scan to check this certificate, or visit:</p>
            <p className="break-all">{certificate.verify_url}</p>
            <p className="mt-2">This is a record kept by {data.firmName}. It is not a verification by the Supreme Court of Nigeria.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
