import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { CLIENT_TEMPLATE_HEADERS, cellText, parseClientRows, splitNew } from '@/lib/admin/client-import'

const H = [...CLIENT_TEMPLATE_HEADERS]

describe('client upload format', () => {
  it('reads the columns of the AELEX client list by their headers, in any order', () => {
    const { records, problems, headerFound } = parseClientRows([
      ['A title row'],
      ['Phone', 'Client Name', 'Client Code(s)', 'Resp (latest matter)', 'City / State / Country', 'Billing Address'],
      ['+234 803', '  Acme   Nigeria  Limited ', '07-271', 'TIE', 'Lagos, Nigeria', '5 Marina'],
      [],
      ['0801', '', '', '', '', ''],
      ['', 'Beta Ltd'],
    ])
    expect(headerFound).toBe(true)
    expect(problems).toEqual(['Row 5: Client Name is empty'])
    expect(records[0]).toEqual({
      row: 3, name: 'Acme Nigeria Limited', client_code: '07-271', billing_address: '5 Marina', location: 'Lagos, Nigeria',
      phone: '+234 803', notes: 'Responsible lawyer in previous system: TIE',
    })
    expect(records[1]).toMatchObject({ row: 6, name: 'Beta Ltd', client_code: null, notes: null })
  })

  it('reports a sheet with no Client Name column', () => {
    expect(parseClientRows([['Name', 'Phone'], ['x', '1']]).headerFound).toBe(false)
  })

  it('reads rich text, formula and date cells', () => {
    expect(cellText({ richText: [{ text: 'Ab' }, { text: 'c' }] })).toBe('Abc')
    expect(cellText({ formula: 'A1', result: 12 })).toBe('12')
    expect(cellText({ text: 'link', hyperlink: 'http://x' })).toBe('link')
    expect(cellText(new Date('2026-03-04T00:00:00Z'))).toBe('2026-03-04')
    expect(cellText(null)).toBe('')
  })

  it('skips clients that already exist or repeat, ignoring case and spacing', () => {
    const rec = (name: string) => ({ row: 1, name, client_code: null, billing_address: null, location: null, phone: null, notes: null })
    const { fresh, duplicates } = splitNew([rec('Acme Ltd'), rec('ACME  LTD'), rec('Beta'), rec('beta')], ['acme ltd'])
    expect(fresh.map((r) => r.name)).toEqual(['Beta'])
    expect(duplicates).toHaveLength(3)
  })
})

describe('client upload route', () => {
  let tenant: TestTenant
  let other: TestTenant
  let staff: TestTenant

  const workbook = async (rows: unknown[][], sheetName = 'Clients') => {
    const book = new ExcelJS.Workbook()
    const sheet = book.addWorksheet(sheetName)
    for (const r of rows) sheet.addRow(r)
    return new Uint8Array(await book.xlsx.writeBuffer() as ArrayBuffer)
  }
  const send = (who: TestTenant, bytes: Uint8Array, name = 'clients.xlsx', query = '') => {
    const form = new FormData()
    form.append('file', new Blob([bytes as BlobPart]), name)
    return who.fetch(`/api/admin/clients/import${query}`, { method: 'POST', body: form })
  }

  beforeAll(async () => {
    tenant = await createTestTenant('ClientImport')
    other = await createTestTenant('ClientImportOther')
    staff = await createTestUser(tenant, { role: 'staff' })
  }, 400000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [staff.userId])
  }, 400000)

  it('hands out a fresh Excel file with the AELEX headers', async () => {
    const res = await tenant.fetch('/api/admin/clients/import')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-disposition')).toContain('FirmTrack_Client_Upload_Format.xlsx')
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(Buffer.from(await res.arrayBuffer()) as unknown as ArrayBuffer)
    expect((book.getWorksheet('Clients')!.getRow(1).values as string[]).slice(1)).toEqual(H)
    expect(book.worksheets.map((s) => s.name)).toContain('How to fill this in')
  })

  it('is for owners and admins only', async () => {
    expect((await staff.fetch('/api/admin/clients/import')).status).toBe(403)
    const bytes = await workbook([H, [1, 'Nope Ltd']])
    expect((await send(staff, bytes)).status).toBe(403)
  })

  it('previews without saving, then adds the clients and keeps the extra details', async () => {
    const bytes = await workbook([
      H,
      [1, 'Acme Nigeria Limited', '07-271', 2, '', '', '5 Marina Road', 'Lagos, Nigeria', '+234 803 000 0000', 'TIE', 'Both'],
      [2, 'Beta Ltd', '23-001', 1, '', '', null, null, null, null, null],
      [3, 'beta ltd', '23-002', 1],
      [4, null, '99-999'],
    ])
    const preview = await (await send(tenant, bytes, 'clients.xlsx', '?dry=1')).json()
    expect(preview).toMatchObject({ dry: true, total: 3, toImport: 2, duplicates: 1, problemCount: 1 })
    const none = await supabaseAdmin.from('clients').select('id').eq('tenant_id', tenant.tenantId)
    expect(none.data).toEqual([])

    const done = await (await send(tenant, bytes)).json()
    expect(done).toMatchObject({ imported: 2, duplicates: 1 })
    const { data } = await supabaseAdmin.from('clients').select('*').eq('tenant_id', tenant.tenantId).order('name')
    expect(data!.map((c) => c.name)).toEqual(['Acme Nigeria Limited', 'Beta Ltd'])
    expect(data![0]).toMatchObject({
      client_code: '07-271', billing_address: '5 Marina Road', location: 'Lagos, Nigeria', phone: '+234 803 000 0000',
      notes: 'Responsible lawyer in previous system: TIE', billing_currency: 'NGN',
    })
  })

  it('does not add anyone twice when the same file is uploaded again', async () => {
    const bytes = await workbook([H, [1, 'Acme Nigeria Limited'], [2, 'Gamma Ltd']])
    expect(await (await send(tenant, bytes)).json()).toMatchObject({ imported: 1, duplicates: 1 })
    const { data } = await supabaseAdmin.from('clients').select('name').eq('tenant_id', tenant.tenantId)
    expect(data).toHaveLength(3)
  })

  it('keeps firms apart and refuses bad files', async () => {
    const bytes = await workbook([H, [1, 'Acme Nigeria Limited']])
    expect(await (await send(other, bytes)).json()).toMatchObject({ imported: 1 })
    expect((await send(tenant, new Uint8Array([1, 2, 3]))).status).toBe(400)
    expect((await send(tenant, bytes, 'clients.csv')).status).toBe(400)
    expect((await send(tenant, await workbook([['Name', 'Phone'], ['x', '1']]))).status).toBe(400)
    expect((await tenant.fetch('/api/admin/clients/import', { method: 'POST', body: new FormData() })).status).toBe(400)
  })
})
