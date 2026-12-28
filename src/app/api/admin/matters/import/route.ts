import ExcelJS from 'exceljs'
import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { MATTER_COLUMN_NOTES, MATTER_TEMPLATE_HEADERS, parseMatterRows, planMatters, previousSystemNote } from '@/lib/admin/matter-import'

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

const MAX_BYTES = 4 * 1024 * 1024
const MAX_ROWS = 20000
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

async function adminTenant() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { response: bad('Not authenticated', 401) }
  const { data: profile } = await supabaseAdmin.from('users').select('tenant_id, role, is_active').eq('id', user.id).single()
  if (!profile || profile.is_active === false) return { response: bad('No profile', 403) }
  if (!['owner', 'admin'].includes(profile.role)) return { response: bad('Owner or admin access required', 403) }
  return { tenantId: profile.tenant_id as string }
}

// Every row of a tenant table, a page at a time.
async function allRows<T>(table: string, columns: string, tenantId: string): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin.from(table).select(columns).eq('tenant_id', tenantId).range(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...(data as unknown as T[]))
    if (data.length < 1000) break
  }
  return out
}

// The upload format, made fresh each time it is asked for.
export async function GET() {
  const { response } = await adminTenant()
  if (response) return response

  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('All Matters')
  sheet.addRow([...MATTER_TEMPLATE_HEADERS])
  const header = sheet.getRow(1)
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } }
  header.alignment = { vertical: 'middle', wrapText: true }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  const widths = [12, 36, 14, 44, 10, 7, 8, 8, 16, 14, 12, 12, 36, 28, 20, 16, 16, 14]
  widths.forEach((w, i) => { sheet.getColumn(i + 1).width = w })
  // Codes, numbers and phones are text: a leading zero must survive.
  for (const column of [1, 3, 15, 16, 17]) sheet.getColumn(column).numFmt = '@'

  const help = book.addWorksheet('How to fill this in')
  help.getColumn(1).width = 24
  help.getColumn(2).width = 100
  help.addRow(['Fill in the "All Matters" sheet, one matter per row, then upload it from Admin > New Matter.']).font = { bold: true }
  help.addRow(['Upload your clients first (Admin > Clients), so each matter finds its client by Client Code. Clients that cannot be found are created from the row.'])
  help.addRow([])
  help.addRow(['Column', 'What happens to it']).font = { bold: true }
  for (const name of MATTER_TEMPLATE_HEADERS) help.addRow([name, MATTER_COLUMN_NOTES[name]])
  help.addRow([])
  help.addRow(['Example row', '07-271 | Acme Nigeria Limited | 07-271-001 | Share purchase agreement | LDR | A | TIE | SHA | | 2023-01-18 | MFA | | 5 Marina Road | Lagos, Nigeria | +234 801 234 5678'])

  const buffer = Buffer.from(await book.xlsx.writeBuffer())
  return new NextResponse(buffer, {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': 'attachment; filename="FirmTrack_Matter_Upload_Format.xlsx"',
    },
  })
}

