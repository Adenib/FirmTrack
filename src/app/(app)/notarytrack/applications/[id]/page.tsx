'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { STATUS_LABELS, type ApplicationStatus } from '@/lib/notarytrack/lifecycle'

type Detail = {
  application: {
    reference: string
    status: ApplicationStatus
    status_reason: string | null
    fee: number
    currency: string
    notes: string | null
    notary_id: string | null
    client: { full_name: string; email: string; phone: string | null; company_name: string | null }
    service: { name: string; required_documents: string[]; witnesses_required: number }
  }
  documents: { id: string; kind: string; version: number; filename: string; sha256: string; can_view: boolean }[]
  signatories: { id: string; full_name: string; role: string }[]
  checks: { id: string; signatory_id: string | null; id_type: string; id_number_last4: string | null; outcome: string; checked_at: string; checked_by_name: string | null }[]
  notaries: { id: string; name: string; usable: boolean }[]
  history: { id: string; event_type: string; reason: string | null; actor_name: string | null; created_at: string }[]
  actions: { to: ApplicationStatus; label: string; needsReason: boolean; blocked: string | null }[]
  canEdit: boolean
  canManage: boolean
}

const KIND_LABELS: Record<string, string> = { original: 'Document to notarise', identification: 'Identification', supporting: 'Supporting', final: 'Final' }
const ID_LABELS: Record<string, string> = { passport: 'International passport', nin: 'NIN', drivers_licence: "Driver's licence", voters_card: "Voter's card", other: 'Other' }
const EMPTY_CHECK = { signatory_id: '', id_type: 'passport', id_number_last4: '', outcome: 'passed' }
const input = 'border border-gray-300 rounded-md px-3 py-2 text-sm'
const button = 'bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50'
const card = 'bg-white border border-gray-200 rounded-lg p-4 mb-4'

