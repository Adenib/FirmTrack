'use client'

import { useState } from 'react'

type Preview = {
  total: number; toImport: number; duplicates: number; newClients?: number
  unmatchedStaff?: { initials: string; count: number }[]
  problems: string[]; problemCount: number
}

// Download an upload format, then upload the filled file: a preview first,
// and nothing is saved until the person confirms.
export default function ExcelUpload({ endpoint, noun, onDone }: { endpoint: string; noun: string; onDone?: () => void }) {
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [result, setResult] = useState<{ imported: number; duplicates: number } | null>(null)

  const send = async (f: File, dry: boolean) => {
    setBusy(true)
    setError('')
    const body = new FormData()
    body.append('file', f)
    const res = await fetch(`${endpoint}${dry ? '?dry=1' : ''}`, { method: 'POST', body })
    const out = await res.json().catch(() => ({ error: 'That did not work. Try again' }))
    setBusy(false)
    if (!res.ok) { setError(out.error); return null }
    return out
  }

  const choose = async (f: File | undefined) => {
    setResult(null)
    setPreview(null)
    setFile(f || null)
    if (f) setPreview(await send(f, true))
  }

  const confirm = async () => {
    if (!file) return
    const out = await send(file, false)
    if (out) {
      setResult(out)
      setPreview(null)
      setFile(null)
      onDone?.()
    }
  }

  return (
    <div className="mb-6">
      <button type="button" onClick={() => setOpen(!open)} className="border border-blue-600 text-blue-600 px-3 py-2 rounded-md text-sm hover:bg-blue-50">
        Upload {noun} from Excel
      </button>
      {open && (
        <section className="bg-white border border-gray-200 rounded-lg p-4 mt-3 space-y-3 text-sm">
          <p className="font-medium text-gray-900">1. Get the upload format</p>
          <p className="text-gray-600">A blank Excel file with the right headers, made fresh when you click. Fill in one row per matter.</p>
          <a href={endpoint} className="inline-block bg-blue-600 text-white px-3 py-2 rounded-md hover:bg-blue-700">Download upload format</a>

          <p className="font-medium text-gray-900 pt-2">2. Upload your filled file</p>
          <label className={`inline-block cursor-pointer bg-blue-600 text-white px-3 py-2 rounded-md hover:bg-blue-700 ${busy ? 'opacity-50 pointer-events-none' : ''}`}>
            Choose Excel file
            <input type="file" accept=".xlsx" className="hidden" disabled={busy} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <span className="ml-3 text-gray-600">{file ? file.name : 'No file chosen (.xlsx only)'}</span>
          {busy && <p className="text-gray-500">Working. A large list can take a minute...</p>}
          {error && <p className="text-red-600">{error}</p>}

          {preview && (
            <div className="bg-gray-50 border border-gray-200 rounded-md p-3 space-y-1">
              <p>{preview.total} {noun} found in the file.</p>
              <p><span className="font-medium">{preview.toImport}</span> will be added.</p>
              {preview.duplicates > 0 && <p className="text-amber-700">{preview.duplicates} skipped because that matter number already exists or is repeated in the file.</p>}
              {!!preview.newClients && <p className="text-amber-700">{preview.newClients} clients are not in FirmTrack yet and will be created from these rows.</p>}
              {!!preview.unmatchedStaff?.length && (
                <p className="text-amber-700">
                  Staff initials with no matching lawyer (kept in the matter description instead):{' '}
                  {preview.unmatchedStaff.slice(0, 8).map((s) => `${s.initials} (${s.count})`).join(', ')}
                  {preview.unmatchedStaff.length > 8 ? ' and more' : ''}. Add them in Admin &gt; Lawyers, linked to a user, before uploading if you want them matched.
                </p>
              )}
              {preview.problemCount > 0 && (
                <div className="text-red-600">
                  <p>{preview.problemCount} rows have a problem:</p>
                  <ul className="list-disc ml-5">{preview.problems.slice(0, 5).map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              )}
              <button type="button" disabled={busy || preview.toImport === 0} onClick={confirm} className="mt-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50">
                Add {preview.toImport} {noun}
              </button>
            </div>
          )}
          {result && <p className="text-green-700">Added {result.imported} {noun}{result.duplicates > 0 ? `, skipped ${result.duplicates} that already existed` : ''}.</p>}
        </section>
      )}
    </div>
  )
}
