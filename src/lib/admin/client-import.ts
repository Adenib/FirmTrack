// The Excel format for uploading a firm's client list. The headers are those of
// the list firms already keep (S/N, Client Name, Client Code(s) ...), so an
// existing list can be pasted in as it is. Only some columns are used.
export const CLIENT_TEMPLATE_HEADERS = [
  'S/N', 'Client Name', 'Client Code(s)', 'Matters', 'First Matter Opened', 'Latest Matter Opened',
  'Billing Address', 'City / State / Country', 'Phone', 'Resp (latest matter)', 'Found In',
] as const

// What each used column becomes. The rest are accepted and ignored.
export const CLIENT_COLUMN_NOTES: Record<string, string> = {
  'S/N': 'Not used',
  'Client Name': 'Required. Clients already in FirmTrack with the same name are skipped',
  'Client Code(s)': 'Your old client number, kept on the client. More than one can be separated by commas',
  'Matters': 'Not used (matters are not imported here)',
  'First Matter Opened': 'Not used',
  'Latest Matter Opened': 'Not used',
  'Billing Address': 'Kept on the client',
  'City / State / Country': 'Kept on the client',
  'Phone': 'Kept on the client',
  'Resp (latest matter)': 'Kept in the client notes as the responsible lawyer in your previous system',
  'Found In': 'Not used',
}

export type ClientRecord = {
  row: number
  name: string
  client_code: string | null
  billing_address: string | null
  location: string | null
  phone: string | null
  notes: string | null
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

// The text in a spreadsheet cell, whatever shape the library hands back.
export function cellText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>
    if (Array.isArray(v.richText)) return v.richText.map((r) => cellText((r as { text?: unknown }).text)).join('').trim()
    if ('result' in v) return cellText(v.result)
    if ('text' in v) return cellText(v.text)
    if ('hyperlink' in v) return cellText(v.hyperlink)
    return ''
  }
  return String(value).trim()
}

const orNull = (s: string, max: number) => (s ? s.slice(0, max) : null)

// Rows of cell values (the first row found with "Client Name" is the header)
// to client records, plus a plain-English note for each row that cannot be used.
export function parseClientRows(rows: unknown[][]): { records: ClientRecord[]; problems: string[]; headerFound: boolean } {
  const headerAt = rows.slice(0, 15).findIndex((r) => r.some((c) => key(cellText(c)) === 'clientname'))
  if (headerAt < 0) return { records: [], problems: [], headerFound: false }

  const columns = new Map<string, number>()
  rows[headerAt].forEach((c, i) => {
    const k = key(cellText(c))
    if (k && !columns.has(k)) columns.set(k, i)
  })
  const at = (row: unknown[], header: string) => {
    const i = columns.get(key(header))
    return i === undefined ? '' : cellText(row[i])
  }

  const records: ClientRecord[] = []
  const problems: string[] = []
  rows.slice(headerAt + 1).forEach((row, offset) => {
    const number = headerAt + offset + 2 // the row number in the sheet
    const values = (row || []).map(cellText)
    if (values.every((v) => v === '')) return
    const name = at(row, 'Client Name').replace(/\s+/g, ' ')
    if (!name) {
      problems.push(`Row ${number}: Client Name is empty`)
      return
    }
    const resp = at(row, 'Resp (latest matter)')
    records.push({
      row: number,
      name: name.slice(0, 200),
      client_code: orNull(at(row, 'Client Code(s)'), 100),
      billing_address: orNull(at(row, 'Billing Address'), 500),
      location: orNull(at(row, 'City / State / Country'), 200),
      phone: orNull(at(row, 'Phone'), 100),
      notes: resp ? `Responsible lawyer in previous system: ${resp}`.slice(0, 500) : null,
    })
  })
  return { records, problems, headerFound: true }
}

// Splits records into those to add and those to skip because the firm already
// has the client, or an earlier row of the same file does. Names are compared
// ignoring case and spacing.
export function splitNew(records: ClientRecord[], existingNames: string[]) {
  const same = (n: string) => n.toLowerCase().replace(/\s+/g, ' ').trim()
  const seen = new Set(existingNames.map(same))
  const fresh: ClientRecord[] = []
  const duplicates: ClientRecord[] = []
  for (const r of records) {
    const k = same(r.name)
    if (seen.has(k)) duplicates.push(r)
    else {
      seen.add(k)
      fresh.push(r)
    }
  }
  return { fresh, duplicates }
}
