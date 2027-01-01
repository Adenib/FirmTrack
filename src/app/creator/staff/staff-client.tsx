// @ts-nocheck
'use client'

import { useEffect, useState } from 'react'

const CADRES = ['admin', 'accounts', 'developer', 'sales']

const cadreBadge = {
  admin: 'bg-purple-100 text-purple-700',
  accounts: 'bg-blue-100 text-blue-700',
  developer: 'bg-green-100 text-green-700',
  sales: 'bg-pink-100 text-pink-700',
  creator: 'bg-gray-200 text-gray-700',
}

export default function StaffClient({ currentAdminId }) {
  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [nickname, setNickname] = useState('')
  const [cadre, setCadre] = useState('developer')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    const res = await fetch('/api/creator/staff')
    const result = await res.json()
    if (res.ok) setStaff(result.staff || [])
    else setError(result.error || 'Could not load staff')
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  // Keep the Online column fresh without reloading the page.
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(async () => {
      setNow(Date.now())
      const res = await fetch('/api/creator/staff')
      if (res.ok) setStaff((await res.json()).staff || [])
    }, 30_000)
    return () => clearInterval(t)
  }, [])

  const seenText = (iso) => {
    if (!iso) return 'Never'
    const mins = Math.floor((now - new Date(iso).getTime()) / 60000)
    if (mins < 1) return 'Just now'
    if (mins < 60) return `${mins} min ago`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} hr ago`
    return new Date(iso).toLocaleDateString()
  }

  const [pickQuery, setPickQuery] = useState('')
  const [people, setPeople] = useState([])
  const [pickOpen, setPickOpen] = useState(false)
  const [pickedFirm, setPickedFirm] = useState(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!pickOpen) return
    const t = setTimeout(async () => {
      const res = await fetch(`/api/creator/staff?tenantAdmins=1&q=${encodeURIComponent(pickQuery)}`)
      if (res.ok) setPeople((await res.json()).people || [])
    }, 200)
    return () => clearTimeout(t)
  }, [pickQuery, pickOpen])

  const choosePerson = (p) => {
    setEmail(p.email)
    setPickedFirm(p)
    setPickOpen(false)
    setPickQuery('')
  }

  const handleAdd = async (e) => {
    e.preventDefault()
    const picked = pickedFirm && pickedFirm.email === email ? pickedFirm : null
    if (
      picked &&
      !window.confirm(
        `${picked.email} is also ${picked.role} at ${picked.firm || 'a firm'}, and will keep that login. ` +
          `Creator Console access can open every firm's data, and it will share this one password. ` +
          `A separate company login is safer. Add them anyway?`
      )
    ) {
      return
    }
    setSubmitting(true)
    setFormError('')

    const res = await fetch('/api/creator/staff', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: fullName, nickname, cadre }),
    })
    const result = await res.json()
    if (!res.ok) {
      setFormError(result.error || 'Could not add staff member')
    } else {
      setEmail('')
      setPassword('')
      setFullName('')
      setNickname('')
      setCadre('developer')
      setPickedFirm(null)
      setNotice(emailMessage(result.emailStatus, 'Staff member added.'))
      await load()
    }
    setSubmitting(false)
  }

  const emailMessage = (status, prefix) =>
    status === 'sent'
      ? `${prefix} Email sent.`
      : status === 'skipped'
        ? `${prefix} No email was sent (email is not set up, or the address is a test address).`
        : `${prefix} The email could not be sent. Try Resend email.`

  const handleResend = async (member) => {
    setBusyId(member.id)
    setError('')
    setNotice('')
    const res = await fetch('/api/creator/staff', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: member.id }),
    })
    const result = await res.json()
    if (!res.ok) setError(result.error || 'Could not resend the email')
    else setNotice(emailMessage(result.emailStatus, `${member.email}:`))
    setBusyId(null)
  }

  const handleToggleStatus = async (member) => {
    setBusyId(member.id)
    setError('')
    const res = await fetch('/api/creator/staff', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: member.id, status: member.status === 'active' ? 'inactive' : 'active' }),
    })
    const result = await res.json()
    if (!res.ok) setError(result.error || 'Could not update status')
    else await load()
    setBusyId(null)
  }

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Platform Staff</h1>
      <p className="text-gray-600 mb-6">
        Give people access to the Creator Console. Admin sees everything; Accounts sees Overview + Revenue;
        Developer sees Overview + Organizations; Sales sees only Sales Chat.
      </p>

      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
        <p className="font-medium text-gray-900 mb-3">Add staff</p>
        <div className="mb-3 relative">
          <label className="block text-xs text-gray-500 mb-1">Pick a firm admin (optional). They keep their existing password.</label>
          <input
            type="text"
            value={pickQuery}
            placeholder="Search by email or firm name"
            onFocus={() => setPickOpen(true)}
            onChange={(e) => { setPickQuery(e.target.value); setPickOpen(true) }}
            className="w-full px-2 py-1.5 border rounded text-sm"
          />
          {pickOpen && (
            <div className="absolute z-10 mt-1 w-full max-h-64 overflow-auto bg-white border rounded shadow">
              {people.length === 0 ? (
                <p className="px-3 py-2 text-xs text-gray-500">No firm admins found</p>
              ) : (
                people.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => choosePerson(p)}
                    className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                  >
                    <span className="text-gray-900">{p.email}</span>
                    <span className="text-gray-500 text-xs"> · {p.firm || 'no firm'} · {p.role}</span>
                  </button>
                ))
              )}
              <button type="button" onClick={() => setPickOpen(false)} className="block w-full text-right px-3 py-1 text-xs text-gray-400 hover:text-gray-600">Close</button>
            </div>
          )}
        </div>
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-2 py-1.5 border rounded text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Password (only if they don&apos;t already have a FirmTrack login)</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-2 py-1.5 border rounded text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Full name</label>
            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-2 py-1.5 border rounded text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Nickname</label>
            <input type="text" value={nickname} onChange={(e) => setNickname(e.target.value)} className="w-full px-2 py-1.5 border rounded text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Cadre</label>
            <select value={cadre} onChange={(e) => setCadre(e.target.value)} className="w-full px-2 py-1.5 border rounded text-sm">
              {CADRES.map((c) => (
                <option key={c} value={c} className="capitalize">
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="text-sm bg-blue-600 text-white px-3 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Adding...' : 'Add staff'}
            </button>
          </div>
        </form>
        {formError && <p className="text-red-600 text-xs mt-2">{formError}</p>}
      </div>

      {notice && <p className="text-green-700 text-sm mb-4">{notice}</p>}
      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {loading ? (
        <p className="text-gray-500 text-sm">Loading...</p>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 text-gray-500 font-medium">Name</th>
                <th className="text-left px-4 py-3 text-gray-500 font-medium">Email</th>
                <th className="text-left px-4 py-3 text-gray-500 font-medium">Cadre</th>
                <th className="text-left px-4 py-3 text-gray-500 font-medium">Online</th>
                <th className="text-left px-4 py-3 text-gray-500 font-medium">Status</th>
                <th className="text-left px-4 py-3 text-gray-500 font-medium">Added</th>
                <th className="text-left px-4 py-3 text-gray-500 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {staff.map((member) => (
                <tr key={member.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-900">
                    {member.nickname || member.full_name || '—'}
                    {member.also && (
                      <span className="block text-xs text-amber-700">
                        Also {member.also.role} at {member.also.firm || 'a firm'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{member.email}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded capitalize font-medium ${cadreBadge[member.role] || 'bg-gray-100 text-gray-600'}`}>
                      {member.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    {member.status === 'active' && member.last_seen_at && now - new Date(member.last_seen_at).getTime() <= 150000 ? (
                      <span className="text-green-700"><span className="inline-block w-2 h-2 rounded-full bg-green-500 mr-1.5" />Online</span>
                    ) : (
                      <span className="text-gray-500"><span className="inline-block w-2 h-2 rounded-full bg-gray-300 mr-1.5" />{seenText(member.last_seen_at)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded ${member.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                      {member.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{new Date(member.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3 space-x-3">
                    {member.status === 'active' && (
                      <button
                        type="button"
                        disabled={busyId === member.id}
                        onClick={() => handleResend(member)}
                        className="text-xs text-blue-600 hover:underline disabled:opacity-50"
                      >
                        Resend email
                      </button>
                    )}
                    {member.role !== 'creator' && (
                      <button
                        type="button"
                        disabled={busyId === member.id || (member.id === currentAdminId && member.status === 'active')}
                        onClick={() => handleToggleStatus(member)}
                        className="text-xs text-blue-600 hover:underline disabled:opacity-50"
                        title={member.id === currentAdminId ? "You can't deactivate your own access" : undefined}
                      >
                        {member.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
