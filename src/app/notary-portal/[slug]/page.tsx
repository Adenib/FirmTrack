'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { STATUS_LABELS, type ApplicationStatus } from '@/lib/notarytrack/lifecycle'

type Me = {
  firmName: string
  signedIn: boolean
  email?: string
  client?: { full_name: string } | null
  services?: { id: string; name: string; description: string | null; fee: number; currency: string; required_documents: string[] }[]
  applications?: { id: string; reference: string; status: ApplicationStatus; created_at: string; service: { name: string } | null }[]
}

const input = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm'
const button = 'bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50'
const card = 'bg-white border border-gray-200 rounded-lg p-4 mb-4'

export default function PortalHome() {
  const { slug } = useParams<{ slug: string }>()
  const router = useRouter()
  const api = `/api/notary-portal/${slug}`
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [profile, setProfile] = useState({ full_name: '', phone: '', client_type: 'individual', company_name: '' })
  const [request, setRequest] = useState({ service_id: '', notes: '' })

  const load = useCallback(async () => {
    const res = await fetch(`${api}/me`)
    const body = await res.json()
    if (res.ok) setMe(body)
    else setError(body.error)
  }, [api])

  useEffect(() => { load() }, [load])

  const post = async (path: string, payload?: unknown) => {
    setBusy(true)
    setError('')
    const res = await fetch(`${api}${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload ?? {}),
    })
    const body = await res.json()
    setBusy(false)
    if (!res.ok) setError(body.error)
    return res.ok ? body : null
  }

  if (!me) return <main className="max-w-xl mx-auto p-6 text-sm text-gray-500">{error || 'Loading...'}</main>
  const service = me.services?.find((s) => s.id === request.service_id)

  return (
    <main className="max-w-xl mx-auto p-6">
      <div className="flex justify-between items-start gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{me.firmName}</h1>
          <p className="text-sm text-gray-600">Notarisation portal{me.signedIn ? ` · ${me.email}` : ''}</p>
        </div>
        {me.signedIn && (
          <button className="text-sm text-blue-600 shrink-0" onClick={async () => { await post('/signout'); setSent(false); load() }}>Sign out</button>
        )}
      </div>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      {!me.signedIn ? (
        sent ? (
          <p className={card}>Check {email} for a sign-in link. It works once. If nothing arrives in a few minutes, check the address and your spam folder.</p>
        ) : (
          <form className={card} onSubmit={async (e) => { e.preventDefault(); if (await post('/request-link', { email })) setSent(true) }}>
            <label className="block text-sm text-gray-700 mb-3">
              Your email address. We will send you a link to sign in or to start.
              <input required type="email" autoComplete="email" className={`${input} mt-1`} value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <button disabled={busy} className={button}>Email me a sign-in link</button>
          </form>
        )
      ) : !me.client ? (
        <form className={`${card} space-y-3`} onSubmit={async (e) => { e.preventDefault(); if (await post('/profile', profile)) load() }}>
          <h2 className="font-semibold text-gray-900">Your details</h2>
          <input required aria-label="Full name" placeholder="Full name" className={input} value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} />
          <input aria-label="Phone" placeholder="Phone" className={input} value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
          <select aria-label="Applying as" className={input} value={profile.client_type} onChange={(e) => setProfile({ ...profile, client_type: e.target.value })}>
            <option value="individual">Applying for myself</option>
            <option value="company">For a company</option>
            <option value="representative">As a representative or agent</option>
          </select>
          {profile.client_type !== 'individual' && (
            <input aria-label="Company or principal" placeholder="Company or principal" className={input} value={profile.company_name} onChange={(e) => setProfile({ ...profile, company_name: e.target.value })} />
          )}
          <button disabled={busy} className={button}>Continue</button>
        </form>
      ) : (
        <>
          <form className={`${card} space-y-3`} onSubmit={async (e) => {
            e.preventDefault()
            const created = await post('/applications', request)
            if (created) router.push(`/notary-portal/${slug}/applications/${created.application.id}`)
          }}>
            <h2 className="font-semibold text-gray-900">New application</h2>
            <select required aria-label="Service" className={input} value={request.service_id} onChange={(e) => setRequest({ ...request, service_id: e.target.value })}>
              <option value="">Choose a service</option>
              {me.services?.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.currency} {Number(s.fee).toLocaleString()})</option>)}
            </select>
            {service && (
              <p className="text-xs text-gray-500">
                {service.description}{service.required_documents.length ? ` You will need: ${service.required_documents.join(', ')}.` : ''}
              </p>
            )}
            <textarea rows={2} aria-label="Anything the firm should know" placeholder="Anything the firm should know (optional)" className={input} value={request.notes} onChange={(e) => setRequest({ ...request, notes: e.target.value })} />
            <button disabled={busy} className={button}>Start application</button>
          </form>

          <h2 className="font-semibold text-gray-900 mb-2">My applications</h2>
          {me.applications?.length === 0 && <p className="text-sm text-gray-500">None yet.</p>}
          <ul className="space-y-2">
            {me.applications?.map((a) => (
              <li key={a.id}>
                <Link href={`/notary-portal/${slug}/applications/${a.id}`} className="flex justify-between gap-4 bg-white border border-gray-200 rounded-lg p-4 hover:border-blue-300">
                  <div>
                    <p className="font-medium text-gray-900">{a.reference}</p>
                    <p className="text-xs text-gray-500">{a.service?.name} · {new Date(a.created_at).toLocaleDateString()}</p>
                  </div>
                  <span className="text-xs px-2 py-1 h-fit rounded-full bg-blue-100 text-blue-700">{STATUS_LABELS[a.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}
