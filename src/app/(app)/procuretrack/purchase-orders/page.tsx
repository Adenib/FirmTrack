'use client'

import { startTransition, useEffect, useState, type FormEvent } from 'react'

const APPROVER_ROLES = ['owner', 'admin', 'manager']
const AMENDABLE_STATUSES = ['issued', 'partially_received']

type PurchaseOrder = {
  id: string
  po_number: string
  vendor_id: string | null
  department_id: string | null
  total_amount: number
  currency: string | null
  status: string
  vendor: { name: string } | null
  department: { name: string } | null
}

type AwardedRfq = {
  id: string
  title: string
  status: string
}

type Vendor = {
  id: string
  name: string
}

type Department = {
  id: string
  name: string
}

type PurchaseOrderAmendment = {
  id: string
  amendment_number: number
  created_at: string
  changes: Record<string, unknown>
  reason: string
}

type PurchaseOrderChanges = {
  vendor_id?: string
  department_id?: string | null
  total_amount?: number
  currency?: string
}

type PurchaseOrdersResponse = {
  purchaseOrders?: PurchaseOrder[]
  error?: string
}

type RfqsResponse = {
  rfqs?: AwardedRfq[]
  error?: string
}

type VendorsResponse = {
  vendors?: Vendor[]
  error?: string
}

type DepartmentsResponse = {
  departments?: Department[]
  error?: string
}

type LayoutDataResponse = {
  profile?: { role?: string | null } | null
}

type AmendmentsResponse = {
  amendments?: PurchaseOrderAmendment[]
  error?: string
}

type MutationResponse = {
  error?: string
}

const statusColor: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600',
  issued: 'bg-blue-100 text-blue-700',
  partially_received: 'bg-amber-100 text-amber-700',
  received: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-500',
  cancelled: 'bg-red-100 text-red-600',
}

