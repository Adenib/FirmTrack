// The Excel format for uploading a firm's matter list. The headers are those of
// the "All Matters" list firms already keep, so an existing list can be used as
// it is. Each row is one matter, with its client's details alongside.
import { cellText } from './client-import'

export const MATTER_TEMPLATE_HEADERS = [
  'Client Code', 'Client Name', 'Matter No.', 'Description', 'Law Type', 'Rate', 'Resp', 'Assg', 'Other Staff',
  'Open Date', 'Intro Lawyer', 'Major Client', 'Billing Address', 'City / State / Country', 'Business Phone',
  'Home Phone', 'Fax', 'Found In',
] as const

export const MATTER_COLUMN_NOTES: Record<string, string> = {
  'Client Code': 'Finds the client by the Client Code(s) you uploaded with your clients. If there is none, the Client Name is used',
  'Client Name': 'Required. Used to find the client, or to create it if it is not in FirmTrack yet',
  'Matter No.': 'Required. Kept as the matter ID. A matter number already in FirmTrack is skipped',
  'Description': 'Becomes the matter name (an empty one is named after the matter number). A leading "---Inactive---" makes the matter inactive',
  'Law Type': 'Kept as written (for example LDR or LITI)',
  'Rate': 'The rate letter A to E. Anything else becomes A',
  'Resp': "Initials of the responsible lawyer. Matched to a lawyer in Admin > Lawyers that is linked to a user",
  'Assg': 'Initials of the assigned lawyer, matched the same way',
  'Other Staff': 'Initials separated by commas or spaces, matched the same way',
  'Open Date': 'The date the matter was opened (for example 2023-01-18 or 18/01/2023)',
  'Intro Lawyer': 'Kept as written',
  'Major Client': 'Not used',
  'Billing Address': 'Kept on the matter, with City / State / Country added after it',
  'City / State / Country': 'Added to the billing address',
  'Business Phone': 'Kept on the matter',
  'Home Phone': 'Not used',
  'Fax': 'Not used',
  'Found In': 'Not used',
}

