// The printable receipt, the same for staff and for the client.
export default function Receipt({ firmName, reversed, rows }: { firmName: string; reversed: boolean; rows: [string, string][] }) {
  return (
    <div id="notary-print-area" className="bg-white border border-gray-200 rounded-lg p-6">
      <h1 className="text-xl font-bold text-gray-900">{firmName}</h1>
      <p className="text-sm text-gray-600 mb-4">Payment receipt</p>
      {reversed && <p className="text-sm font-semibold text-red-600 mb-3">REVERSED: this payment was later reversed.</p>}
      <dl className="text-sm divide-y divide-gray-100">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt className="text-gray-500">{label}</dt>
            <dd className="text-gray-900 text-right">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
