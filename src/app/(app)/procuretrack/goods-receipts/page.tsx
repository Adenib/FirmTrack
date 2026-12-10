'use client'

import { startTransition, useEffect, useState, type FormEvent } from 'react'

type GoodsReceipt = {
  id: string
  received_at: string
  status: string
  received_by_user: { email: string } | null
}

type PurchaseOrderSummary = {
  id: string
  po_number: string
  status: string
  vendor: { name: string } | null
}

type PurchaseOrderLine = {
  id: string
  description: string
  quantity: number
}

type PurchaseOrderDetail = {
  lines: PurchaseOrderLine[] | null
}

type ReceiptsResponse = {
  receipts?: GoodsReceipt[]
  error?: string
}

type PurchaseOrdersResponse = {
  purchaseOrders?: PurchaseOrderSummary[]
  error?: string
}

type PurchaseOrderResponse = {
  po?: PurchaseOrderDetail
  error?: string
}

type MutationResponse = {
  error?: string
}

export default function GoodsReceiptsPage() {
  const [receipts, setReceipts] = useState<GoodsReceipt[]>([])
  const [openPos, setOpenPos] = useState<PurchaseOrderSummary[]>([])
  const [selectedPoId, setSelectedPoId] = useState('')
  const [selectedPo, setSelectedPo] = useState<PurchaseOrderDetail | null>(null)
  const [lineQuantities, setLineQuantities] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [receiptsRes, poRes] = await Promise.all([
        fetch('/api/procuretrack/goods-receipts'),
        fetch('/api/procuretrack/purchase-orders'),
      ])
      const [receiptsData, poData] = await Promise.all([
        receiptsRes.json() as Promise<ReceiptsResponse>,
        poRes.json() as Promise<PurchaseOrdersResponse>,
      ])
      if (!receiptsRes.ok || !poRes.ok) {
        setError(receiptsData.error || poData.error || 'Could not load goods receipts and purchase orders')
        return
      }
      setReceipts(receiptsData.receipts ?? [])
      setOpenPos((poData.purchaseOrders ?? []).filter((po) => ['issued', 'partially_received'].includes(po.status)))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load goods receipts and purchase orders')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { startTransition(() => { load() }) }, [])

  const selectPo = async (poId: string) => {
    setSelectedPoId(poId)
    setLineQuantities({})
    if (!poId) { setSelectedPo(null); return }
    try {
      const res = await fetch(`/api/procuretrack/purchase-orders?id=${encodeURIComponent(poId)}`)
      const body = await res.json() as PurchaseOrderResponse
      if (!res.ok) {
        setError(body.error || 'Could not load purchase order')
        setSelectedPo(null)
        return
      }
      setSelectedPo(body.po ?? null)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load purchase order')
      setSelectedPo(null)
    }
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    const lines = Object.entries(lineQuantities)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([poLineId, qty]) => ({ po_line_id: poLineId, quantity_received: Number(qty) }))
    if (lines.length === 0) { setError('Enter at least one received quantity'); setSubmitting(false); return }

    const res = await fetch('/api/procuretrack/goods-receipts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ po_id: selectedPoId, lines }),
    })
    const body = await res.json() as MutationResponse
    if (!res.ok) setError(body.error || 'Could not record goods receipt')
    else { setSelectedPoId(''); setSelectedPo(null); setLineQuantities({}); await load() }
    setSubmitting(false)
  }

  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Goods Receipts</h1>
      <p className="text-gray-600 mb-6">Record what actually arrived against an open purchase order, including partial deliveries.</p>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <form onSubmit={submit} className="bg-white border border-gray-200 rounded-lg p-4 mb-8 space-y-3">
        <select value={selectedPoId} onChange={(e) => selectPo(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm">
          <option value="">Select an open purchase order</option>
          {openPos.map((po) => <option key={po.id} value={po.id}>{po.po_number} -- {po.vendor?.name}</option>)}
        </select>
        {selectedPo && (
          <div className="space-y-2">
            {(selectedPo.lines || []).map((line) => (
              <div key={line.id} className="flex justify-between items-center text-sm">
                <span>{line.description} (ordered {line.quantity})</span>
                <input type="number" min="0" max={line.quantity} placeholder="Qty received"
                  onChange={(e) => setLineQuantities((s) => ({ ...s, [line.id]: e.target.value }))}
                  className="border border-gray-300 rounded-md px-2 py-1 text-sm w-28" />
              </div>
            ))}
            <button disabled={submitting} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">Record receipt</button>
          </div>
        )}
      </form>

      {loading ? <p className="text-gray-500 text-sm">Loading...</p> : (
        <div className="space-y-3">
          {receipts.map((r) => (
            <div key={r.id} className="bg-white border border-gray-200 rounded-lg p-4">
              <p className="text-sm text-gray-900">{r.received_by_user?.email} -- {new Date(r.received_at).toLocaleDateString()}</p>
              <span className={`text-xs px-2 py-1 rounded-full ${r.status === 'full' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>{r.status}</span>
            </div>
          ))}
          {receipts.length === 0 && <p className="text-sm text-gray-500">No goods receipts yet.</p>}
        </div>
      )}
    </div>
  )
}
