'use client'

import { useCallback, useEffect, useState } from 'react'
import { uploadFile } from '@/lib/storage/upload-file'
import AvailabilityPanel from './availability-panel'
import { NOTARY_TRANSITIONS, type NotaryStatus } from '@/lib/notarytrack/notary-status'

type Notary = {
  id: string
  user_id: string
  name: string
  registration_number: string
  state: string | null
  appointment_date: string | null
  expires_on: string | null
  status: NotaryStatus
  has_evidence: boolean
  listed_publicly: boolean
  public_bio: string | null
}
type Staff = { id: string; full_name: string | null; email: string }

const ACTION: Record<NotaryStatus, string> = {
  pending: 'Reset', verified: 'Mark verified', active: 'Activate',
  suspended: 'Suspend', expired: 'Mark expired', revoked: 'Revoke',
}
const EMPTY = { user_id: '', registration_number: '', state: '', appointment_date: '', expires_on: '', listed_publicly: false, public_bio: '' }
const input = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm'

export default function NotariesPage() {
  const [notaries, setNotaries] = useState<Notary[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [canManage, setCanManage] = useState(false)
  const [me, setMe] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const res = await fetch('/api/notarytrack/notaries')
    const body = await res.json()
    if (!res.ok) setError(body.error)
    else {
      setNotaries(body.notaries)
      setStaff(body.staff)
      setCanManage(body.canManage)
      setMe(body.userId)
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const settle = async (send: () => Promise<Response>) => {
    setBusy(true)
    setError('')
    const res = await send()
    if (res.ok) await load()
    else setError((await res.json().catch(() => ({ error: 'That did not work. Try again' }))).error)
    setBusy(false)
    return res.ok
  }
  const run = (url: string, init: RequestInit) => settle(() => fetch(url, init))
  const json = (method: string, payload: unknown): RequestInit => ({
    method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  })

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const { user_id, ...details } = form
    const payload = editingId ? { id: editingId, ...details } : { user_id, ...details }
    if (await run('/api/notarytrack/notaries', json(editingId ? 'PATCH' : 'POST', payload))) {
      setForm(EMPTY)
      setEditingId(null)
    }
  }

  const edit = (n: Notary) => {
    setEditingId(n.id)
    setForm({
      user_id: n.user_id, registration_number: n.registration_number, state: n.state || '',
      appointment_date: n.appointment_date || '', expires_on: n.expires_on || '',
      listed_publicly: n.listed_publicly, public_bio: n.public_bio || '',
    })
  }

  const changeStatus = (n: Notary, status: NotaryStatus) => {
    if (status === 'revoked' && !window.confirm(`Revoke ${n.name}? This cannot be undone.`)) return
    run('/api/notarytrack/notaries', json('PATCH', { id: n.id, status }))
  }

  const upload = (id: string, file: File | undefined) => {
    if (file) settle(() => uploadFile('/api/notarytrack/notaries/evidence', file, { id }))
  }

  const view = async (id: string) => {
    const res = await fetch(`/api/notarytrack/notaries/evidence?id=${id}`)
    const body = await res.json()
    if (res.ok) window.location.assign(body.url)
    else setError(body.error)
  }

  const available = staff.filter((u) => !notaries.some((n) => n.user_id === u.id))

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Notaries</h1>
      <p className="text-gray-600 mb-6">
        Record each Notary&apos;s registration and check the evidence. Only an active Notary can perform a notarial act.
        FirmTrack does not grant Notary status.
      </p>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {canManage && (
        <form onSubmit={submit} className="bg-white border border-gray-200 rounded-lg p-4 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {!editingId && (
            <label className="text-sm text-gray-700">Staff member
              <select required className={input} value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })}>
                <option value="">Choose...</option>
                {available.map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
              </select>
            </label>
          )}
          <label className="text-sm text-gray-700">Supreme Court registration number
            <input required className={input} value={form.registration_number} onChange={(e) => setForm({ ...form, registration_number: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700">State of practice
            <input className={input} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700">Date of appointment
            <input type="date" className={input} value={form.appointment_date} onChange={(e) => setForm({ ...form, appointment_date: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700">Expiry or review date
            <input type="date" className={input} value={form.expires_on} onChange={(e) => setForm({ ...form, expires_on: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700 sm:col-span-2">Short public description (optional)
            <textarea rows={2} maxLength={500} className={input} value={form.public_bio} onChange={(e) => setForm({ ...form, public_bio: e.target.value })} />
          </label>
          <label className="text-sm text-gray-700 sm:col-span-2 flex items-center gap-2">
            <input type="checkbox" checked={form.listed_publicly} onChange={(e) => setForm({ ...form, listed_publicly: e.target.checked })} />
            List this Notary on the firm&apos;s public directory (once active, and only if the directory is switched on)
          </label>
          <div className="sm:col-span-2 flex items-center gap-2">
            <button disabled={busy} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">
              {editingId ? 'Save details' : 'Add Notary'}
            </button>
            {editingId && (
              <>
                <button type="button" onClick={() => { setEditingId(null); setForm(EMPTY) }} className="text-sm text-gray-600 px-3">Cancel</button>
                <span className="text-xs text-amber-700">Changing the number or appointment date means verifying again.</span>
              </>
            )}
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : notaries.length === 0 ? (
        <p className="text-sm text-gray-500">No Notaries yet.</p>
      ) : (
        <ul className="space-y-2">
          {notaries.map((n) => (
            <li key={n.id} className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between gap-4">
                <div>
                  <p className="font-medium text-gray-900">{n.name}</p>
                  <p className="text-xs text-gray-500">
                    {n.registration_number}
                    {n.state ? ` · ${n.state}` : ''}
                    {n.expires_on ? ` · expires ${n.expires_on}` : ''}
                    {n.has_evidence ? '' : ' · no evidence uploaded'}
                  </p>
                </div>
                <span className="text-xs px-2 py-1 h-fit rounded-full bg-blue-100 text-blue-700 capitalize">{n.status}</span>
              </div>
              <button onClick={() => setOpenId(openId === n.id ? null : n.id)} className="text-sm text-blue-600 mt-2">
                {openId === n.id ? 'Hide availability' : 'Availability'}
              </button>
              {openId === n.id && <AvailabilityPanel notaryId={n.id} canEdit={canManage || n.user_id === me} />}
              {canManage && (
                <div className="flex flex-wrap items-center gap-3 mt-3 text-sm">
                  {NOTARY_TRANSITIONS[n.status].map((s) => (
                    <button key={s} disabled={busy} onClick={() => changeStatus(n, s)} className={s === 'revoked' ? 'text-red-600' : 'text-blue-600'}>
                      {ACTION[s]}
                    </button>
                  ))}
                  <button onClick={() => edit(n)} className="text-gray-600">Edit</button>
                  {n.has_evidence && <button onClick={() => view(n.id)} className="text-gray-600">View evidence</button>}
                  <label className="text-gray-600 cursor-pointer">
                    {n.has_evidence ? 'Replace evidence' : 'Upload evidence'}
                    <input type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" disabled={busy}
                      onChange={(e) => { upload(n.id, e.target.files?.[0]); e.target.value = '' }} />
                  </label>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
