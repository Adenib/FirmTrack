import type { Metadata } from 'next'
import { connection } from 'next/server'
import { lookupCertificate } from '@/lib/notarytrack/verification'
import HashCheck from './hash-check'

export const metadata: Metadata = { title: 'Verify a certificate', robots: { index: false, follow: false } }

const day = (value: string) => new Date(value).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'Africa/Lagos' })

export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  // Always looked up fresh, so a withdrawal shows at once.
  await connection()
  const certificate = await lookupCertificate((await params).token)

  if (!certificate) {
    return (
      <main className="max-w-xl mx-auto p-6">
        <h1 className="text-xl font-bold text-gray-900 mb-2">No certificate found</h1>
        <p className="text-sm text-gray-600">This link does not match any certificate. Check that it was copied or scanned in full.</p>
      </main>
    )
  }

  const rows = [
    ['Certificate number', certificate.certificateNumber],
    ['Application reference', certificate.reference],
    ['Law firm', certificate.firm],
    ['Notary', certificate.notaryName || '—'],
    ['Registration number', certificate.registrationNumber || '—'],
    ['Type of document', certificate.category],
    ['Date of notarial act', certificate.performedAt ? day(certificate.performedAt) : '—'],
    ['Certificate issued', day(certificate.issuedAt)],
    ['ENR reference', certificate.enrReference || 'None recorded'],
  ]

  return (
    <main className="max-w-xl mx-auto p-6">
      <p className={`rounded-lg p-4 mb-4 font-semibold ${certificate.valid ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
        {certificate.valid ? 'This certificate is valid' : 'This certificate has been withdrawn. Do not rely on it.'}
      </p>
      <dl className="bg-white border border-gray-200 rounded-lg px-4 text-sm divide-y divide-gray-100 mb-4">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt className="text-gray-500">{label}</dt>
            <dd className="text-gray-900 text-right">{value}</dd>
          </div>
        ))}
      </dl>
      <HashCheck expected={certificate.documentHash} />
      <p className="text-xs text-gray-500">
        This is a record kept by {certificate.firm} using FirmTrack. It is not a verification by the Supreme Court of Nigeria.
      </p>
    </main>
  )
}