export default function ApplicationPage() {
  const { id } = useParams<{ id: string }>()
  const api = `/api/notarytrack/applications/${id}`
  const [data, setData] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [kind, setKind] = useState('original')
  const [person, setPerson] = useState({ full_name: '', role: 'signatory' })
  const [check, setCheck] = useState(EMPTY_CHECK)

  const load = useCallback(async () => {
    const res = await fetch(api)
    const body = await res.json()
    if (res.ok) setData(body)
    else setError(body.error)
  }, [api])

  useEffect(() => { load() }, [load])

  const run = async (url: string, init: RequestInit) => {
    setBusy(true)
    setError('')
    const res = await fetch(url, init)
    if (!res.ok) setError((await res.json()).error)
    await load()
    setBusy(false)
    return res.ok
  }
  const json = (method: string, payload: unknown): RequestInit => ({
    method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })

  const move = (action: Detail['actions'][number]) => {
    const reason = action.needsReason ? window.prompt(`${action.label}: give a reason`) : undefined
    if (action.needsReason && !reason?.trim()) return
    run(api, json('PATCH', { status: action.to, reason }))
  }

  const upload = (file: File | undefined) => {
    if (!file) return
    const form = new FormData()
    form.append('kind', kind)
    form.append('file', file)
    run(`${api}/documents`, { method: 'POST', body: form })
  }

  const download = async (docId: string) => {
    const res = await fetch(`${api}/documents?doc=${docId}`)
    const body = await res.json()
    if (res.ok) window.location.assign(body.url)
    else setError(body.error)
  }

  if (!data) return <div className="p-8 text-sm text-gray-500">{error || 'Loading...'}</div>
  const { application: a, canEdit } = data
  const nameOf = (signatoryId: string | null) => data.signatories.find((s) => s.id === signatoryId)?.full_name || a.client.full_name

  return (
    <div className="p-8 max-w-3xl">
      <Link href="/notarytrack/applications" className="text-sm text-blue-600">← Applications</Link>
      <div className="flex justify-between items-start gap-4 mt-2 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{a.reference}</h1>
          <p className="text-gray-600 text-sm">{a.service.name} · {a.currency} {Number(a.fee).toLocaleString()}</p>
          <p className="text-gray-600 text-sm">
            {a.client.full_name}{a.client.company_name ? ` for ${a.client.company_name}` : ''} · {a.client.email}{a.client.phone ? ` · ${a.client.phone}` : ''}
          </p>
        </div>
        <span className="text-xs px-2 py-1 rounded-full bg-blue-100 text-blue-700 shrink-0">{STATUS_LABELS[a.status]}</span>
      </div>
      {a.status_reason && <p className="text-sm text-amber-700 mb-4">Reason: {a.status_reason}</p>}
      {a.notes && <p className="text-sm text-gray-600 mb-4">{a.notes}</p>}
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <section className={card}>
        <h2 className="font-semibold text-gray-900 mb-2">Notary</h2>
        {data.canManage && canEdit ? (
          <select aria-label="Assigned Notary" className={input} disabled={busy} value={a.notary_id || ''} onChange={(e) => run(api, json('PATCH', { notary_id: e.target.value }))}>
            <option value="">Not assigned</option>
            {data.notaries.map((n) => <option key={n.id} value={n.id} disabled={!n.usable}>{n.name}{n.usable ? '' : ' (not active)'}</option>)}
          </select>
        ) : (
          <p className="text-sm text-gray-600">{data.notaries.find((n) => n.id === a.notary_id)?.name || 'Not assigned'}</p>
        )}
        {data.actions.length > 0 && (
          <div className="flex flex-wrap gap-3 mt-3">
            {data.actions.map((action) => (
              <div key={action.to}>
                <button disabled={busy || !!action.blocked} onClick={() => move(action)} className={button}>{action.label}</button>
                {action.blocked && <p className="text-xs text-gray-500 mt-1 max-w-52">{action.blocked}</p>}
              </div>
            ))}
          </div>
        )}
        {a.status === 'under_review' && !data.actions.some((x) => x.to === 'approved') && (
          <p className="text-xs text-gray-500 mt-2">Waiting for the assigned Notary to decide.</p>
        )}
        {a.status === 'approved' && <p className="text-xs text-gray-500 mt-2">Payment and appointments are not built yet.</p>}
      </section>

      <section className={card}>
        <h2 className="font-semibold text-gray-900 mb-2">Documents</h2>
        {a.service.required_documents.length > 0 && <p className="text-xs text-gray-500 mb-2">Required: {a.service.required_documents.join(', ')}</p>}
        <ul className="space-y-1 mb-3">
          {data.documents.map((d) => (
            <li key={d.id} className="flex justify-between gap-3 text-sm">
              <span className="text-gray-800">
                {d.filename}{d.version > 1 ? ` (v${d.version})` : ''}
                <span className="text-xs text-gray-500"> · {KIND_LABELS[d.kind]} · SHA-256 {d.sha256.slice(0, 12)}</span>
              </span>
              {d.can_view ? <button onClick={() => download(d.id)} className="text-blue-600 shrink-0">Download</button> : <span className="text-xs text-gray-400">Restricted</span>}
            </li>
          ))}
          {data.documents.length === 0 && <li className="text-sm text-gray-500">None yet.</li>}
        </ul>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Kind of document" className={input} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="original">Document to notarise</option>
              <option value="identification">Identification</option>
              <option value="supporting">Supporting</option>
            </select>
            <input type="file" aria-label="Choose file" disabled={busy} accept=".pdf,.docx,.jpg,.jpeg,.png" className="text-sm"
              onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
          </div>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold text-gray-900 mb-1">Signatories and witnesses</h2>
        <p className="text-xs text-gray-500 mb-2">
          If nobody is listed, the applicant is the signatory. Witnesses needed for this service: {a.service.witnesses_required}.
        </p>
        <ul className="text-sm text-gray-800 mb-3">
          {data.signatories.map((s) => <li key={s.id}>{s.full_name} <span className="text-xs text-gray-500 capitalize">· {s.role}</span></li>)}
        </ul>
        {canEdit && (
          <form className="flex flex-wrap gap-2" onSubmit={async (e) => {
            e.preventDefault()
            if (await run(`${api}/people`, json('POST', { action: 'signatory', ...person }))) setPerson({ full_name: '', role: 'signatory' })
          }}>
            <input required aria-label="Full name" placeholder="Full name" className={input} value={person.full_name} onChange={(e) => setPerson({ ...person, full_name: e.target.value })} />
            <select aria-label="Role" className={input} value={person.role} onChange={(e) => setPerson({ ...person, role: e.target.value })}>
              <option value="signatory">Signatory</option>
              <option value="witness">Witness</option>
            </select>
            <button disabled={busy} className={button}>Add person</button>
          </form>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold text-gray-900 mb-2">Identity checks</h2>
        <ul className="text-sm text-gray-800 mb-3 space-y-1">
          {data.checks.map((c) => (
            <li key={c.id}>
              {nameOf(c.signatory_id)}: <span className={c.outcome === 'passed' ? 'text-green-700' : 'text-red-600'}>{c.outcome}</span>
              <span className="text-xs text-gray-500">
                {' '}· {ID_LABELS[c.id_type]}{c.id_number_last4 ? ` ending ${c.id_number_last4}` : ''} · {c.checked_by_name} · {new Date(c.checked_at).toLocaleDateString()}
              </span>
            </li>
          ))}
          {data.checks.length === 0 && <li className="text-gray-500">None yet.</li>}
        </ul>
        {canEdit && (
          <form className="flex flex-wrap gap-2" onSubmit={async (e) => {
            e.preventDefault()
            if (await run(`${api}/people`, json('POST', { action: 'identity_check', ...check }))) setCheck(EMPTY_CHECK)
          }}>
            <select aria-label="Person checked" className={input} value={check.signatory_id} onChange={(e) => setCheck({ ...check, signatory_id: e.target.value })}>
              <option value="">{a.client.full_name} (applicant)</option>
              {data.signatories.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
            <select aria-label="Type of ID" className={input} value={check.id_type} onChange={(e) => setCheck({ ...check, id_type: e.target.value })}>
              {Object.entries(ID_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <input aria-label="Last 4 characters of ID number" placeholder="Last 4 of number" maxLength={4} className={input} value={check.id_number_last4}
              onChange={(e) => setCheck({ ...check, id_number_last4: e.target.value })} />
            <select aria-label="Outcome" className={input} value={check.outcome} onChange={(e) => setCheck({ ...check, outcome: e.target.value })}>
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
            </select>
            <button disabled={busy} className={button}>Record check</button>
          </form>
        )}
      </section>

      <section className={card}>
        <h2 className="font-semibold text-gray-900 mb-2">History</h2>
        <ul className="text-xs text-gray-600 space-y-1">
          {data.history.map((h) => (
            <li key={h.id}>
              {new Date(h.created_at).toLocaleString()} · {h.event_type.replace(/_/g, ' ')} · {h.actor_name || 'System'}{h.reason ? ` · ${h.reason}` : ''}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