// ?dry=1 reports what an upload would do without saving anything.
export async function POST(request: Request) {
  const { tenantId, response } = await adminTenant()
  if (response) return response
  const dry = new URL(request.url).searchParams.get('dry') === '1'

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) return bad('Choose an Excel file to upload')
  if (!/\.xlsx$/i.test(file.name)) return bad('Upload an Excel file saved as .xlsx')
  if (file.size > MAX_BYTES) return bad('That file is over 4MB. Split the list into two files')

  const book = new ExcelJS.Workbook()
  try {
    await book.xlsx.load(Buffer.from(await file.arrayBuffer()) as unknown as ArrayBuffer)
  } catch {
    return bad('That file could not be read. Open it in Excel and save it again as .xlsx')
  }
  const sheet = book.getWorksheet('All Matters') || book.worksheets.find((s) => /matter/i.test(s.name)) || book.worksheets[0]
  if (!sheet) return bad('The file has no sheets')
  if (sheet.rowCount > MAX_ROWS) return bad(`The sheet has more than ${MAX_ROWS} rows. Split the list into smaller files`)

  const rows: unknown[][] = []
  sheet.eachRow({ includeEmpty: true }, (row, number) => { rows[number - 1] = (row.values as unknown[]).slice(1) })
  for (let i = 0; i < rows.length; i++) rows[i] = rows[i] || []

  const parsed = parseMatterRows(rows)
  if (!parsed.headerFound) return bad('No "Matter No." column found. Download the upload format and use its headers')

  let plan
  try {
    const [clients, lawyers, existing] = await Promise.all([
      allRows<{ id: string; name: string; client_code: string | null }>('clients', 'id, name, client_code', tenantId),
      allRows<{ initials: string | null; nickname: string | null; user_id: string | null }>('lawyers', 'initials, nickname, user_id', tenantId),
      allRows<{ matter_id: string }>('matters', 'matter_id', tenantId),
    ])
    plan = planMatters(parsed.records, clients, lawyers, existing.map((m) => m.matter_id))
  } catch (err) {
    return bad(err instanceof Error ? err.message : 'Could not read your existing records', 500)
  }

  const summary = {
    total: parsed.records.length,
    toImport: plan.matters.length,
    duplicates: plan.duplicates.length,
    newClients: plan.newClients.length,
    unmatchedStaff: Object.entries(plan.unmatchedStaff).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([initials, count]) => ({ initials, count })),
    problems: parsed.problems.slice(0, 20),
    problemCount: parsed.problems.length,
  }
  if (dry) return NextResponse.json({ dry: true, ...summary })
  if (plan.matters.length === 0) return NextResponse.json({ dry: false, imported: 0, ...summary })

  const { data: org } = await supabaseAdmin.from('organizations').select('base_currency').eq('id', tenantId).single()
  const currency = org?.base_currency || 'NGN'

  // Clients first, so every matter has one to belong to.
  const created = new Map<string, string>()
  for (let i = 0; i < plan.newClients.length; i += 500) {
    const batch = plan.newClients.slice(i, i + 500)
    const { data, error } = await supabaseAdmin
      .from('clients')
      .insert(batch.map((c) => ({
        tenant_id: tenantId, name: c.name.slice(0, 200), client_code: c.code?.slice(0, 100) ?? null,
        billing_address: c.address, phone: c.phone, billing_currency: currency,
      })))
      .select('id')
    if (error || data.length !== batch.length) {
      return NextResponse.json({ error: `Could not add the new clients: ${error?.message || 'unexpected result'}. No matters were added`, imported: 0 }, { status: 500 })
    }
    batch.forEach((c, j) => created.set(c.key, data[j].id))
  }

  let imported = 0
  for (let i = 0; i < plan.matters.length; i += 500) {
    const batch = plan.matters.slice(i, i + 500).map((m) => ({
      tenant_id: tenantId,
      client_id: m.clientId || created.get(m.newClientKey!)!,
      matter_id: m.record.matterNo,
      case_name: m.record.caseName,
      description: previousSystemNote(m.record),
      law_type: m.record.lawType,
      introducing_lawyer: m.record.introLawyer,
      billing_name: m.record.clientName || null,
      billing_address: m.record.billingAddress,
      business_phone: m.record.businessPhone,
      responsible_lawyer: m.responsible,
      assigned_lawyer: m.assigned,
      other_staff: m.others,
      open_date: m.record.openDate || new Date().toISOString().slice(0, 10),
      status: m.record.inactive ? 'inactive' : 'active',
      rate_type: m.record.rateType,
    }))
    const { data, error } = await supabaseAdmin.from('matters').insert(batch).select('id')
    if (error) {
      return NextResponse.json({ error: `Stopped after ${imported} matters: ${error.message}`, imported }, { status: 500 })
    }
    imported += data.length
  }
  return NextResponse.json({ dry: false, imported, ...summary })
}
