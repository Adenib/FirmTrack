'use client'

import { useState } from 'react'

// Fingerprints the chosen file in the browser. Nothing is uploaded.
export default function HashCheck({ expected }: { expected: string }) {
  const [result, setResult] = useState<'match' | 'differs' | null>(null)

  const check = async (file: File | undefined) => {
    setResult(null)
    if (!file) return
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
    setResult(hex === expected ? 'match' : 'differs')
  }

  return (
    <section className="bg-white border border-gray-200 rounded-lg p-4 mb-4">
      <h2 className="font-semibold text-gray-900 mb-1">Check your copy</h2>
      <p className="text-xs text-gray-500 mb-2">
        Choose the electronic file you were given. It stays on your device. A printout or a new scan will not match.
      </p>
      <input type="file" aria-label="Choose your copy of the document" className="text-sm" onChange={(e) => check(e.target.files?.[0])} />
      {result === 'match' && <p className="text-sm text-green-700 mt-2">This is the exact file that was certified.</p>}
      {result === 'differs' && <p className="text-sm text-red-600 mt-2">This file is not the one that was certified.</p>}
    </section>
  )
}
