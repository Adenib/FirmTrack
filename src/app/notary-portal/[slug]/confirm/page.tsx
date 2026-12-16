'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useState } from 'react'

export default function ConfirmPage() {
  const { slug } = useParams<{ slug: string }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const signIn = async () => {
    setBusy(true)
    const query = new URLSearchParams(window.location.search)
    const res = await fetch(`/api/notary-portal/${slug}/confirm`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token_hash: query.get('token_hash'), type: query.get('type') }),
    })
    if (res.ok) window.location.replace(`/notary-portal/${slug}`)
    else {
      setError((await res.json()).error)
      setBusy(false)
    }
  }

  return (
    <main className="max-w-xl mx-auto p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Sign in</h1>
      {error ? (
        <p className="text-sm text-red-600">{error} <Link href={`/notary-portal/${slug}`} className="text-blue-600">Back to sign in</Link></p>
      ) : (
        <button onClick={signIn} disabled={busy} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">
          Continue to the portal
        </button>
      )}
    </main>
  )
}
