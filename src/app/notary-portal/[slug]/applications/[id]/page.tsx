'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { STATUS_LABELS } from '@/lib/notarytrack/lifecycle'
import { uploadFile } from '@/lib/storage/upload-file'
import { METHOD_LABELS, type PaymentMethod } from '@/lib/notarytrack/payments'
import type { PortalDetail } from '../../types'

const input = 'border border-gray-300 rounded-md px-3 py-2 text-sm'
const button = 'bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50'
const card = 'bg-white border border-gray-200 rounded-lg p-4 mb-4'
const KIND_LABELS: Record<string, string> = { original: 'Document to notarise', identification: 'Identification', supporting: 'Supporting', final: 'Notarised copy' }
const APPOINTMENT_LABELS: Record<string, string> = { requested: 'Waiting for the firm to confirm', confirmed: 'Confirmed', attended: 'Attended', no_show: 'Missed', cancelled: 'Cancelled' }

export default function PortalApplication() {
  const { slug, id } = useParams<{ slug: string; id: string }>()
  const home = `/notary-portal/${slug}`
  const api = `/api/notary-portal/${slug}/applications/${id}`
  const [data, setData] = useState<PortalDetail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [kind, setKind] = useState('original')
  const [when, setWhen] = useState('')
  const [complaint, setComplaint] = useState<string | null>(null)
  const [complaintDone, setComplaintDone] = useState('')

  const load = useCallback(async () => {
    const res = await fetch(api)
    const body = await res.json()
    if (res.ok) setData(body)
    else setError(body.error)
  }, [api])

  useEffect(() => { load() }, [load])

  const settle = async (send: () => Promise<Response>) => {
    setBusy(true)
    setError('')
    const res = await send()
    if (!res.ok) setError((await res.json().catch(() => ({ error: 'That did not work. Try again' }))).error)
    await load()
    setBusy(false)
  }
  const run = (url: string, init: RequestInit) => settle(() => fetch(url, init))

  const upload = (file: File | undefined) => {
    if (file) settle(() => uploadFile(`${api}/documents`, file, { kind }))
  }
  const download = async (docId: string) => {
    const res = await fetch(`${api}/documents?doc=${docId}`)
    const body = await res.json()
    if (res.ok) window.location.assign(body.url)
    else setError(body.error)
  }

  if (!data) {
    return (
      <main className="max-w-xl mx-auto p-6 text-sm text-gray-500">
        {error || 'Loading...'} {error && <Link href={home} className="text-blue-600">Go to sign in</Link>}
      </main>
    )
  }
  const a = data.application
  const money = (n: number) => `${a.currency} ${Number(n).toLocaleString()}`
  const owes = data.balance > 0 && ['approved', 'paid', 'scheduled', 'awaiting_notary_action'].includes(a.status)

  return (
    <main className="max-w-xl mx-auto p-6">
      <Link href={home} className="text-sm text-blue-600">← My applications</Link>
      <div className="flex justify-between items-start gap-4 mt-2 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{a.reference}</h1>
          <p className="text-sm text-gray-600">{data.firmName} · {data.service.name} · {money(a.fee)}</p>
        </div>
        <span className="text-xs px-2 py-1 rounded-full bg-blue-100 text-blue-700 shrink-0">{STATUS_LABELS[a.status]}</span>
      </div>
      {a.reason && <p className="text-sm text-amber-700 mb-4">From the firm: {a.reason}</p>}
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <section className={card}>
        <h2 className="font-semibold text-gray-900 mb-2">Documents</h2>
        {data.service.required_documents.length > 0 && <p className="text-xs text-gray-500 mb-2">Needed: {data.service.required_documents.join(', ')}</p>}
        <ul className="space-y-1 mb-3">
          {data.documents.map((d) => (
            <li key={d.id} className="flex justify-between gap-3 text-sm">
              <span className="text-gray-800">{d.filename}{d.version > 1 ? ` (v${d.version})` : ''} <span className="text-xs text-gray-500">· {KIND_LABELS[d.kind]}</span></span>
              <button onClick={() => download(d.id)} className="text-blue-600 shrink-0">Download</button>
            </li>
          ))}
          {data.documents.length === 0 && <li className="text-sm text-gray-500">None yet.</li>}
        </ul>
        {data.canEdit && (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <select aria-label="What the file is" className={input} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="original">Document to notarise</option>
                <option value="identification">Identification</option>
                <option value="supporting">Supporting</option>
              </select>
              <input type="file" aria-label="Choose file" disabled={busy} accept=".pdf,.docx,.jpg,.jpeg,.png" className="text-sm"
                onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
            </div>
            <button disabled={busy} className={button} onClick={() => run(api, { method: 'PATCH' })}>Submit to the firm</button>
          </>
        )}
      </section>

      {(owes || data.payments.length > 0) && (
        <section className={card}>
          <h2 className="font-semibold text-gray-900 mb-2">Payment</h2>
          {owes && (
            <>
              <p className="text-sm text-gray-800 mb-1">To pay: {money(data.balance)}. Quote {a.reference}.</p>
              <p className="text-sm text-gray-600 whitespace-pre-line mb-2">{data.paymentInstructions || `Contact ${data.firmName} for how to pay.`}</p>
              <p className="text-xs text-gray-500 mb-2">You pay the firm directly. It shows here once the firm records it.</p>
            </>
          )}
          <ul className="space-y-1">
            {data.payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 text-sm">
                <span className={p.reversed || p.reverses_id ? 'text-gray-500' : 'text-gray-800'}>
                  {p.received_on} · {money(p.amount)} · {METHOD_LABELS[p.method as PaymentMethod]}
                  {p.reverses_id ? ' · Reversal' : p.reversed ? ' · Reversed' : ''}
                </span>
                {p.receipt_number && <Link href={`${home}/applications/${id}/receipts/${p.id}`} className="text-blue-600 shrink-0">Receipt</Link>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(a.status === 'paid' || data.appointments.length > 0) && (
        <section className={card}>
          <h2 className="font-semibold text-gray-900 mb-2">Appointment</h2>
          <ul className="space-y-1 text-sm mb-3">
            {data.appointments.map((p) => (
              <li key={p.id} className={p.status === 'cancelled' ? 'text-gray-500' : 'text-gray-800'}>
                {new Date((p.confirmed_at || p.requested_at)!).toLocaleString()}{p.office ? ` · ${p.office}` : ''} · {APPOINTMENT_LABELS[p.status]}
              </li>
            ))}
          </ul>
          {a.status === 'paid' && (
            <form className="flex flex-wrap gap-2" onSubmit={(e) => {
              e.preventDefault()
              run(`${api}/appointment`, {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ requested_at: new Date(when).toISOString() }),
              })
            }}>
              <input required type="datetime-local" aria-label="Preferred date and time" className={input} value={when} onChange={(e) => setWhen(e.target.value)} />
              <button disabled={busy} className={button}>Ask for this time</button>
            </form>
          )}
        </section>
      )}

      {data.certificate && (
        <section className={card}>
          <h2 className="font-semibold text-gray-900 mb-1">Certificate {data.certificate.certificate_number}</h2>
          {!data.certificate.valid && <p className="text-sm text-red-600 mb-1">Withdrawn. Contact the firm.</p>}
          <a href={data.certificate.verify_url} className="text-sm text-blue-600">Verification page, to share with whoever needs to check it</a>
        </section>
      )}

      <section className={card}>
        <h2 className="font-semibold text-gray-900 mb-1">Something wrong?</h2>
        {complaintDone ? <p className="text-sm text-green-700">{complaintDone}</p> : complaint === null ? (
          <button onClick={() => setComplaint('')} className="text-sm text-blue-600">Make a complaint about this application</button>
        ) : (
          <form
            className="space-y-2"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              setError('')
              const res = await fetch(`${api}/complaints`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ description: complaint }) })
              const body = await res.json().catch(() => ({ error: 'That did not work. Try again' }))
              if (res.ok) setComplaintDone(`Thank you. The firm has your complaint (reference ${body.reference}) and will respond.`)
              else setError(body.error)
              setBusy(false)
            }}
          >
            <textarea required rows={3} className={input} placeholder="Tell us what went wrong" value={complaint} onChange={(e) => setComplaint(e.target.value)} />
            <button disabled={busy} className={button}>Send complaint</button>
          </form>
        )}
      </section>
    </main>
  )
}
