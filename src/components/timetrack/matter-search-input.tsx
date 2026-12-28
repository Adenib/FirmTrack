import { useEffect, useRef, useState } from 'react'

export type MatterResult = {
  id: string
  matter_id: string
  case_name: string
  client_id: string
  rate_type: string
  status: string
  clients: { name: string } | null
}

// Alphabetical by matter name, or by matter ID when what was typed looks like one.
function arrange(matters: MatterResult[], typed: string) {
  const q = typed.trim().toLowerCase()
  const byId = q !== '' && matters.some((m) => m.matter_id.toLowerCase().startsWith(q))
  return [...matters].sort((a, b) =>
    byId ? a.matter_id.localeCompare(b.matter_id, undefined, { numeric: true }) : a.case_name.localeCompare(b.case_name, undefined, { sensitivity: 'base' })
  )
}

// A dropdown of the firm's matters. Opening it lists them alphabetically;
// typing narrows the list by matter name or matter ID.
export default function MatterSearchInput({
  value,
  onChange,
  onSelect,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  onSelect: (matter: MatterResult) => void
  placeholder?: string
}) {
  const [results, setResults] = useState<MatterResult[]>([])
  const [open, setOpen] = useState(false)
  const [typing, setTyping] = useState(false)
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Once a matter is chosen the box holds its label, so show the full list again
  // until the person types something new.
  const query = typing ? value.trim() : ''

  useEffect(() => {
    if (!open) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    setLoading(true)
    debounceRef.current = setTimeout(async () => {
      try {
        const response = await fetch(`/api/timetrack/matters-search?q=${encodeURIComponent(query)}`)
        if (!response.ok) return
        const result = await response.json()
        setResults(arrange(result.matters || [], query))
        setActive(0)
      } finally {
        setLoading(false)
      }
    }, query ? 200 : 0)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query, open])

  const choose = (m: MatterResult) => {
    setTyping(false)
    onSelect(m)
    setOpen(false)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && open && results[active]) {
      e.preventDefault()
      choose(results[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <input
        type="text"
        value={value}
        placeholder={placeholder || 'Choose or type a matter name or ID...'}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        onChange={(e) => {
          setTyping(true)
          setOpen(true)
          onChange(e.target.value)
        }}
        onFocus={(e) => {
          setOpen(true)
          e.target.select()
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        className="w-full pl-2 pr-7 py-1 border rounded text-sm"
      />
      <span aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">▾</span>
      {open && (
        <div className="absolute z-10 mt-1 w-80 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-md shadow-lg">
          {results.length === 0 && (
            <p className="px-3 py-2 text-sm text-gray-500">{loading ? 'Loading...' : query ? 'No matter matches that name or ID.' : 'No matters yet.'}</p>
          )}
          {results.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(m)}
              className={`w-full text-left px-3 py-2 text-sm border-b border-gray-100 last:border-0 ${i === active ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
            >
              <p className="font-medium text-gray-900">{m.matter_id} · {m.case_name}</p>
              <p className="text-xs text-gray-500">{m.clients?.name || 'No client'} · Rate {m.rate_type}</p>
            </button>
          ))}
          {results.length >= 50 && <p className="px-3 py-2 text-xs text-gray-400">Showing the first 50. Type to narrow the list.</p>}
        </div>
      )}
    </div>
  )
}
