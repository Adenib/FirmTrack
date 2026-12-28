import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { MATTER_TEMPLATE_HEADERS, parseMatterRows, planMatters, previousSystemNote, readDate } from '@/lib/admin/matter-import'

const H = [...MATTER_TEMPLATE_HEADERS]
// Client Code, Client Name, Matter No., Description, Law Type, Rate, Resp, Assg, Other Staff, Open Date, Intro Lawyer
const row = (extra: Record<number, unknown>) => {
  const r: unknown[] = Array(H.length).fill(null)
  for (const [i, v] of Object.entries(extra)) r[Number(i)] = v
  return r
}

describe('matter upload format', () => {
  it('reads dates from cells and from text, day first', () => {
    expect(readDate(new Date('2005-04-07T00:00:00Z'))).toBe('2005-04-07')
    expect(readDate('2023-01-18')).toBe('2023-01-18')
    expect(readDate('18/01/2023')).toBe('2023-01-18')
    expect(readDate('18-Jan-2023')).toBe('2023-01-18')
    expect(readDate('Thu Apr 07 2005 01:00:00 GMT+0100 (West Africa Standard Time)')).toBe('2005-04-07')
    expect(readDate('31/02/2023')).toBeNull()
    expect(readDate('soon')).toBeNull()
    expect(readDate('')).toBeNull()
  })

  it('reads the All Matters columns, marks ---Inactive--- and tidies rate and staff', () => {
    const { records, problems, headerFound } = parseMatterRows([
      H,
      row({ 0: '07-001', 1: 'AG. LEVENTIS PLC', 2: '07-001-003', 3: '---Inactive--- A.G. LEVENTIS V MAX', 4: 'LDR', 5: 'A', 6: 'PO', 7: 'SHA', 8: 'TIE, EOK', 9: new Date('2005-04-07T00:00:00Z'), 10: 'MFA', 12: 'IDDO HOUSE', 13: 'IDDO, LAGOS', 14: '01-2806700' }),
      row({ 0: '07-002', 1: 'Beta', 2: '07-002-001', 3: 'Beta general', 5: 'z', 9: 'not a date' }),
      row({ 1: 'No number', 3: 'x' }),
      row({ 2: '07-003-001', 3: 'No client' }),
      row({ 0: '07-004', 1: 'Gamma', 2: '07-004-001', 3: '---Inactive---' }),
      row({}),
    ])
    expect(headerFound).toBe(true)
    expect(records).toHaveLength(3)
    expect(records[2]).toMatchObject({ matterNo: '07-004-001', caseName: 'Matter 07-004-001', inactive: true })
    expect(records[0]).toMatchObject({
      row: 2, clientCode: '07-001', matterNo: '07-001-003', caseName: 'A.G. LEVENTIS V MAX', inactive: true, lawType: 'LDR', rateType: 'A',
      resp: 'PO', assg: 'SHA', otherStaff: ['TIE', 'EOK'], openDate: '2005-04-07', introLawyer: 'MFA', billingAddress: 'IDDO HOUSE, IDDO, LAGOS', businessPhone: '01-2806700',
    })
    expect(records[1]).toMatchObject({ inactive: false, rateType: 'A', openDate: null })
    expect(problems).toEqual([
      'Row 3: Open Date "not a date" was not understood, so today is used',
      'Row 4: Matter No. is empty',
      'Row 5: no Client Name or Client Code',
    ])
    expect(previousSystemNote(records[0])).toBe('Previous system: Responsible PO. Assigned SHA. Other staff TIE, EOK')
    expect(previousSystemNote(records[1])).toBeNull()
  })

  it('needs a Matter No. column', () => {
    expect(parseMatterRows([['Client Name', 'Phone'], ['x', '1']]).headerFound).toBe(false)
  })

  it('finds each matter its client by code, then by name, and creates the rest once', () => {
    const records = parseMatterRows([
      H,
      row({ 0: '14-111', 1: 'African Dev Bank', 2: '1', 3: 'a' }), // second code of a client that has two
      row({ 0: '', 1: 'beta  ltd', 2: '2', 3: 'b' }), // by name only
      row({ 0: '99-001', 1: 'New Client', 2: '3', 3: 'c', 12: '1 Road' }),
      row({ 0: '99-001', 1: 'New Client', 2: '4', 3: 'd' }), // same new client again
      row({ 0: '07-271', 1: 'Acme', 2: 'EXISTING-1', 3: 'e' }), // matter already there
      row({ 0: '07-271', 1: 'Acme', 2: 'existing-1', 3: 'repeat of it' }),
      row({ 0: '07-271', 1: 'Acme', 2: '6', 3: 'f', 6: 'tie', 7: 'ZZZ', 8: 'sha' }),
    ]).records
    const plan = planMatters(
      records,
      [
        { id: 'c-adb', name: 'African Development Bank', client_code: '17-060, 14-111' },
        { id: 'c-beta', name: 'Beta Ltd', client_code: null },
        { id: 'c-acme', name: 'Acme', client_code: '07-271' },
      ],
      [{ initials: 'TIE', nickname: 'Tie', user_id: 'u-tie' }, { initials: 'SHA', nickname: null, user_id: 'u-sha' }, { initials: 'ZZZ', nickname: null, user_id: null }],
      ['existing-1']
    )
    expect(plan.matters.map((m) => m.clientId)).toEqual(['c-adb', 'c-beta', null, null, 'c-acme'])
    expect(plan.newClients).toHaveLength(1)
    expect(plan.newClients[0]).toMatchObject({ name: 'New Client', code: '99-001', address: '1 Road' })
    expect(plan.matters[2].newClientKey).toBe(plan.matters[3].newClientKey)
    expect(plan.duplicates.map((d) => d.matterNo)).toEqual(['EXISTING-1', 'existing-1'])
    const last = plan.matters[4]
    expect(last).toMatchObject({ responsible: 'u-tie', assigned: null, others: ['u-sha'], unmatched: ['ZZZ'] })
    expect(plan.unmatchedStaff).toEqual({ ZZZ: 1 })
  })
})