export type MatterRecord = {
  row: number
  clientCode: string
  clientName: string
  matterNo: string
  caseName: string
  inactive: boolean
  lawType: string | null
  rateType: string
  resp: string
  assg: string
  otherStaff: string[]
  openDate: string | null
  introLawyer: string | null
  billingAddress: string | null
  businessPhone: string | null
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// A date as YYYY-MM-DD, from a date cell or text, or null if it cannot be read.
export function readDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10)
  const text = cellText(value)
  if (!text) return null
  const valid = (y: number, m: number, d: number) => {
    const at = new Date(Date.UTC(y, m - 1, d))
    return at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d
      ? `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null
  }
  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return valid(+m[1], +m[2], +m[3])
  m = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/) // day first, as in Nigeria
  if (m) return valid(+m[3], +m[2], +m[1])
  m = text.match(/^(\d{1,2})[ ,-]+([A-Za-z]{3})[a-z]*[ ,-]+(\d{4})$/)
  if (m && MONTHS.includes(m[2].toLowerCase())) return valid(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1])
  // The long form a spreadsheet gives for a date typed as text: "Thu Apr 07 2005 ...".
  m = text.match(/^[A-Za-z]{3,9},? ([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4})/)
  if (m && MONTHS.includes(m[1].toLowerCase())) return valid(+m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2])
  return null
}

const orNull = (s: string, max: number) => (s ? s.slice(0, max) : null)

export function parseMatterRows(rows: unknown[][]): { records: MatterRecord[]; problems: string[]; headerFound: boolean } {
  const headerAt = rows.slice(0, 15).findIndex((r) => r.some((c) => key(cellText(c)) === 'matterno'))
  if (headerAt < 0) return { records: [], problems: [], headerFound: false }

  const columns = new Map<string, number>()
  rows[headerAt].forEach((c, i) => {
    const k = key(cellText(c))
    if (k && !columns.has(k)) columns.set(k, i)
  })
  const raw = (row: unknown[], header: string) => {
    const i = columns.get(key(header))
    return i === undefined ? undefined : row[i]
  }
  const at = (row: unknown[], header: string) => cellText(raw(row, header))

  const records: MatterRecord[] = []
  const problems: string[] = []
  rows.slice(headerAt + 1).forEach((row, offset) => {
    const number = headerAt + offset + 2
    if (!row || (row as unknown[]).every((c) => cellText(c) === '')) return
    const matterNo = at(row, 'Matter No.').replace(/\s+/g, ' ')
    const clientName = at(row, 'Client Name').replace(/\s+/g, ' ')
    const clientCode = at(row, 'Client Code')
    let title = at(row, 'Description').replace(/\s+/g, ' ')
    if (!matterNo) return void problems.push(`Row ${number}: Matter No. is empty`)
    if (!clientName && !clientCode) return void problems.push(`Row ${number}: no Client Name or Client Code`)
    const inactive = /^-+\s*inactive\s*-+/i.test(title)
    title = title.replace(/^-+\s*inactive\s*-+\s*/i, '').trim()
    // A matter with no title is still a matter: it is named by its number.
    if (!title) title = `Matter ${matterNo}`

    const rate = at(row, 'Rate').toUpperCase()
    const address = [at(row, 'Billing Address'), at(row, 'City / State / Country')].filter(Boolean).join(', ')
    const dateCell = raw(row, 'Open Date')
    const openDate = readDate(dateCell)
    if (cellText(dateCell) && !openDate) problems.push(`Row ${number}: Open Date "${cellText(dateCell).slice(0, 30)}" was not understood, so today is used`)

    records.push({
      row: number,
      clientCode,
      clientName: clientName.slice(0, 200),
      matterNo: matterNo.slice(0, 100),
      caseName: title.slice(0, 500),
      inactive,
      lawType: orNull(at(row, 'Law Type'), 100),
      rateType: /^[A-E]$/.test(rate) ? rate : 'A',
      resp: at(row, 'Resp'),
      assg: at(row, 'Assg'),
      otherStaff: at(row, 'Other Staff').split(/[,;/\s]+/).map((s) => s.trim()).filter(Boolean),
      openDate,
      introLawyer: orNull(at(row, 'Intro Lawyer'), 100),
      billingAddress: orNull(address, 500),
      businessPhone: orNull(at(row, 'Business Phone'), 100),
    })
  })
  return { records, problems, headerFound: true }
}

export type ClientRef = { id: string; name: string; client_code: string | null }
export type LawyerRef = { initials: string | null; nickname: string | null; user_id: string | null }

const sameName = (n: string) => n.toLowerCase().replace(/\s+/g, ' ').trim()
const codeTokens = (codes: string | null) => (codes || '').split(/[,;]+/).map((c) => c.trim().toLowerCase()).filter(Boolean)

export type MatterPlan = {
  matters: {
    record: MatterRecord
    // An existing client's id, or the key of one to be created.
    clientId: string | null
    newClientKey: string | null
    responsible: string | null
    assigned: string | null
    others: string[]
    unmatched: string[]
  }[]
  newClients: { key: string; name: string; code: string | null; address: string | null; phone: string | null }[]
  duplicates: MatterRecord[]
  unmatchedStaff: Record<string, number>
}

// Decides, for each row, which client it belongs to and which staff its
// initials stand for. Nothing is saved here.
export function planMatters(records: MatterRecord[], clients: ClientRef[], lawyers: LawyerRef[], existingMatterNos: string[]): MatterPlan {
  const byCode = new Map<string, string>()
  const byName = new Map<string, string>()
  for (const c of clients) {
    for (const t of codeTokens(c.client_code)) if (!byCode.has(t)) byCode.set(t, c.id)
    if (!byName.has(sameName(c.name))) byName.set(sameName(c.name), c.id)
  }
  const byInitials = new Map<string, string>()
  for (const l of lawyers) {
    if (!l.user_id) continue
    for (const k of [l.initials, l.nickname]) if (k && !byInitials.has(k.trim().toLowerCase())) byInitials.set(k.trim().toLowerCase(), l.user_id)
  }

  const seen = new Set(existingMatterNos.map((n) => n.trim().toLowerCase()))
  const newClients = new Map<string, MatterPlan['newClients'][number]>()
  const matters: MatterPlan['matters'] = []
  const duplicates: MatterRecord[] = []
  const unmatchedStaff: Record<string, number> = {}

  for (const r of records) {
    const no = r.matterNo.toLowerCase()
    if (seen.has(no)) { duplicates.push(r); continue }
    seen.add(no)

    let clientId: string | null = null
    for (const t of codeTokens(r.clientCode)) { clientId = byCode.get(t) ?? clientId; if (clientId) break }
    if (!clientId && r.clientName) clientId = byName.get(sameName(r.clientName)) ?? null

    let newClientKey: string | null = null
    if (!clientId) {
      newClientKey = codeTokens(r.clientCode)[0] ? `code:${codeTokens(r.clientCode)[0]}` : `name:${sameName(r.clientName)}`
      if (!newClients.has(newClientKey)) {
        newClients.set(newClientKey, {
          key: newClientKey, name: r.clientName || r.clientCode, code: r.clientCode || null, address: r.billingAddress, phone: r.businessPhone,
        })
      }
    }

    const unmatched: string[] = []
    const find = (initials: string) => {
      if (!initials) return null
      const id = byInitials.get(initials.toLowerCase())
      if (!id) { unmatched.push(initials); unmatchedStaff[initials.toUpperCase()] = (unmatchedStaff[initials.toUpperCase()] || 0) + 1 }
      return id ?? null
    }
    const responsible = find(r.resp)
    const assigned = find(r.assg)
    const others = r.otherStaff.map(find).filter((x): x is string => !!x)
    matters.push({ record: r, clientId, newClientKey, responsible, assigned, others: [...new Set(others)], unmatched })
  }
  return { matters, newClients: [...newClients.values()], duplicates, unmatchedStaff }
}

// What is kept of the previous system's staff initials when they cannot be
// matched to a user, so nothing is lost.
export function previousSystemNote(record: MatterRecord) {
  const parts = [
    record.resp && `Responsible ${record.resp}`,
    record.assg && `Assigned ${record.assg}`,
    record.otherStaff.length > 0 && `Other staff ${record.otherStaff.join(', ')}`,
  ].filter(Boolean)
  return parts.length ? `Previous system: ${parts.join('. ')}` : null
}
