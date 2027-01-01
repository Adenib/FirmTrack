// @ts-nocheck
'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Client = {
  id: string
  name: string
  email: string | null
  phone: string | null
  company: string | null
  client_code?: string | null
  location?: string | null
  created_at: string
}

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [company, setCompany] = useState('')
  const [billingCurrency, setBillingCurrency] = useState('NGN')
  const [currencyOptions, setCurrencyOptions] = useState(['NGN'])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadBusy, setUploadBusy] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [preview, setPreview] = useState(null)
  const [uploadResult, setUploadResult] = useState(null)

  const sendUpload = async (file: File, dry: boolean) => {
    setUploadBusy(true)
    setUploadError('')
    const body = new FormData()
    body.append('file', file)
    const res = await fetch(`/api/admin/clients/import${dry ? '?dry=1' : ''}`, { method: 'POST', body })
    const result = await res.json().catch(() => ({ error: 'That did not work. Try again' }))
    setUploadBusy(false)
    if (!res.ok) { setUploadError(result.error); return null }
    return result
  }

  const choosePickedFile = async (file: File | undefined) => {
    setUploadResult(null)
    setPreview(null)
    setUploadFile(file || null)
    if (file) setPreview(await sendUpload(file, true))
  }

  const confirmUpload = async () => {
    if (!uploadFile) return
    const result = await sendUpload(uploadFile, false)
    if (result) {
      setUploadResult(result)
      setPreview(null)
      setUploadFile(null)
      await loadClients()
    }
  }

  const loadClients = async () => {
    setLoading(true)
    const supabase = createClient()
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) setError(error.message)
    else setClients(data || [])
    setLoading(false)
  }

  const loadCurrencyOptions = async () => {
    const response = await fetch('/api/accounttrack/currency-settings')
    if (!response.ok) return
    const result = await response.json()
    const options = [result.base_currency, ...(result.enabled_currencies || [])]
    setCurrencyOptions(options)
    setBillingCurrency(result.base_currency)
  }

  useEffect(() => {
    loadClients()
    loadCurrencyOptions()
  }, [])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')

    const response = await fetch('/api/admin/clients', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email, phone, company, billing_currency: billingCurrency }),
    })

    const result = await response.json()

    if (!response.ok) {
      setError(result.error || 'Could not create client')
      setSubmitting(false)
      return
    }

    setName('')
    setEmail('')
    setPhone('')
    setCompany('')
    setBillingCurrency(currencyOptions[0])
    setSubmitting(false)
    await loadClients()
  }

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Clients</h1>
      <div className="flex items-start justify-between gap-4 mb-6">
        <p className="text-gray-600">Manage clients your organization works with.</p>
        <button
          type="button"
          onClick={() => setShowUpload(!showUpload)}
          className="shrink-0 border border-blue-600 text-blue-600 px-3 py-2 rounded-md text-sm hover:bg-blue-50"
        >
          Upload from Excel
        </button>
      </div>

      {showUpload && (
        <section className="bg-white border border-gray-200 rounded-lg p-4 mb-6 space-y-3 text-sm">
          <p className="font-medium text-gray-900">1. Get the upload format</p>
          <p className="text-gray-600">
            A blank Excel file with the right headers, made fresh when you click. Fill in one client per row. Only Client Name is required.
          </p>
          <a href="/api/admin/clients/import" className="inline-block bg-blue-600 text-white px-3 py-2 rounded-md hover:bg-blue-700">
            Download upload format
          </a>

          <p className="font-medium text-gray-900 pt-2">2. Upload your filled file</p>
          <label className={`inline-block cursor-pointer bg-blue-600 text-white px-3 py-2 rounded-md hover:bg-blue-700 ${uploadBusy ? 'opacity-50 pointer-events-none' : ''}`}>
            Choose Excel file
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              disabled={uploadBusy}
              onChange={(e) => { choosePickedFile(e.target.files?.[0]); e.target.value = '' }}
            />
          </label>
          <span className="ml-3 text-gray-600">{uploadFile ? uploadFile.name : 'No file chosen (.xlsx only)'}</span>
          {uploadBusy && <p className="text-gray-500">Working...</p>}
          {uploadError && <p className="text-red-600">{uploadError}</p>}

          {preview && (
            <div className="bg-gray-50 border border-gray-200 rounded-md p-3 space-y-1">
              <p>{preview.total} clients found in the file.</p>
              <p><span className="font-medium">{preview.toImport}</span> will be added.</p>
              {preview.duplicates > 0 && (
                <p className="text-amber-700">
                  {preview.duplicates} skipped because a client with the same name already exists or is repeated in the file
                  {preview.duplicateNames.length > 0 && ` (for example ${preview.duplicateNames.slice(0, 3).join(', ')})`}.
                </p>
              )}
              {preview.problemCount > 0 && (
                <div className="text-red-600">
                  <p>{preview.problemCount} rows cannot be used:</p>
                  <ul className="list-disc ml-5">{preview.problems.slice(0, 5).map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              )}
              <button
                type="button"
                disabled={uploadBusy || preview.toImport === 0}
                onClick={confirmUpload}
                className="mt-2 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                Add {preview.toImport} clients
              </button>
            </div>
          )}
          {uploadResult && (
            <p className="text-green-700">
              Added {uploadResult.imported} clients{uploadResult.duplicates > 0 ? `, skipped ${uploadResult.duplicates} that already existed` : ''}.
            </p>
          )}
        </section>
      )}

      <form onSubmit={handleCreate} className="bg-white border border-gray-200 rounded-lg p-4 mb-8 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            placeholder="Client name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 border rounded-md"
          />
          <input
            type="text"
            placeholder="Company (optional)"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className="px-3 py-2 border rounded-md"
          />
          <input
            type="email"
            placeholder="Email (optional)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 border rounded-md"
          />
          <input
            type="text"
            placeholder="Phone (optional)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="px-3 py-2 border rounded-md"
          />
          <select
            value={billingCurrency}
            onChange={(e) => setBillingCurrency(e.target.value)}
            className="px-3 py-2 border rounded-md text-sm"
          >
            {currencyOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50"
        >
          {submitting ? 'Adding...' : 'Add client'}
        </button>
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </form>

      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : clients.length === 0 ? (
        <p className="text-gray-500">No clients yet. Add your first one above.</p>
      ) : (
        <div className="space-y-2">
          {clients.map((c) => (
            <div key={c.id} className="bg-white border border-gray-200 rounded-lg p-4 flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900">{c.name}</p>
                <p className="text-sm text-gray-500">
                  {[c.client_code, c.company, c.email, c.phone, c.location].filter(Boolean).join(' · ')}
                </p>
              </div>
              <a href={`/admin/clients/${c.id}`} className="text-xs text-blue-600 hover:underline">
                View matters →
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}