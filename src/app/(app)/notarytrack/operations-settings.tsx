'use client'

import { useEffect, useState } from 'react'

type Settings = { directoryPath: string; retentionYears: number | null; directoryEnabled: boolean; directoryIntro: string; canManage: boolean }

const input = 'w-full border border-gray-300 rounded-md px-3 py-2 text-sm'
const send = (payload: unknown): RequestInit => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })

// Public directory and record retention. Owners and admins change them.
export default function OperationsSettings() {
  const [data, setData] = useState<Settings | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [intro, setIntro] = useState('')
  const [years, setYears] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    fetch('/api/notarytrack/settings').then(async (res) => {
      if (!res.ok) return
      const body: Settings = await res.json()
      setData(body)
      setEnabled(body.directoryEnabled)
      setIntro(body.directoryIntro)
      setYears(body.retentionYears ? String(body.retentionYears) : '')
    })
  }, [])

  if (!data) return null

  const save = async (payload: unknown) => {
    const res = await fetch('/api/notarytrack/settings', send(payload))
    setMessage(res.ok ? 'Saved' : (await res.json()).error)
  }
  const link = `${window.location.origin}${data.directoryPath}`

  return (
    <>
      <section className="bg-white border border-gray-200 rounded-lg p-4 mt-6">
        <h2 className="font-semibold text-gray-900 mb-1">Public Notary directory</h2>
        <p className="text-sm text-gray-600 mb-2">
          A public page listing the Notaries you choose to show, with your services and fees. Choose who is listed on the Notaries page.
        </p>
        <label className="flex items-center gap-2 text-sm text-gray-700 mb-2">
          <input type="checkbox" disabled={!data.canManage} checked={enabled} onChange={(e) => { setEnabled(e.target.checked); setMessage('') }} />
          Show the directory to the public
        </label>
        {enabled && <p className="text-sm break-all mb-2"><a href={data.directoryPath} target="_blank" className="text-blue-600">{link}</a></p>}
        <textarea rows={3} maxLength={1000} placeholder="A short introduction (optional)" readOnly={!data.canManage} className={input}
          value={intro} onChange={(e) => { setIntro(e.target.value); setMessage('') }} />
        {data.canManage && (
          <button onClick={() => save({ directory_enabled: enabled, directory_intro: intro })} className="mt-2 bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700">Save</button>
        )}
      </section>

      <section className="bg-white border border-gray-200 rounded-lg p-4 mt-6">
        <h2 className="font-semibold text-gray-900 mb-1">Keeping records</h2>
        <p className="text-sm text-gray-600 mb-2">
          How many years to keep the files of finished applications (documents and ID copies). After that they are listed on the Retention page for an owner or admin to approve for removal.
          Leave blank to keep them for ever.
        </p>
        <label className="text-sm text-gray-700">Years
          <input type="number" min={1} max={100} readOnly={!data.canManage} className={`${input} max-w-[8rem] block`} value={years}
            onChange={(e) => { setYears(e.target.value); setMessage('') }} />
        </label>
        {data.canManage && (
          <button onClick={() => save({ retention_years: years === '' ? null : Number(years) })} className="mt-2 bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700">Save</button>
        )}
        {message && <span className="text-sm text-gray-600 ml-3">{message}</span>}
      </section>
    </>
  )
}
