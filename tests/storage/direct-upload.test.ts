import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import {
  createTestTenant, createTestUser, destroyTestTenant, createTestVendorPortalUser, destroyTestVendorPortalUser,
  supabaseAdmin, type TestTenant, type TestVendorPortalUser,
} from '../helpers/test-client'
import { uploadFile } from '../../src/lib/storage/upload-file'

// Bigger than the host lets through a request to the app, so it can only
// work by going to storage first.
const big = (name: string) => new File(['%PDF-1.4 ', new Uint8Array(6 * 1024 * 1024)], name, { type: 'application/pdf' })
const pending = async (tenantId: string, ownerId: string) =>
  ((await supabaseAdmin.storage.from('documents').list(`${tenantId}/pending-uploads/${ownerId}`)).data || []).length

describe('large uploads in DocTrack and ProcureTrack', () => {
  let tenant: TestTenant
  let staff: TestTenant
  let vendorId: string
  let vendor: TestVendorPortalUser
  let poId: string

  beforeAll(async () => {
    tenant = await createTestTenant('DirectUpload')
    for (const module of ['doctrack', 'procuretrack']) {
      await supabaseAdmin.from('subscriptions').insert({ tenant_id: tenant.tenantId, module, tier: 'free', is_active: true, price_per_user: 0 })
    }
    staff = await createTestUser(tenant, { role: 'staff' })
    const created = await tenant.fetch('/api/procuretrack/vendors', { method: 'POST', body: JSON.stringify({ name: 'Upload Vendor' }) })
    vendorId = (await created.json()).vendor.id
    vendor = await createTestVendorPortalUser(tenant, vendorId)
    const po = await tenant.fetch('/api/procuretrack/purchase-orders', {
      method: 'POST', body: JSON.stringify({ vendor_id: vendorId, lines: [{ description: 'Toner', quantity: 1, unit_price: 1000 }] }),
    })
    poId = (await po.json()).po.id
  }, 240000)

  afterAll(async () => {
    await destroyTestVendorPortalUser(vendor)
    await destroyTestTenant(tenant, [staff.userId])
  }, 240000)

  it('stores a large DocTrack document and a new version of it, leaving nothing waiting', { timeout: 240000 }, async () => {
    const created = await uploadFile('/api/doctrack/documents', big('big.pdf'), { title: 'Big file' }, tenant.fetch)
    expect(created.status).toBe(200)
    const { document } = await created.json()
    expect(document.latest_version.size_bytes).toBeGreaterThan(6 * 1024 * 1024)

    const next = await uploadFile('/api/doctrack/documents/versions', big('big-v2.pdf'), { document_id: document.id }, tenant.fetch)
    expect(next.status).toBe(200)
    expect((await next.json()).version.version_number).toBe(2)

    const { data: object } = await supabaseAdmin.storage.from('documents').download(document.latest_version.storage_path)
    expect(object!.size).toBe(document.latest_version.size_bytes)
    expect(await pending(tenant.tenantId, tenant.userId)).toBe(0)
  })

  it('refuses a bad type or size before any file is sent, and someone else\'s upload', async () => {
    const send = (body: Record<string, unknown>, who = tenant) =>
      who.fetch('/api/doctrack/documents', { method: 'POST', body: JSON.stringify({ title: 'X', ...body }) })
    expect((await send({ step: 'start', type: 'application/x-msdownload', size: 10 })).status).toBe(400)
    expect((await send({ step: 'start', type: 'application/pdf', size: 26 * 1024 * 1024 })).status).toBe(400)
    expect((await send({ step: 'start', type: 'application/pdf', size: 0 })).status).toBe(400)

    // An upload address made for one person cannot be finished by another.
    const started = await (await send({ step: 'start', type: 'application/pdf', size: 20 })).json()
    const put = await fetch(started.url, { method: 'PUT', headers: { 'content-type': 'application/pdf' }, body: '%PDF-1.4 mine' })
    expect(put.ok).toBe(true)
    expect((await send({ step: 'finish', path: started.path, filename: 'x.pdf' }, staff)).status).toBe(400)
    expect((await send({ step: 'finish', path: started.path, filename: 'x.pdf' })).status).toBe(200)
    expect((await send({ step: 'finish', path: '../../etc/passwd', filename: 'x.pdf' })).status).toBe(400)
  })

  it('stores a large vendor document', { timeout: 240000 }, async () => {
    const res = await uploadFile(`/api/procuretrack/vendors/${vendorId}/documents`, big('cac.pdf'), { document_type: 'cac' }, tenant.fetch)
    expect(res.status).toBe(201)
    const { document } = await res.json()
    expect(document.size_bytes).toBeGreaterThan(6 * 1024 * 1024)
    expect(document.filename).toBe('cac.pdf')
    expect(await pending(tenant.tenantId, tenant.userId)).toBe(0)
  })

  it('stores a large vendor invoice attachment, and only against the vendor\'s own PO', { timeout: 240000 }, async () => {
    const fields = { po_id: poId, invoice_number: 'BIG-1', invoice_date: '2026-12-01', total_amount: '1000' }
    const res = await uploadFile('/api/procuretrack/portal/invoices', big('invoice.pdf'), fields, vendor.fetch)
    expect(res.status).toBe(201)
    const { invoice } = await res.json()
    const { data: object } = await supabaseAdmin.storage.from('documents').download(invoice.attachment_path)
    expect(object!.size).toBeGreaterThan(6 * 1024 * 1024)

    const stranger = await uploadFile('/api/procuretrack/portal/invoices', big('x.pdf'), { ...fields, po_id: crypto.randomUUID() }, vendor.fetch)
    expect(stranger.status).toBe(404)
    expect(await pending(tenant.tenantId, vendorId)).toBe(0)
  })
})
