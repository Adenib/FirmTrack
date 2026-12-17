// @ts-nocheck
'use client'

import { useEffect, useState } from 'react'

type Category = {
  id: string
  name: string
  sort_order: number
  default_rate_ngn: number | null
}

type UserOption = {
  id: string
  email: string
  role: string
}

type LawyerRate = {
  rate_type: string
  amount: number
  effective_from: string
}

type Lawyer = {
  id: string
  user_id: string
  full_name: string
  nickname: string
  initials: string
  category_id: string | null
  status: string
  lawyer_categories: { name: string } | null
  users: { email: string } | null
  lawyer_rates: LawyerRate[]
}

type InternalCostRate = {
  id: string
  lawyer_id: string | null
  category_id: string | null
  rate: number
  currency: string
  effective_from: string
  lawyers: { full_name: string; nickname: string } | null
  lawyer_categories: { name: string } | null
}

const RATE_TYPES = ['A', 'B', 'C', 'D', 'E']

const formatNGN = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n)

const formatUSD = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(n)

export default function LawyersPage() {
  const [lawyers, setLawyers] = useState<Lawyer[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [exchangeRate, setExchangeRate] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [userId, setUserId] = useState('')
  const [fullName, setFullName] = useState('')
  const [nickname, setNickname] = useState('')
  const [initials, setInitials] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [status, setStatus] = useState('active')
  const [addedRates, setAddedRates] = useState([])
  const [rateType, setRateType] = useState('A')
  const [rateAmount, setRateAmount] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [rateDrafts, setRateDrafts] = useState({})
  const [savingCategory, setSavingCategory] = useState('')

  const [costRates, setCostRates] = useState<InternalCostRate[]>([])
  const [costScope, setCostScope] = useState<'lawyer' | 'category'>('category')
  const [costLawyerId, setCostLawyerId] = useState('')
  const [costCategoryId, setCostCategoryId] = useState('')
  const [costRateAmount, setCostRateAmount] = useState('')
  const [costRateCurrency, setCostRateCurrency] = useState('NGN')
  const [costRateEffectiveFrom, setCostRateEffectiveFrom] = useState('')
  const [costRateError, setCostRateError] = useState('')
  const [costRateSubmitting, setCostRateSubmitting] = useState(false)

  const loadData = async () => {
    setLoading(true)
    setError('')

    const response = await fetch('/api/admin/lawyers')
    const result = await response.json()

    if (!response.ok) {
      setError(result.error || 'Could not load lawyers')
      setLoading(false)
      return
    }

    setLawyers(result.lawyers || [])
    setCategories(result.categories || [])
    setUsers(result.users || [])
    setExchangeRate(result.exchangeRate?.rate || 0)
    setLoading(false)
  }

  const loadCostRates = async () => {
    const response = await fetch('/api/admin/internal-cost-rates')
    const result = await response.json()
    if (response.ok) setCostRates(result.rates || [])
  }

  useEffect(() => {
    loadData()
    loadCostRates()
  }, [])

  const handleAddCostRate = async (e: React.FormEvent) => {
    e.preventDefault()
    setCostRateSubmitting(true)
    setCostRateError('')

    const response = await fetch('/api/admin/internal-cost-rates', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        lawyer_id: costScope === 'lawyer' ? costLawyerId : null,
        category_id: costScope === 'category' ? costCategoryId : null,
        rate: Number(costRateAmount),
        currency: costRateCurrency,
        effective_from: costRateEffectiveFrom || undefined,
      }),
    })
    const result = await response.json()

    if (!response.ok) {
      setCostRateError(result.error || 'Could not save internal cost rate')
      setCostRateSubmitting(false)
      return
    }

    setCostLawyerId('')
    setCostCategoryId('')
    setCostRateAmount('')
    setCostRateEffectiveFrom('')
    setCostRateSubmitting(false)
    await loadCostRates()
  }

  const ngnToUsd = (ngn: number) => (exchangeRate > 0 ? ngn / exchangeRate : 0)

  const availableRateTypes = RATE_TYPES.filter((t) => !addedRates.some((r) => r.type === t))

  // Choosing a category, for a new or an existing lawyer, puts that category's
  // default into Rate A. It only changes the form: it can be edited or removed
  // before saving. A Rate A typed in during this visit is left alone, and so is
  // Rate A when the category has no default.
  const handleCategoryChange = (id: string) => {
    setCategoryId(id)
    const fallback = Number(categories.find((c) => c.id === id)?.default_rate_ngn) || 0
    if (fallback <= 0 || addedRates.some((r) => r.type === 'A' && r.touched)) return
    const next = [{ type: 'A', ngn: fallback, usd: null, auto: true, touched: false }, ...addedRates.filter((r) => r.type !== 'A')]
    setAddedRates(next)
    setRateType(RATE_TYPES.find((t) => !next.some((r) => r.type === t)) || '')
  }

  const handleSaveCategoryRate = async (category: Category) => {
    setSavingCategory(category.id)
    setError('')
    const draft = rateDrafts[category.id]
    const response = await fetch('/api/admin/lawyer-categories', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: category.id, default_rate_ngn: draft === undefined ? category.default_rate_ngn : draft }),
    })
    const result = await response.json()
    setSavingCategory('')
    if (!response.ok) {
      setError(result.error || 'Could not save the rate')
      return
    }
    setRateDrafts((prev) => {
      const { [category.id]: _done, ...rest } = prev
      return rest
    })
    await loadData()
  }

  const handleAddRate = () => {
    const ngn = Number(rateAmount)
    if (!rateType || !ngn || ngn <= 0) return

    setAddedRates([...addedRates, { type: rateType, ngn, usd: null, touched: true }])
    setRateAmount('')
    const next = RATE_TYPES.find((t) => t !== rateType && !addedRates.some((r) => r.type === t))
    setRateType(next || '')
  }

  const handleRemoveRate = (type: string) => {
    setAddedRates(addedRates.filter((r) => r.type !== type))
  }

  const getRateUsd = (lawyer: Lawyer, type: string) =>
    lawyer.lawyer_rates?.find((r) => r.rate_type === type)?.amount ?? null

  const resetForm = () => {
    setUserId('')
    setFullName('')
    setNickname('')
    setInitials('')
    setCategoryId('')
    setStatus('active')
    setAddedRates([])
    setRateType('A')
    setRateAmount('')
    setEditingId(null)
  }

  const handleEdit = (lawyer: Lawyer) => {
    setEditingId(lawyer.id)
    setUserId(lawyer.user_id)
    setFullName(lawyer.full_name)
    setNickname(lawyer.nickname)
    setInitials(lawyer.initials)
    setCategoryId(lawyer.category_id || '')
    setStatus(lawyer.status)
    // The stored amount is kept as it is unless the rate is changed here, so
    // saving never shifts a rate just because the exchange rate has moved.
    const rates = (lawyer.lawyer_rates || [])
      .map((r) => ({ type: r.rate_type, ngn: r.amount * exchangeRate, usd: r.amount, touched: false }))
      .sort((a, b) => a.type.localeCompare(b.type))
    setAddedRates(rates)
    setRateType(RATE_TYPES.find((t) => !rates.some((r) => r.type === t)) || '')
    setRateAmount('')
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')

    const rates = addedRates.map((r) => ({
      rate_type: r.type,
      amount: r.usd ?? ngnToUsd(r.ngn),
    })).filter((r) => r.amount > 0)

    const response = await fetch('/api/admin/lawyers', {
      method: editingId ? 'PATCH' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...(editingId ? { id: editingId } : { user_id: userId }),
        full_name: fullName,
        nickname: nickname.toUpperCase(),
        initials: initials.toUpperCase(),
        category_id: categoryId || null,
        status,
        rates,
      }),
    })

    const result = await response.json()

    if (!response.ok) {
      setError(result.error || (editingId ? 'Could not save changes' : 'Could not create lawyer'))
      setSubmitting(false)
      return
    }

    resetForm()
    setSubmitting(false)
    await loadData()
  }

  const handleToggleStatus = async (lawyer: Lawyer) => {
    const nextStatus = lawyer.status === 'active' ? 'inactive' : 'active'

    const response = await fetch('/api/admin/lawyers', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: lawyer.id, status: nextStatus }),
    })

    const result = await response.json()

    if (!response.ok) {
      setError(result.error || 'Could not update lawyer')
      return
    }

    await loadData()
  }

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Lawyers</h1>
      <p className="text-gray-600 mb-6">Manage lawyers, categories and billing rates.</p>

      <form onSubmit={handleCreate} className="bg-white border border-gray-200 rounded-lg p-4 mb-8 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            required
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            disabled={!!editingId}
            title={editingId ? 'The linked user cannot be changed' : undefined}
            className="px-3 py-2 border rounded-md text-sm disabled:bg-gray-50 disabled:text-gray-500"
          >
            <option value="">FirmTrack user...</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.email}
              </option>
            ))}
          </select>

          <input
            type="text"
            required
            placeholder="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="px-3 py-2 border rounded-md"
          />

          <input
            type="text"
            required
            placeholder="Nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value.toUpperCase())}
            className="px-3 py-2 border rounded-md uppercase"
          />

          <input
            type="text"
            required
            placeholder="Initials"
            value={initials}
            onChange={(e) => setInitials(e.target.value.toUpperCase())}
            className="px-3 py-2 border rounded-md uppercase"
          />

          <select
            value={categoryId}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className="px-3 py-2 border rounded-md text-sm"
          >
            <option value="">No category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 border rounded-md text-sm"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">Rates (A–E)</p>

          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Rate</label>
              <select
                value={rateType}
                onChange={(e) => setRateType(e.target.value)}
                disabled={availableRateTypes.length === 0}
                className="px-3 py-2 border rounded-md text-sm"
              >
                {availableRateTypes.length === 0 ? (
                  <option value="">All rates added</option>
                ) : (
                  availableRateTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs text-gray-500 mb-1">Amount (NGN)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="NGN"
                value={rateAmount}
                onChange={(e) => setRateAmount(e.target.value)}
                disabled={availableRateTypes.length === 0}
                className="px-3 py-2 border rounded-md"
              />
            </div>

            <button
              type="button"
              onClick={handleAddRate}
              disabled={availableRateTypes.length === 0 || !rateAmount}
              className="px-3 py-2 border rounded-md text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              Add rate
            </button>

            {rateAmount && Number(rateAmount) > 0 && (
              <p className="text-xs text-gray-400 pb-2">≈ {formatUSD(ngnToUsd(Number(rateAmount)))}</p>
            )}
          </div>

          {addedRates.length > 0 && (
            <div className="mt-3 space-y-1">
              {addedRates.map((r) => (
                <div
                  key={r.type}
                  className="flex items-center justify-between text-sm bg-gray-50 border border-gray-200 rounded-md px-3 py-2"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-gray-700">Rate {r.type}:</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      aria-label={`Rate ${r.type} amount (NGN)`}
                      value={Math.round(r.ngn * 100) / 100 || ''}
                      onChange={(e) =>
                        setAddedRates(addedRates.map((x) => (x.type === r.type ? { ...x, ngn: Number(e.target.value), usd: null, auto: false, touched: true } : x)))
                      }
                      className="w-36 px-2 py-1 border rounded-md bg-white"
                    />
                    <span className="text-gray-400">(≈ {formatUSD(ngnToUsd(r.ngn))})</span>
                    {r.auto && <span className="text-xs text-gray-400">category default</span>}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveRate(r.type)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 disabled:opacity-50"
        >
          {editingId ? (submitting ? 'Saving...' : 'Save changes') : submitting ? 'Adding...' : 'Add lawyer'}
        </button>
        {editingId && (
          <button type="button" onClick={resetForm} className="ml-3 text-sm text-gray-600 hover:underline">
            Cancel
          </button>
        )}
        {error && <p className="text-red-600 text-sm">{error}</p>}
      </form>

      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-1">Categories and default rates</h2>
        <p className="text-sm text-gray-600 mb-3">
          Choosing a category for a lawyer, new or existing, fills in its Rate A (NGN per hour), which you can still
          change before saving. Changing a default here does not change lawyers already set up.
        </p>
        <div className="space-y-2">
          {categories.map((c) => {
            const shown = rateDrafts[c.id] ?? (c.default_rate_ngn ?? '')
            const changed = rateDrafts[c.id] !== undefined
            return (
              <div key={c.id} className="flex flex-wrap items-center gap-3">
                <span className="w-44 text-sm text-gray-800">{c.name}</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="No default"
                  aria-label={`${c.name} default rate (NGN)`}
                  value={shown}
                  onChange={(e) => setRateDrafts({ ...rateDrafts, [c.id]: e.target.value })}
                  className="w-40 px-2 py-1 border rounded-md text-sm"
                />
                <button
                  type="button"
                  disabled={!changed || savingCategory === c.id}
                  onClick={() => handleSaveCategoryRate(c)}
                  className="text-sm text-blue-600 hover:underline disabled:opacity-40 disabled:no-underline"
                >
                  {savingCategory === c.id ? 'Saving...' : 'Save'}
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {loading ? (
        <p className="text-gray-500">Loading...</p>
      ) : lawyers.length === 0 ? (
        <p className="text-gray-500">No lawyers yet. Add your first one above.</p>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="px-4 py-2 font-medium">Nickname</th>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Initials</th>
                <th className="px-4 py-2 font-medium">Category</th>
                <th className="px-4 py-2 font-medium">A Rate (NGN)</th>
                <th className="px-4 py-2 font-medium">B Rate (NGN)</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {lawyers.map((lawyer) => {
                const rateA = getRateUsd(lawyer, 'A')
                const rateB = getRateUsd(lawyer, 'B')

                return (
                  <tr key={lawyer.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-2 font-medium text-gray-900">{lawyer.nickname}</td>
                    <td className="px-4 py-2 text-gray-700">{lawyer.full_name}</td>
                    <td className="px-4 py-2 text-gray-700">{lawyer.initials}</td>
                    <td className="px-4 py-2 text-gray-700">{lawyer.lawyer_categories?.name || '—'}</td>
                    <td className="px-4 py-2 text-gray-700">
                      {rateA !== null ? formatNGN(rateA * exchangeRate) : '—'}
                    </td>
                    <td className="px-4 py-2 text-gray-700">
                      {rateB !== null ? formatNGN(rateB * exchangeRate) : '—'}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={
                          lawyer.status === 'active'
                            ? 'text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full'
                            : 'text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-full'
                        }
                      >
                        {lawyer.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <button onClick={() => handleEdit(lawyer)} className="text-xs text-blue-600 hover:underline mr-3">
                        Edit
                      </button>
                      <button
                        onClick={() => handleToggleStatus(lawyer)}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        {lawyer.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="text-xl font-bold text-gray-900 mt-10 mb-1">Internal cost rates</h2>
      <p className="text-gray-600 mb-6">
        Used only for AccountTrack Profitability&apos;s internal cost math — never real salary data. Set a rate per
        grade, or override for an individual lawyer. Rates are effective-dated: a new rate never changes
        profitability already recorded before its effective date.
      </p>

      <form onSubmit={handleAddCostRate} className="bg-white border border-gray-200 rounded-lg p-4 mb-6 space-y-3">
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              checked={costScope === 'category'}
              onChange={() => setCostScope('category')}
            />
            By grade
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="radio"
              checked={costScope === 'lawyer'}
              onChange={() => setCostScope('lawyer')}
            />
            By individual lawyer
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {costScope === 'category' ? (
            <select
              required
              value={costCategoryId}
              onChange={(e) => setCostCategoryId(e.target.value)}
              className="px-3 py-2 border rounded-md text-sm"
            >
              <option value="">Select grade...</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          ) : (
            <select
              required
              value={costLawyerId}
              onChange={(e) => setCostLawyerId(e.target.value)}
              className="px-3 py-2 border rounded-md text-sm"
            >
              <option value="">Select lawyer...</option>
              {lawyers.map((l) => (
                <option key={l.id} value={l.id}>{l.full_name} ({l.nickname})</option>
              ))}
            </select>
          )}

          <input
            type="number"
            required
            min="0"
            step="0.01"
            placeholder="Rate per hour"
            value={costRateAmount}
            onChange={(e) => setCostRateAmount(e.target.value)}
            className="px-3 py-2 border rounded-md text-sm"
          />

          <input
            type="text"
            placeholder="Currency (e.g. NGN)"
            value={costRateCurrency}
            onChange={(e) => setCostRateCurrency(e.target.value.toUpperCase())}
            className="px-3 py-2 border rounded-md text-sm"
          />

          <div>
            <label className="block text-xs text-gray-500 mb-1">Effective from (defaults to today)</label>
            <input
              type="date"
              value={costRateEffectiveFrom}
              onChange={(e) => setCostRateEffectiveFrom(e.target.value)}
              className="w-full px-3 py-2 border rounded-md text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={costRateSubmitting}
          className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm hover:bg-blue-700 disabled:opacity-50"
        >
          {costRateSubmitting ? 'Saving...' : 'Add cost rate'}
        </button>
        {costRateError && <p className="text-red-600 text-sm">{costRateError}</p>}
      </form>

      {costRates.length === 0 ? (
        <p className="text-gray-500">No internal cost rates set yet.</p>
      ) : (
        <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="px-4 py-2 font-medium">Applies to</th>
                <th className="px-4 py-2 font-medium">Rate</th>
                <th className="px-4 py-2 font-medium">Effective from</th>
              </tr>
            </thead>
            <tbody>
              {costRates.map((r) => (
                <tr key={r.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-2 text-gray-700">
                    {r.lawyers ? `${r.lawyers.full_name} (${r.lawyers.nickname})` : r.lawyer_categories?.name || '—'}
                  </td>
                  <td className="px-4 py-2 text-gray-700">{r.currency} {Number(r.rate).toLocaleString()}/hr</td>
                  <td className="px-4 py-2 text-gray-700">{r.effective_from}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
