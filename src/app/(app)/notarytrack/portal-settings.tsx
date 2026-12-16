'use client'

import { useEffect, useState } from 'react'

export default function PortalSettings() {
  const [data, setData] = useState<{ portalPath: string; paymentInstructions: string; canManage: boolean } | null>(null)
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    fetch('/api/notarytrack/settings').then(async (res) => {
      if (!res.ok) return
      const body = await res.json()
      setData(body)
      setText(body.paymentInstructions)
    })
  }, [])

  if (!data) return null
  const link = `${window.location.origin}${data.portalPath}`

  const save = async () => {
    const res = await fetch('/api/notarytrack/settings', {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ payment_instructions: text }),
    })
    setMessage(res.ok ? 'Saved' : (await res.json()).error)
  }

  return (
    <section className="bg-white border border-gray-200 rounded-lg p-4 mt-6">
      <h2 className="font-semibold text-gray-900 mb-1">Client portal</h2>
      <p className="text-sm text-gray-600 mb-1">Send clients this link. They sign in with their email address.</p>
      <p className="text-sm break-all mb-4"><a href={data.portalPath} target="_blank" className="text-blue-600">{link}</a></p>
      <label className="block text-sm text-gray-700">
        Payment instructions shown to clients (your bank name, account name and number)
        <textarea rows={4} readOnly={!data.canManage} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm mt-1" value={text}
          onChange={(e) => { setText(e.target.value); setMessage('') }} />
      </label>
      {data.canManage ? (
        <button onClick={save} className="mt-2 bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700">Save</button>
      ) : <p className="text-xs text-gray-500 mt-1">Only an owner or admin can change this.</p>}
      {message && <span className="text-sm text-gray-600 ml-3">{message}</span>}
    </section>
  )
}
