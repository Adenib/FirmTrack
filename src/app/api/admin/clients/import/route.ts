import ExcelJS from 'exceljs'
import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { CLIENT_COLUMN_NOTES, CLIENT_TEMPLATE_HEADERS, parseClientRows, splitNew } from '@/lib/admin/client-import'

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

const MAX_BYTES = 4 * 1024 * 1024
const MAX_ROWS = 10000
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

// The upload format, made fresh each time it is asked for.
export async function GET() {
  const { response } = await adminTenant()
  if (response) return response

  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('Clients')
  sheet.addRow([...CLIENT_TEMPLATE_HEADERS])
  const header = sheet.getRow(1)
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } }
  header.alignment = { vertical: 'middle', wrapText: true }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  const widths = [6, 38, 18, 10, 20, 20, 40, 32, 22, 20, 16]
  widths.forEach((w, i) => { sheet.getColumn(i + 1).width = w })
  // Codes, phone numbers and addresses are text: a leading zero must survive.
  for (const column of [3, 7, 8, 9]) sheet.getColumn(column).numFmt = '@'

  const help = book.addWorksheet('How to fill this in')
  help.getColumn(1).width = 28
  help.getColumn(2).width = 90
  help.addRow(['Fill in the "Clients" sheet, one client per row, then upload it from Admin > Clients.']).font = { bold: true }
  help.addRow([])
  help.addRow(['Column', 'What happens to it']).font = { bold: true }
  for (const name of CLIENT_TEMPLATE_HEADERS) help.addRow([name, CLIENT_COLUMN_NOTES[name]])
  help.addRow([])
  help.addRow(['Example row', '1 | Acme Nigeria Limited | 23-001 | 2 | | | 5 Marina Road, Lagos | Lagos, Lagos, Nigeria | +234 801 234 5678 | ABC | '])

  const buffer = Buffer.from(await book.xlsx.writeBuffer())
  return new NextResponse(buffer, {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': 'attachment; filename="FirmTrack_Client_Upload_Format.xlsx"',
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
  const sheet = book.getWorksheet('Clients') || book.worksheets[0]
  if (!sheet) return bad('The file has no sheets')
  if (sheet.rowCount > MAX_ROWS) return bad(`The sheet has more than ${MAX_ROWS} rows. Split the list into smaller files`)

  const rows: unknown[][] = []
  sheet.eachRow({ includeEmpty: true }, (row, number) => {
    rows[number - 1] = (row.values as unknown[]).slice(1)
  })
  for (let i = 0; i < rows.length; i++) rows[i] = rows[i] || []

  const parsed = parseClientRows(rows)
  if (!parsed.headerFound) return bad('No "Client Name" column found. Download the upload format and use its headers')

  const existing: string[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabaseAdmin.from('clients').select('name').eq('tenant_id', tenantId).range(from, from + 999)
    if (error) return bad(error.message, 500)
    existing.push(...data.map((c) => c.name))
    if (data.length < 1000) break
  }
  const { fresh, duplicates } = splitNew(parsed.records, existing)
  const summary = {
    total: parsed.records.length,
    toImport: fresh.length,
    duplicates: duplicates.length,
    duplicateNames: duplicates.slice(0, 10).map((d) => d.name),
    problems: parsed.problems.slice(0, 20),
    problemCount: parsed.problems.length,
  }
  if (dry) return NextResponse.json({ dry: true, ...summary })
  if (fresh.length === 0) return NextResponse.json({ dry: false, imported: 0, ...summary })

  const { data: org } = await supabaseAdmin.from('organizations').select('base_currency').eq('id', tenantId).single()
  const currency = org?.base_currency || 'NGN'
  let imported = 0
  for (let i = 0; i < fresh.length; i += 500) {
    const batch = fresh.slice(i, i + 500).map((r) => ({
      tenant_id: tenantId, name: r.name, client_code: r.client_code, billing_address: r.billing_address,
      location: r.location, phone: r.phone, notes: r.notes, billing_currency: currency,
    }))
    const { data, error } = await supabaseAdmin.from('clients').insert(batch).select('id')
    if (error) {
      return NextResponse.json({ error: `Stopped after ${imported} clients: ${error.message}`, imported }, { status: 500 })
    }
    imported += data.length
  }
  return NextResponse.json({ dry: false, imported, ...summary })
}