describe('matter upload route', () => {
  let tenant: TestTenant
  let other: TestTenant
  let staff: TestTenant
  let lawyerUser: TestTenant

  const workbook = async (rows: unknown[][], name = 'All Matters') => {
    const book = new ExcelJS.Workbook()
    const sheet = book.addWorksheet(name)
    for (const r of rows) sheet.addRow(r)
    return new Uint8Array(await book.xlsx.writeBuffer() as ArrayBuffer)
  }
  const send = (who: TestTenant, bytes: Uint8Array, filename = 'matters.xlsx', query = '') => {
    const form = new FormData()
    form.append('file', new Blob([bytes as BlobPart]), filename)
    return who.fetch(`/api/admin/matters/import${query}`, { method: 'POST', body: form })
  }

  beforeAll(async () => {
    tenant = await createTestTenant('MatterImport')
    other = await createTestTenant('MatterImportOther')
    staff = await createTestUser(tenant, { role: 'staff' })
    lawyerUser = await createTestUser(tenant, { role: 'staff' })
    await supabaseAdmin.from('lawyers').insert({ tenant_id: tenant.tenantId, user_id: lawyerUser.userId, full_name: 'Tie Lawyer', nickname: 'TIE', initials: 'TIE' })
    await supabaseAdmin.from('clients').insert({ tenant_id: tenant.tenantId, name: 'Acme Nigeria Limited', client_code: '07-271' })
  }, 400000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [staff.userId, lawyerUser.userId])
  }, 400000)

  it('hands out a fresh Excel file with the All Matters headers', async () => {
    const res = await tenant.fetch('/api/admin/matters/import')
    expect(res.status).toBe(200)
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(Buffer.from(await res.arrayBuffer()) as unknown as ArrayBuffer)
    expect((book.getWorksheet('All Matters')!.getRow(1).values as string[]).slice(1)).toEqual(H)
  })

  it('is for owners and admins only', async () => {
    expect((await staff.fetch('/api/admin/matters/import')).status).toBe(403)
    expect((await send(staff, await workbook([H, row({ 1: 'X', 2: 'M1', 3: 'x' })]))).status).toBe(403)
  })

  it('previews, then adds matters to the right clients with staff matched and nothing lost', async () => {
    const bytes = await workbook([
      H,
      row({ 0: '07-271', 1: 'Acme Nigeria Limited', 2: '07-271-001', 3: 'Share purchase', 4: 'LDR', 5: 'B', 6: 'TIE', 7: 'ZZZ', 9: new Date('2023-01-18T00:00:00Z'), 10: 'MFA', 12: '5 Marina', 13: 'Lagos', 14: '0801' }),
      row({ 0: '07-271', 1: 'Acme Nigeria Limited', 2: '07-271-002', 3: '---Inactive--- Old dispute', 6: 'TIE' }),
      row({ 0: '55-001', 1: 'Brand New Client', 2: '55-001-001', 3: 'First matter' }),
      row({ 0: '55-001', 1: 'Brand New Client', 2: '55-001-001', 3: 'Same number twice' }),
      row({ 1: 'Missing number', 3: 'x' }),
    ])
    const preview = await (await send(tenant, bytes, 'm.xlsx', '?dry=1')).json()
    expect(preview).toMatchObject({ dry: true, total: 4, toImport: 3, duplicates: 1, newClients: 1, problemCount: 1 })
    expect(preview.unmatchedStaff).toEqual([{ initials: 'ZZZ', count: 1 }])
    expect((await supabaseAdmin.from('matters').select('id').eq('tenant_id', tenant.tenantId)).data).toEqual([])

    const done = await (await send(tenant, bytes)).json()
    expect(done).toMatchObject({ imported: 3, duplicates: 1, newClients: 1 })

    const { data: matters } = await supabaseAdmin.from('matters').select('*').eq('tenant_id', tenant.tenantId).order('matter_id')
    expect(matters!.map((m) => m.matter_id)).toEqual(['07-271-001', '07-271-002', '55-001-001'])
    const { data: clients } = await supabaseAdmin.from('clients').select('id, name, client_code').eq('tenant_id', tenant.tenantId)
    const acme = clients!.find((c) => c.name === 'Acme Nigeria Limited')!
    const fresh = clients!.find((c) => c.name === 'Brand New Client')!
    expect(clients).toHaveLength(2)
    expect(fresh.client_code).toBe('55-001')

    expect(matters![0]).toMatchObject({
      client_id: acme.id, case_name: 'Share purchase', law_type: 'LDR', rate_type: 'B', status: 'active', open_date: '2023-01-18',
      responsible_lawyer: lawyerUser.userId, assigned_lawyer: null, introducing_lawyer: 'MFA', billing_address: '5 Marina, Lagos', business_phone: '0801',
      billing_name: 'Acme Nigeria Limited', description: 'Previous system: Responsible TIE. Assigned ZZZ',
    })
    expect(matters![1]).toMatchObject({ case_name: 'Old dispute', status: 'inactive', responsible_lawyer: lawyerUser.userId })
    expect(matters![2].client_id).toBe(fresh.id)
  })

  it('does not add a matter twice when the same file is uploaded again', async () => {
    const bytes = await workbook([H, row({ 0: '07-271', 1: 'Acme Nigeria Limited', 2: '07-271-001', 3: 'Share purchase' }), row({ 0: '07-271', 1: 'Acme Nigeria Limited', 2: '07-271-003', 3: 'New one' })])
    expect(await (await send(tenant, bytes)).json()).toMatchObject({ imported: 1, duplicates: 1 })
    expect((await supabaseAdmin.from('matters').select('id').eq('tenant_id', tenant.tenantId)).data).toHaveLength(4)
  })

  it('keeps firms apart and refuses bad files', async () => {
    const bytes = await workbook([H, row({ 0: '07-271', 1: 'Acme Nigeria Limited', 2: '07-271-001', 3: 'Same number, other firm' })])
    expect(await (await send(other, bytes)).json()).toMatchObject({ imported: 1, newClients: 1 })
    const { data } = await supabaseAdmin.from('matters').select('client_id').eq('tenant_id', other.tenantId)
    const { data: clients } = await supabaseAdmin.from('clients').select('id').eq('tenant_id', other.tenantId)
    expect(data![0].client_id).toBe(clients![0].id)
    expect((await send(tenant, new Uint8Array([1, 2, 3]))).status).toBe(400)
    expect((await send(tenant, bytes, 'm.csv')).status).toBe(400)
    expect((await send(tenant, await workbook([['Client Name', 'Phone'], ['x', '1']]))).status).toBe(400)
  })
})
