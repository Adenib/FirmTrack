'use client'

import Link from 'next/link'
import { useState } from 'react'
import { button, card, input, json, type Detail, type Run } from './shared'

const ACT_TYPES = ['Affidavit', 'Statutory declaration', 'Attestation', 'Acknowledgement', 'Certified true copy']
const today = () => new Date().toLocaleDateString('en-CA')

export default function CompletionSection({ id, data, busy, run }: { id: string; data: Detail; busy: boolean; run: Run }) {
  const { application: a, act, certificate, isAssignedNotary, canManage } = data
  const [form, setForm] = useState({ act_type: '', performed_at: today() })
  const [enr, setEnr] = useState('')
  const url = `/api/notarytrack/applications/${id}/completion`
  const final = data.documents.filter((d) => d.kind === 'final').at(-1)

  const upload = (file: File | undefined) => {
    if (!file) return
    const body = new FormData()
    body.append('kind', 'final')
    body.append('file', file)
    run(`/api/notarytrack/applications/${id}/documents`, { method: 'POST', body })
  }
  const withReason = (question: string, payload: (reason: string) => object) => {
    const reason = window.prompt(question)
    if (reason?.trim()) run(url, json('POST', payload(reason)))
  }

  return (
    <section className={card}>
      <h2 className="font-semibold text-gray-900 mb-2">Notarial act and certificate</h2>

      {a.status === 'awaiting_notary_action' && (
        <>
          <p className="text-sm text-gray-600 mb-2">1. Upload the final notarised copy. This exact file is what people can check later.</p>
          <p className="text-sm text-gray-800 mb-2">{final ? `Current final copy: ${final.filename}` : 'No final copy yet.'}</p>
          <input type="file" aria-label="Upload the final copy" disabled={busy} accept=".pdf,.jpg,.jpeg,.png" className="text-sm mb-3"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
          <p className="text-sm text-gray-600 mb-2">2. The assigned Notary records the act.</p>
          {!isAssignedNotary ? (
            <p className="text-xs text-gray-500">Waiting for the assigned Notary.</p>
          ) : !data.mfaVerified ? (
            <p className="text-sm text-amber-700">
              Recording an act needs two-factor sign-in. <Link href="/mfa/enroll" className="underline">Set it up</Link>, or sign out and sign in again with your code.
            </p>
          ) : final && (
            <form className="flex flex-wrap gap-2" onSubmit={(e) => {
              e.preventDefault()
              if (!window.confirm(`Record that you performed this act on "${final.filename}"? This cannot be edited.`)) return
              run(url, json('POST', { action: 'act', document_id: final.id, ...form }))
            }}>
              <input required list="act-types" aria-label="Kind of act" placeholder="Kind of act" className={input} value={form.act_type} onChange={(e) => setForm({ ...form, act_type: e.target.value })} />
              <datalist id="act-types">{ACT_TYPES.map((t) => <option key={t} value={t} />)}</datalist>
              <input required type="date" max={today()} aria-label="Date performed" className={input} value={form.performed_at} onChange={(e) => setForm({ ...form, performed_at: e.target.value })} />
              <button disabled={busy} className={button}>Record notarial act</button>
            </form>
          )}
        </>
      )}

      {act && (
        <p className="text-sm text-gray-800 mb-2">
          {act.act_type} on {new Date(act.performed_at).toLocaleDateString()} by {act.notary_name || 'the Notary'}
          {act.enr_reference ? ` · ENR ${act.enr_reference}` : ''}
          {act.enr_not_applicable_reason ? ` · Not registered: ${act.enr_not_applicable_reason}` : ''}
        </p>
      )}

      {a.status === 'awaiting_enr' && (
        <>
          <p className="text-sm text-gray-600 mb-2">Register the act on the Supreme Court system, then enter its reference here. This completes the application and issues the certificate.</p>
          {isAssignedNotary || canManage ? (
            <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
              e.preventDefault()
              run(url, json('POST', { action: 'register', enr_reference: enr }))
            }}>
              <input required aria-label="ENR reference" placeholder="ENR reference" className={input} value={enr} onChange={(e) => setEnr(e.target.value)} />
              <button disabled={busy} className={button}>Complete</button>
              {isAssignedNotary && (
                <button type="button" disabled={busy} className="text-sm text-blue-600"
                  onClick={() => withReason('Why does registration not apply?', (reason) => ({ action: 'register', not_applicable_reason: reason }))}>
                  Registration does not apply
                </button>
              )}
            </form>
          ) : <p className="text-xs text-gray-500">Waiting for the Notary, an owner or an admin.</p>}
        </>
      )}

      {certificate && (
        <p className="text-sm flex flex-wrap gap-4">
          <span className={certificate.status === 'valid' ? 'text-green-700' : 'text-red-600'}>
            Certificate {certificate.certificate_number} · {certificate.status === 'valid' ? 'Valid' : `Withdrawn: ${certificate.withdrawn_reason}`}
          </span>
          <Link href={`/notarytrack/applications/${id}/certificate`} className="text-blue-600">View and print</Link>
          {certificate.status === 'valid' && (isAssignedNotary || canManage) && (
            <button disabled={busy} className="text-red-600"
              onClick={() => withReason('Withdraw this certificate: give a reason. This cannot be undone.', (reason) => ({ action: 'withdraw', reason }))}>
              Withdraw
            </button>
          )}
        </p>
      )}
    </section>
  )
}