export default function PurchaseOrdersPage() {
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([])
  const [awardedRfqs, setAwardedRfqs] = useState<AwardedRfq[]>([])
  const [vendors, setVendors] = useState<Vendor[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [role, setRole] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [rfqId, setRfqId] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [lineDescription, setLineDescription] = useState('')
  const [lineQuantity, setLineQuantity] = useState('1')
  const [lineUnitPrice, setLineUnitPrice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Amendment form (one PO at a time)
  const [amendingId, setAmendingId] = useState<string | null>(null)
  const [amendVendorId, setAmendVendorId] = useState('')
  const [amendDepartmentId, setAmendDepartmentId] = useState('')
  const [amendTotal, setAmendTotal] = useState('')
  const [amendCurrency, setAmendCurrency] = useState('')
  const [amendReason, setAmendReason] = useState('')
  const [amendError, setAmendError] = useState('')
  const [amendSaving, setAmendSaving] = useState(false)
  const [historyByPo, setHistoryByPo] = useState<Record<string, PurchaseOrderAmendment[] | undefined>>({})

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [poRes, rfqRes, vendorRes, deptRes, layoutRes] = await Promise.all([
        fetch('/api/procuretrack/purchase-orders'),
        fetch('/api/procuretrack/rfqs?status=awarded'),
        fetch('/api/procuretrack/vendors?status=active'),
        fetch('/api/procuretrack/departments'),
        fetch('/api/layout-data'),
      ])
      const [poData, rfqData, vendorData, deptData, layoutData] = await Promise.all([
        poRes.json() as Promise<PurchaseOrdersResponse>,
        rfqRes.json() as Promise<RfqsResponse>,
        vendorRes.json() as Promise<VendorsResponse>,
        deptRes.json() as Promise<DepartmentsResponse>,
        layoutRes.json() as Promise<LayoutDataResponse>,
      ])
      if (!poRes.ok || !rfqRes.ok || !vendorRes.ok || !deptRes.ok || !layoutRes.ok) {
        setError(
          poData.error || rfqData.error || vendorData.error || deptData.error ||
          'Could not load purchase-order data'
        )
        return
      }
      setPurchaseOrders(poData.purchaseOrders ?? [])
      setAwardedRfqs((rfqData.rfqs ?? []).filter((rfq) => rfq.status === 'awarded'))
      setVendors(vendorData.vendors ?? [])
      setDepartments(deptData.departments ?? [])
      setRole(layoutData.profile?.role || '')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load purchase-order data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { startTransition(() => { load() }) }, [])

  const submitFromRfq = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    const res = await fetch('/api/procuretrack/purchase-orders', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rfq_id: rfqId }),
    })
    const body = await res.json() as MutationResponse
    if (!res.ok) setError(body.error || 'Could not issue purchase order')
    else { setRfqId(''); await load() }
    setSubmitting(false)
  }

  const submitDirect = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    const res = await fetch('/api/procuretrack/purchase-orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        vendor_id: vendorId,
        lines: [{ description: lineDescription, quantity: Number(lineQuantity), unit_price: Number(lineUnitPrice) }],
      }),
    })
    const body = await res.json() as MutationResponse
    if (!res.ok) setError(body.error || 'Could not issue purchase order')
    else { setVendorId(''); setLineDescription(''); setLineQuantity('1'); setLineUnitPrice(''); await load() }
    setSubmitting(false)
  }

  const cancelPo = async (id: string) => {
    const res = await fetch('/api/procuretrack/purchase-orders', {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, status: 'cancelled' }),
    })
    if (res.ok) await load()
    else {
      const body = await res.json() as MutationResponse
      setError(body.error || 'Could not cancel purchase order')
    }
  }

  const openAmend = (po: PurchaseOrder) => {
    setAmendingId(po.id)
    setAmendVendorId(po.vendor_id || '')
    setAmendDepartmentId(po.department_id || '')
    setAmendTotal(po.total_amount != null ? String(po.total_amount) : '')
    setAmendCurrency(po.currency || '')
    setAmendReason('')
    setAmendError('')
  }

  const submitAmend = async (e: FormEvent<HTMLFormElement>, po: PurchaseOrder) => {
    e.preventDefault()
    // Send only the fields that actually changed -- the server records
    // exactly what's in `changes` on the amendment row.
    const changes: PurchaseOrderChanges = {}
    if (amendVendorId && amendVendorId !== (po.vendor_id || '')) changes.vendor_id = amendVendorId
    if (amendDepartmentId !== (po.department_id || '')) changes.department_id = amendDepartmentId || null
    if (amendTotal !== '' && Number(amendTotal) !== Number(po.total_amount)) changes.total_amount = Number(amendTotal)
    if (amendCurrency.trim() && amendCurrency.trim().toUpperCase() !== (po.currency || '')) changes.currency = amendCurrency.trim().toUpperCase()
    if (Object.keys(changes).length === 0) {
      setAmendError('Nothing has changed yet.')
      return
    }
    setAmendSaving(true)
    setAmendError('')
    const res = await fetch(`/api/procuretrack/purchase-orders/${po.id}/amendments`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ changes, reason: amendReason }),
    })
    const body = await res.json() as MutationResponse
    setAmendSaving(false)
    if (!res.ok) {
      setAmendError(body.error || 'Could not amend purchase order')
      return
    }
    setAmendingId(null)
    setHistoryByPo((prev) => ({ ...prev, [po.id]: undefined }))
    await load()
  }

  const toggleHistory = async (poId: string) => {
    if (historyByPo[poId]) {
      setHistoryByPo((prev) => ({ ...prev, [poId]: undefined }))
      return
    }
    const res = await fetch(`/api/procuretrack/purchase-orders/${poId}/amendments`)
    const body = await res.json() as AmendmentsResponse
    if (!res.ok) {
      setError(body.error || 'Could not load amendment history')
      return
    }
    setHistoryByPo((prev) => ({ ...prev, [poId]: body.amendments ?? [] }))
  }

  const isApprover = APPROVER_ROLES.includes(role)

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Purchase Orders</h1>
      <p className="text-gray-600 mb-6">Issued directly to a vendor from an awarded RFQ, a catalog item, or manually.</p>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        <form onSubmit={submitFromRfq} className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
          <h2 className="font-semibold text-gray-900 text-sm">From an awarded RFQ</h2>
          <select required value={rfqId} onChange={(e) => setRfqId(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm">
            <option value="">Select an awarded RFQ</option>
            {awardedRfqs.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
          <button disabled={submitting} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">Issue PO</button>
        </form>

        <form onSubmit={submitDirect} className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
          <h2 className="font-semibold text-gray-900 text-sm">Direct (e.g. a catalog item)</h2>
          <select required value={vendorId} onChange={(e) => setVendorId(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm">
            <option value="">Vendor</option>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <input required placeholder="Line description" value={lineDescription} onChange={(e) => setLineDescription(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input required type="number" min="1" placeholder="Qty" value={lineQuantity} onChange={(e) => setLineQuantity(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm" />
            <input required type="number" min="0" placeholder="Unit price" value={lineUnitPrice} onChange={(e) => setLineUnitPrice(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm" />
          </div>
          <button disabled={submitting} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">Issue PO</button>
        </form>
      </div>

      {loading ? <p className="text-gray-500 text-sm">Loading...</p> : (
        <div className="space-y-3">
          {purchaseOrders.map((po) => (
            <div key={po.id} className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between items-center">
                <div>
                  <p className="font-medium text-gray-900">{po.po_number} -- {po.vendor?.name}</p>
                  <p className="text-xs text-gray-500">{Number(po.total_amount).toLocaleString()} {po.currency} {po.department?.name ? `· ${po.department.name}` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-1 rounded-full ${statusColor[po.status] || 'bg-gray-100 text-gray-600'}`}>{po.status}</span>
                  {isApprover && AMENDABLE_STATUSES.includes(po.status) && amendingId !== po.id && (
                    <button onClick={() => openAmend(po)} className="text-xs border px-2 py-1 rounded-md hover:bg-gray-50">Amend</button>
                  )}
                  <button onClick={() => toggleHistory(po.id)} className="text-xs text-blue-600 hover:underline">
                    {historyByPo[po.id] ? 'Hide amendments' : 'Amendments'}
                  </button>
                  {po.status === 'issued' && <button onClick={() => cancelPo(po.id)} className="text-xs text-gray-500 underline">Cancel</button>}
                </div>
              </div>

              {amendingId === po.id && (
                <form onSubmit={(e) => submitAmend(e, po)} className="mt-3 pt-3 border-t border-gray-100 space-y-2">
                  <p className="text-xs text-gray-500">Change any of these, then give a reason. Line items can&apos;t be amended; raise a new PO for that.</p>
                  <div className="grid grid-cols-2 gap-2">
                    <select value={amendVendorId} onChange={(e) => setAmendVendorId(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm">
                      {!vendors.some((v) => v.id === po.vendor_id) && po.vendor_id && <option value={po.vendor_id}>{po.vendor?.name || 'Current vendor'}</option>}
                      {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </select>
                    <select value={amendDepartmentId} onChange={(e) => setAmendDepartmentId(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm">
                      <option value="">No department</option>
                      {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <input type="number" min="0" step="0.01" placeholder="Total amount" value={amendTotal} onChange={(e) => setAmendTotal(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm" />
                    <input placeholder="Currency (e.g. NGN)" maxLength={3} value={amendCurrency} onChange={(e) => setAmendCurrency(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-sm uppercase" />
                  </div>
                  <textarea required placeholder="Reason for amendment" value={amendReason} onChange={(e) => setAmendReason(e.target.value)} rows={2} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm" />
                  {amendError && <p className="text-xs text-red-600">{amendError}</p>}
                  <div className="flex gap-2">
                    <button disabled={amendSaving} className="bg-blue-600 text-white px-3 py-1.5 rounded-md text-xs hover:bg-blue-700 disabled:opacity-50">
                      {amendSaving ? 'Saving...' : 'Save amendment'}
                    </button>
                    <button type="button" onClick={() => setAmendingId(null)} className="text-xs text-gray-500 underline">Close</button>
                  </div>
                </form>
              )}

              {historyByPo[po.id] && (
                <div className="mt-3 pt-3 border-t border-gray-100 space-y-1">
                  {historyByPo[po.id]?.length === 0 ? (
                    <p className="text-xs text-gray-500">No amendments.</p>
                  ) : historyByPo[po.id]?.map((a) => (
                    <p key={a.id} className="text-xs text-gray-600">
                      #{a.amendment_number} · {new Date(a.created_at).toLocaleDateString()} · {Object.keys(a.changes || {}).join(', ')} -- {a.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
          {purchaseOrders.length === 0 && <p className="text-sm text-gray-500">No purchase orders yet.</p>}
        </div>
      )}
    </div>
  )
}
