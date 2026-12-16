import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createHash } from 'crypto'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { identityPassed, moveError, type LifecycleFacts } from '@/lib/notarytrack/lifecycle'

const facts: LifecycleFacts = {
  status: 'under_review', hasOriginalDocument: true, identityPassed: true,
  hasActiveNotary: true, isAssignedNotary: true, canManage: false,
}

describe('application lifecycle rules', () => {
  it('lets only the assigned Notary decide, and only with identity checked', () => {
    expect(moveError(facts, 'approved')).toBeNull()
    expect(moveError({ ...facts, isAssignedNotary: false, canManage: true }, 'approved')).toMatch(/assigned Notary/)
    expect(moveError({ ...facts, identityPassed: false }, 'approved')).toMatch(/identity/)
    expect(moveError(facts, 'rejected')).toMatch(/reason/)
  })

  it('refuses moves that skip a step', () => {
    expect(moveError({ ...facts, status: 'draft' }, 'approved')).not.toBeNull()
    expect(moveError(facts, 'completed')).not.toBeNull()
    expect(moveError({ ...facts, status: 'draft', hasOriginalDocument: false }, 'submitted')).toMatch(/Upload/)
  })

  it('needs every signatory\'s latest check to pass', () => {
    const people = [{ id: 'a', role: 'signatory' }, { id: 'b', role: 'signatory' }, { id: 'w', role: 'witness' }]
    const check = (signatory_id: string | null, outcome: string, day: number) => ({ signatory_id, outcome, checked_at: `2026-01-0${day}` })
    expect(identityPassed(people, [check('a', 'passed', 1)])).toBe(false)
    expect(identityPassed(people, [check('a', 'passed', 1), check('b', 'passed', 1)])).toBe(true)
    expect(identityPassed(people, [check('a', 'passed', 1), check('b', 'passed', 1), check('a', 'failed', 2)])).toBe(false)
    expect(identityPassed([], [check(null, 'passed', 1)])).toBe(true)
  })
})

describe('NotaryTrack applications', () => {
  let tenant: TestTenant
  let other: TestTenant
  let notary: TestTenant
  let staff: TestTenant
  let serviceId: string
  let notaryId: string
  let applicationId: string
  const contents = '%PDF-1.4 affidavit'

  const send = (who: TestTenant, path: string, body: unknown, method = 'POST') =>
    who.fetch(path, { method, body: JSON.stringify(body) })
  const app = (suffix = '') => `/api/notarytrack/applications/${applicationId}${suffix}`
  const upload = (who: TestTenant, kind: string, name: string) => {
    const form = new FormData()
    form.append('kind', kind)
    form.append('file', new Blob([contents], { type: 'application/pdf' }), name)
    return who.fetch(app('/documents'), { method: 'POST', body: form })
  }

  beforeAll(async () => {
    tenant = await createTestTenant('NotaryApps')
    other = await createTestTenant('NotaryAppsOther')
    for (const t of [tenant, other]) {
      await supabaseAdmin.from('subscriptions').insert({ tenant_id: t.tenantId, module: 'notarytrack', tier: 'free', is_active: true, price_per_user: 0 })
    }
    notary = await createTestUser(tenant, { role: 'staff' })
    staff = await createTestUser(tenant, { role: 'staff' })
    const { data: service } = await supabaseAdmin.from('notarytrack_services')
      .insert({ tenant_id: tenant.tenantId, name: 'Affidavit', category: 'Affidavit', fee: 5000 }).select('id').single()
    serviceId = service!.id
    const { data: profile } = await supabaseAdmin.from('notarytrack_notary_profiles')
      .insert({ tenant_id: tenant.tenantId, user_id: notary.userId, registration_number: 'SCN-1', status: 'active' }).select('id').single()
    notaryId = profile!.id
  }, 90000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [notary.userId, staff.userId])
  }, 90000)

  it('creates a draft with a numbered reference and the service fee', async () => {
    const body = { service_id: serviceId, client: { full_name: 'Ada Client', email: 'ada@example.com' } }
    const res = await send(staff, '/api/notarytrack/applications', body)
    expect(res.status).toBe(201)
    const { application } = await res.json()
    applicationId = application.id
    expect(application.reference).toMatch(/^FTN-\d{4}-0001$/)

    const detail = await (await staff.fetch(app())).json()
    expect(detail.application.fee).toBe(5000)
    expect((await send(staff, '/api/notarytrack/applications', body)).status).toBe(409)
  })

  it('hides the application from another firm', async () => {
    expect((await other.fetch(app())).status).toBe(404)
    expect((await send(other, app(), { status: 'cancelled', reason: 'x' }, 'PATCH')).status).toBe(404)
    expect((await upload(other, 'original', 'x.pdf')).status).toBe(404)
    const foreignService = await send(other, '/api/notarytrack/applications', { service_id: serviceId, client: { full_name: 'B', email: 'b@example.com' } })
    expect(foreignService.status).toBe(400)
  })

  it('cannot be submitted without the document, and records its hash', async () => {
    expect((await send(staff, app(), { status: 'submitted' }, 'PATCH')).status).toBe(400)
    const res = await upload(staff, 'original', 'affidavit.pdf')
    expect(res.status).toBe(201)
    expect((await res.json()).document.sha256).toBe(createHash('sha256').update(contents).digest('hex'))
    const again = await (await upload(staff, 'original', 'affidavit.pdf')).json()
    expect(again.document.version).toBe(2)
    expect((await send(staff, app(), { status: 'submitted' }, 'PATCH')).status).toBe(200)
  })

  it('limits ID documents to owners, admins and the assigned Notary', async () => {
    const doc = (await (await upload(staff, 'identification', 'passport.pdf')).json()).document
    expect((await staff.fetch(app(`/documents?doc=${doc.id}`))).status).toBe(403)
    expect((await tenant.fetch(app(`/documents?doc=${doc.id}`))).status).toBe(200)
  })

  it('goes to approval only through the assigned Notary with identity checked', async () => {
    expect((await send(staff, app(), { notary_id: notaryId }, 'PATCH')).status).toBe(403)
    expect((await send(tenant, app(), { notary_id: notaryId }, 'PATCH')).status).toBe(200)
    expect((await send(staff, app(), { status: 'under_review' }, 'PATCH')).status).toBe(200)

    expect((await send(notary, app(), { status: 'approved' }, 'PATCH')).status).toBe(400)
    const fullNumber = { action: 'identity_check', id_type: 'passport', outcome: 'passed', id_number_last4: 'A12345678' }
    expect((await send(staff, app('/people'), fullNumber)).status).toBe(400)
    expect((await send(staff, app('/people'), { ...fullNumber, id_number_last4: '5678' })).status).toBe(201)

    expect((await send(tenant, app(), { status: 'approved' }, 'PATCH')).status).toBe(400)
    expect((await send(notary, app(), { status: 'approved' }, 'PATCH')).status).toBe(200)
  })

  it('is locked once approved, and keeps a history', async () => {
    expect((await upload(staff, 'supporting', 'late.pdf')).status).toBe(400)
    expect((await send(staff, app('/people'), { action: 'signatory', full_name: 'Late' })).status).toBe(400)
    const detail = await (await tenant.fetch(app())).json()
    expect(detail.history.map((h: { event_type: string }) => h.event_type)).toEqual(
      expect.arrayContaining(['created', 'document_uploaded', 'status_submitted', 'notary_assigned', 'identity_passed', 'status_approved'])
    )
  })
})
