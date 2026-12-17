import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { uploadFile } from '../../src/lib/notarytrack/upload-file'
import { notaryTransitionError } from '@/lib/notarytrack/notary-status'

const subscribe = (tenantId: string) =>
  supabaseAdmin.from('subscriptions').insert({ tenant_id: tenantId, module: 'notarytrack', tier: 'free', is_active: true, price_per_user: 0 })

describe('Notary status rules', () => {
  const base = { evidence_path: 'x', expires_on: null }
  it('requires evidence to verify and a current date to activate', () => {
    expect(notaryTransitionError({ ...base, status: 'pending', evidence_path: null }, 'verified')).toMatch(/evidence/)
    expect(notaryTransitionError({ ...base, status: 'pending' }, 'active')).toMatch(/cannot/)
    expect(notaryTransitionError({ ...base, status: 'verified', expires_on: '2020-01-01' }, 'active')).toMatch(/expiry/)
    expect(notaryTransitionError({ ...base, status: 'revoked' }, 'active')).toMatch(/cannot/)
    expect(notaryTransitionError({ ...base, status: 'verified' }, 'active')).toBeNull()
  })
})

describe('NotaryTrack firm setup', () => {
  let tenant: TestTenant
  let other: TestTenant
  let staff: TestTenant
  let serviceId: string
  let notaryId: string

  const post = (who: TestTenant, path: string, body: unknown, method = 'POST') =>
    who.fetch(path, { method, body: JSON.stringify(body) })

  beforeAll(async () => {
    tenant = await createTestTenant('NotarySetup')
    other = await createTestTenant('NotaryOther')
    await subscribe(tenant.tenantId)
    staff = await createTestUser(tenant, { role: 'staff' })
  }, 90000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [staff.userId])
  }, 90000)

  it('is closed to a firm without the module', async () => {
    expect((await other.fetch('/api/notarytrack/services')).status).toBe(403)
    await subscribe(other.tenantId)
  })

  it('lets an owner add a service and rejects a negative fee', async () => {
    const bad = await post(tenant, '/api/notarytrack/services', { name: 'A', category: 'Affidavit', fee: -1 })
    expect(bad.status).toBe(400)
    const res = await post(tenant, '/api/notarytrack/services', {
      name: 'General affidavit', category: 'Affidavit', fee: 5000, required_documents: ['ID', ' '],
    })
    expect(res.status).toBe(201)
    const { service } = await res.json()
    serviceId = service.id
    expect(service.required_documents).toEqual(['ID'])
  })

  it('lets staff read but not change the catalogue', async () => {
    expect((await staff.fetch('/api/notarytrack/services')).status).toBe(200)
    expect((await post(staff, '/api/notarytrack/services', { id: serviceId, fee: 1 }, 'PATCH')).status).toBe(403)
    expect((await post(staff, '/api/notarytrack/notaries', { user_id: staff.userId, registration_number: 'X' })).status).toBe(403)
  })

  it("keeps one firm out of another firm's records", async () => {
    const list = await (await other.fetch('/api/notarytrack/services')).json()
    expect(list.services).toEqual([])
    expect((await post(other, '/api/notarytrack/services', { id: serviceId, fee: 1 }, 'PATCH')).status).toBe(404)
    const foreignUser = await post(other, '/api/notarytrack/notaries', { user_id: staff.userId, registration_number: 'X' })
    expect(foreignUser.status).toBe(400)
  })

  it("blocks direct database access with a signed-in user's own key", async () => {
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    const { error: signInError } = await client.auth.signInWithPassword({ email: tenant.email, password: 'TestPassword123!' })
    expect(signInError).toBeNull()
    const { data } = await client.from('notarytrack_services').select('*')
    expect(data ?? []).toEqual([])
    const { error } = await client.from('notarytrack_services').insert({ tenant_id: tenant.tenantId, name: 'x', category: 'x' })
    expect(error).not.toBeNull()
  })

  it('takes a Notary from pending to active only once evidence is checked', async () => {
    const created = await post(tenant, '/api/notarytrack/notaries', { user_id: staff.userId, registration_number: 'SCN-1' })
    expect(created.status).toBe(201)
    notaryId = (await created.json()).notary.id
    const duplicate = await post(tenant, '/api/notarytrack/notaries', { user_id: staff.userId, registration_number: 'SCN-2' })
    expect(duplicate.status).toBe(409)

    const patch = (body: Record<string, unknown>) => post(tenant, '/api/notarytrack/notaries', { id: notaryId, ...body }, 'PATCH')
    expect((await patch({ status: 'verified' })).status).toBe(400)

    const evidence = new File(['%PDF-1.4'], 'evidence.pdf', { type: 'application/pdf' })
    expect((await uploadFile('/api/notarytrack/notaries/evidence', evidence, { id: notaryId }, tenant.fetch)).status).toBe(201)

    expect((await patch({ status: 'verified' })).status).toBe(200)
    expect((await patch({ status: 'active' })).status).toBe(200)

    // Editing a checked detail sends the profile back to pending.
    const edited = await (await patch({ registration_number: 'SCN-9' })).json()
    expect(edited.notary.status).toBe('pending')

    const { data: events } = await supabaseAdmin.from('notarytrack_audit_log').select('event_type').eq('entity_id', notaryId)
    expect(events!.map((e) => e.event_type)).toEqual(expect.arrayContaining(['created', 'evidence_uploaded', 'status_active']))
  })
})
