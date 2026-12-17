import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { availabilityProblem, lagosParts } from '@/lib/notarytrack/availability'
import { buildReport, csvCell, reportCsv } from '@/lib/notarytrack/reports'
import { retentionCutoff } from '@/lib/notarytrack/retention'
import { loadDirectory } from '@/lib/notarytrack/directory'

// A Lagos wall-clock time on the next given weekday (0 = Sunday), at least 2 days away.
function lagosTime(weekday: number, hour: number, minute = 0) {
  const d = new Date(Date.now() + 2 * 86400000)
  while (new Date(d.getTime() + 3600000).getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1)
  d.setUTCHours(hour - 1, minute, 0, 0)
  return d
}

describe('availability rules', () => {
  const monday = [{ weekday: 1, start_time: '09:00:00', end_time: '17:00:00' }]

  it('reads the weekday and time in Lagos, not UTC', () => {
    // 23:30 UTC on a Sunday is 00:30 on Monday in Lagos.
    expect(lagosParts(new Date('2026-03-01T23:30:00Z'))).toMatchObject({ day: '2026-03-02', weekday: 1, minutes: 30 })
  })

  it('allows a time inside the hours and refuses the rest', () => {
    expect(availabilityProblem(monday, [], new Date('2026-03-02T09:00:00Z'))).toBeNull() // Mon 10:00
    expect(availabilityProblem(monday, [], new Date('2026-03-02T15:59:00Z'))).toBeNull() // 16:59
    expect(availabilityProblem(monday, [], new Date('2026-03-02T16:00:00Z'))).toMatch(/outside/) // 17:00 is the end
    expect(availabilityProblem(monday, [], new Date('2026-03-02T07:59:00Z'))).toMatch(/outside/) // 08:59
    expect(availabilityProblem(monday, [], new Date('2026-03-03T09:00:00Z'))).toMatch(/Tuesday/)
  })

  it('does not restrict a Notary with no hours, but time off always counts', () => {
    expect(availabilityProblem([], [], new Date('2026-03-01T12:00:00Z'))).toBeNull()
    const off = [{ starts_on: '2026-03-02', ends_on: '2026-03-04' }]
    expect(availabilityProblem([], off, new Date('2026-03-04T10:00:00Z'))).toMatch(/away/)
    expect(availabilityProblem(monday, off, new Date('2026-03-02T09:00:00Z'))).toMatch(/away/)
    expect(availabilityProblem([], off, new Date('2026-03-05T10:00:00Z'))).toBeNull()
  })
})

describe('report sums', () => {
  const application = (id: string, extra: Record<string, unknown>) => ({
    id, reference: id, status: 'completed', fee: 1000, currency: 'NGN', fee_waived_reason: null, notary_id: 'n1',
    created_at: '2026-03-01T10:00:00Z', submitted_at: '2026-03-01T10:00:00Z', completed_at: '2026-03-03T10:00:00Z',
    client: { full_name: 'Ada' }, service: { name: 'Affidavit' }, ...extra,
  })

  it('adds up fees, collections and turnaround by service and Notary', () => {
    const report = buildReport({
      applications: [
        application('a', {}),
        application('b', { status: 'approved', completed_at: null, service: { name: 'Deed' }, notary_id: null }),
        application('c', { status: 'cancelled', completed_at: null }),
        application('d', { fee_waived_reason: 'pro bono' }),
      ] as never,
      payments: [{ application_id: 'a', amount: 1000 }, { application_id: 'b', amount: 400 }, { application_id: 'c', amount: 500 }, { application_id: 'c', amount: -500 }],
      notaries: [{ id: 'n1', name: 'Ngozi' }],
    })
    expect(report.totals).toMatchObject({ applications: 4, completed: 2, closedUnfinished: 1, averageDays: 2 })
    // Cancelled and waived fees are not billed.
    expect(report.totals.billed).toEqual({ NGN: 2000 })
    expect(report.totals.collected).toEqual({ NGN: 1400 })
    expect(report.totals.outstanding).toEqual({ NGN: 600 })
    expect(report.byService.find((s) => s.label === 'Deed')).toMatchObject({ applications: 1, completed: 0 })
    expect(report.byNotary.map((n) => n.label).sort()).toEqual(['Ngozi', 'Not assigned'])
  })

  it('defuses spreadsheet formulas and quotes awkward cells in the CSV', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`)
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(csvCell('Ada, Bola')).toBe('"Ada, Bola"')
    expect(csvCell(-60)).toBe('-60')
    const report = buildReport({ applications: [application('a', { client: { full_name: '=cmd' } })] as never, payments: [], notaries: [] })
    expect(reportCsv(report)).toContain("'=cmd")
  })
})

describe('retention cutoff', () => {
  it('goes back whole years', () => {
    expect(retentionCutoff(7, Date.parse('2026-12-17T10:00:00Z')).slice(0, 10)).toBe('2019-12-17')
  })
})

describe('NotaryTrack operations', () => {
  let tenant: TestTenant
  let other: TestTenant
  let notary: TestTenant
  let staff: TestTenant
  let profileId: string
  let applicationId: string
  let serviceId: string
  let clientId: string

  const json = (who: TestTenant, url: string, method: string, body?: unknown) =>
    who.fetch(url, { method, body: body === undefined ? undefined : JSON.stringify(body) })
  const row = async (table: string, values: Record<string, unknown>) => {
    const { data, error } = await supabaseAdmin.from(table).insert({ tenant_id: tenant.tenantId, ...values }).select('id').single()
    if (error) throw new Error(`${table}: ${error.message}`)
    return data.id as string
  }
  const newApplication = (reference: string, extra: Record<string, unknown> = {}) =>
    row('notarytrack_applications', { reference, client_id: clientId, service_id: serviceId, notary_id: profileId, fee: 5000, status: 'paid', ...extra })
  const book = (id: string, when: Date) => json(tenant, `/api/notarytrack/applications/${id}/appointments`, 'POST', { confirmed_at: when.toISOString(), office: 'Head office' })

  beforeAll(async () => {
    tenant = await createTestTenant('NotaryOps')
    other = await createTestTenant('NotaryOpsOther')
    for (const t of [tenant, other]) {
      await supabaseAdmin.from('subscriptions').insert({ tenant_id: t.tenantId, module: 'notarytrack', tier: 'free', is_active: true, price_per_user: 0 })
    }
    notary = await createTestUser(tenant, { role: 'staff' })
    staff = await createTestUser(tenant, { role: 'staff' })
    serviceId = await row('notarytrack_services', { name: 'Affidavit', category: 'Affidavit', fee: 5000 })
    profileId = await row('notarytrack_notary_profiles', { user_id: notary.userId, registration_number: 'SCN-1', status: 'active', state: 'Lagos' })
    clientId = await row('notarytrack_clients', { full_name: 'Ada Client', email: 'ada@example.com' })
    applicationId = await newApplication('FTN-2026-0001')
  }, 400000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [notary.userId, staff.userId])
  }, 400000)

  describe('availability', () => {
    it('lets a Notary or an owner set hours, and nobody else', async () => {
      const hours = [{ weekday: 1, start: '09:00', end: '17:00' }]
      const body = { notary_id: profileId, hours }
      expect((await json(staff, '/api/notarytrack/notaries/availability', 'PUT', body)).status).toBe(403)
      expect((await json(other, '/api/notarytrack/notaries/availability', 'PUT', body)).status).toBe(404)
      expect((await json(tenant, '/api/notarytrack/notaries/availability', 'PUT', { notary_id: profileId, hours: [{ weekday: 1, start: '17:00', end: '09:00' }] })).status).toBe(400)
      expect((await json(tenant, '/api/notarytrack/notaries/availability', 'PUT', { notary_id: profileId, hours: [{ weekday: 1, start: '09:00', end: '12:00' }, { weekday: 1, start: '11:00', end: '14:00' }] })).status).toBe(400)
      expect((await json(notary, '/api/notarytrack/notaries/availability', 'PUT', body)).status).toBe(200)
      const read = await (await json(staff, `/api/notarytrack/notaries/availability?notary_id=${profileId}`, 'GET')).json()
      expect(read.hours).toHaveLength(1)
    })

    it('refuses a booking outside the hours and accepts one inside', async () => {
      expect((await book(applicationId, lagosTime(2, 10))).status).toBe(409) // Tuesday
      expect((await book(applicationId, lagosTime(1, 18))).status).toBe(409) // after 17:00
      expect((await book(applicationId, lagosTime(1, 10))).status).toBe(201)
    })

    it('refuses a booking on a day away', async () => {
      const day = lagosTime(1, 10)
      day.setUTCDate(day.getUTCDate() + 7)
      const iso = new Date(day.getTime() + 3600000).toISOString().slice(0, 10)
      const added = await json(tenant, '/api/notarytrack/notaries/availability', 'POST', { notary_id: profileId, starts_on: iso, ends_on: iso, reason: 'Leave' })
      expect(added.status).toBe(201)
      const second = await newApplication('FTN-2026-0002')
      const refused = await book(second, day)
      expect(refused.status).toBe(409)
      expect((await refused.json()).error).toMatch(/away/)

      const { timeOff } = await (await json(tenant, `/api/notarytrack/notaries/availability?notary_id=${profileId}`, 'GET')).json()
      expect((await json(staff, `/api/notarytrack/notaries/availability?id=${timeOff[0].id}`, 'DELETE')).status).toBe(403)
      expect((await json(tenant, `/api/notarytrack/notaries/availability?id=${timeOff[0].id}`, 'DELETE')).status).toBe(200)
      expect((await book(second, day)).status).toBe(201)
    })

    it('stops two bookings within 30 minutes even when they bypass the route', async () => {
      const at = lagosTime(1, 12)
      const first = await newApplication('FTN-2026-0003')
      await row('notarytrack_appointments', { application_id: first, notary_id: profileId, status: 'confirmed', confirmed_at: at.toISOString() })
      const second = await newApplication('FTN-2026-0004')
      const clash = await supabaseAdmin.from('notarytrack_appointments').insert({
        tenant_id: tenant.tenantId, application_id: second, notary_id: profileId, status: 'confirmed', confirmed_at: new Date(at.getTime() + 10 * 60000).toISOString(),
      })
      expect(clash.error?.code).toBe('23P01')
      const clear = await supabaseAdmin.from('notarytrack_appointments').insert({
        tenant_id: tenant.tenantId, application_id: second, notary_id: profileId, status: 'confirmed', confirmed_at: new Date(at.getTime() + 30 * 60000).toISOString(),
      })
      expect(clear.error).toBeNull()
    })
  })

  describe('cases', () => {
    let caseId: string

    it('lets any staff log a case but only managers read them', async () => {
      const logged = await json(staff, '/api/notarytrack/cases', 'POST', { kind: 'exception', title: 'ID not available', application_id: applicationId })
      expect(logged.status).toBe(201)
      caseId = (await logged.json()).case.id
      expect((await json(staff, '/api/notarytrack/cases', 'GET')).status).toBe(403)
      const list = await (await json(tenant, '/api/notarytrack/cases?status=active', 'GET')).json()
      expect(list.cases.map((c: { id: string }) => c.id)).toContain(caseId)
      expect(list.cases[0].reference).toMatch(/^CASE-\d{4}$/)
    })

    it('numbers cases in order and rejects bad input', async () => {
      const second = await json(tenant, '/api/notarytrack/cases', 'POST', { kind: 'complaint', title: 'Slow service' })
      expect((await second.json()).case.reference).toBe('CASE-0002')
      expect((await json(tenant, '/api/notarytrack/cases', 'POST', { kind: 'rumour', title: 'x' })).status).toBe(400)
      expect((await json(tenant, '/api/notarytrack/cases', 'POST', { kind: 'complaint', title: ' ' })).status).toBe(400)
      expect((await json(tenant, '/api/notarytrack/cases', 'POST', { kind: 'complaint', title: 'x', application_id: crypto.randomUUID() })).status).toBe(404)
    })

    it('needs an outcome to close, keeps notes, and can reopen', async () => {
      const url = `/api/notarytrack/cases/${caseId}`
      expect((await json(tenant, url, 'PATCH', { status: 'resolved' })).status).toBe(400)
      expect((await json(tenant, url, 'PATCH', { note: 'Called the client' })).status).toBe(200)
      expect((await json(tenant, url, 'PATCH', { assigned_to: staff.userId })).status).toBe(200)
      expect((await json(tenant, url, 'PATCH', { status: 'resolved', resolution: 'Client brought ID' })).status).toBe(200)
      const detail = await (await json(tenant, url, 'GET')).json()
      expect(detail.case).toMatchObject({ status: 'resolved', resolution: 'Client brought ID', assigned_to: staff.userId })
      expect(detail.case.resolved_at).toBeTruthy()
      expect(detail.notes.map((n: { body: string }) => n.body)).toEqual(['Called the client'])
      expect((await json(tenant, url, 'PATCH', { status: 'open' })).status).toBe(200)
      expect((await (await json(tenant, url, 'GET')).json()).case.resolved_at).toBeNull()
    })

    it("keeps one firm's cases from another", async () => {
      expect((await json(other, `/api/notarytrack/cases/${caseId}`, 'GET')).status).toBe(404)
      expect((await json(other, `/api/notarytrack/cases/${caseId}`, 'PATCH', { note: 'x' })).status).toBe(404)
      expect((await (await json(other, '/api/notarytrack/cases', 'GET')).json()).cases).toEqual([])
      expect((await json(tenant, `/api/notarytrack/cases/${caseId}`, 'PATCH', { assigned_to: crypto.randomUUID() })).status).toBe(400)
    })

    it('does not let notes be changed afterwards', async () => {
      const { error } = await supabaseAdmin.from('notarytrack_case_notes').update({ body: 'edited' }).eq('tenant_id', tenant.tenantId)
      expect(error).not.toBeNull()
    })
  })

  describe('audit log', () => {
    it('chains each entry to the one before and finds the chain intact', async () => {
      const { data } = await supabaseAdmin
        .from('notarytrack_audit_log').select('prev_hash, row_hash').eq('tenant_id', tenant.tenantId).order('created_at')
      expect(data!.length).toBeGreaterThan(3)
      expect(data!.every((e) => e.row_hash && e.row_hash.length === 64)).toBe(true)
      expect(new Set(data!.map((e) => e.prev_hash)).size).toBe(data!.length)

      const verified = await json(tenant, '/api/notarytrack/audit/verify', 'POST')
      expect(verified.status).toBe(200)
      expect(await verified.json()).toMatchObject({ ok: true })
    })

    it('chains many entries written at the same moment', async () => {
      const entries = Array.from({ length: 12 }, (_, i) => ({
        tenant_id: tenant.tenantId, entity_type: 'test', entity_id: crypto.randomUUID(), actor_type: 'system', event_type: `burst_${i}`,
      }))
      const results = await Promise.all(entries.map((e) => supabaseAdmin.from('notarytrack_audit_log').insert(e)))
      expect(results.every((r) => !r.error)).toBe(true)
      const verified = await (await json(tenant, '/api/notarytrack/audit/verify', 'POST')).json()
      expect(verified.ok).toBe(true)
    })

    it('shows the history to managers only and leaves out rate-limit records', async () => {
      await supabaseAdmin.from('notarytrack_audit_log').insert({
        tenant_id: tenant.tenantId, entity_type: 'portal', entity_id: tenant.tenantId, actor_type: 'client', event_type: 'portal_link_requested',
      })
      expect((await json(staff, '/api/notarytrack/audit', 'GET')).status).toBe(403)
      expect((await json(staff, '/api/notarytrack/audit/verify', 'POST')).status).toBe(403)
      const { entries } = await (await json(tenant, '/api/notarytrack/audit?limit=500', 'GET')).json()
      expect(entries.some((e: { event_type: string }) => e.event_type === 'case_opened')).toBe(true)
      expect(entries.some((e: { event_type: string }) => e.event_type === 'portal_link_requested')).toBe(false)
      expect(entries[0]).not.toHaveProperty('actor_id')
    })

    it('keeps one firm chain separate from another', async () => {
      const verified = await (await json(other, '/api/notarytrack/audit/verify', 'POST')).json()
      expect(verified).toMatchObject({ ok: true })
      expect((await (await json(other, '/api/notarytrack/audit', 'GET')).json()).entries.every((e: { event_type: string }) => !e.event_type.startsWith('burst'))).toBe(true)
    })

    it('cannot be altered through the API key', async () => {
      const { error } = await supabaseAdmin.from('notarytrack_audit_log').update({ reason: 'x' }).eq('tenant_id', tenant.tenantId)
      expect(error).not.toBeNull()
    })
  })

  describe('reports', () => {
    it('gives managers the sums and a CSV, and nobody else', async () => {
      expect((await json(staff, '/api/notarytrack/reports', 'GET')).status).toBe(403)
      const report = await (await json(tenant, '/api/notarytrack/reports', 'GET')).json()
      expect(report.totals.applications).toBeGreaterThanOrEqual(4)
      expect(report.byNotary.length).toBeGreaterThan(0)

      const csv = await json(tenant, '/api/notarytrack/reports?format=csv', 'GET')
      expect(csv.headers.get('content-type')).toContain('text/csv')
      const text = await csv.text()
      expect(text.split('\r\n')[0]).toBe('Reference,Client,Service,Notary,Status,Opened,Completed,Fee,Currency,Paid,Balance,Fee waived')
      expect(text).toContain('FTN-2026-0001')

      expect((await json(tenant, '/api/notarytrack/reports?from=2026-05-01&to=2026-04-01', 'GET')).status).toBe(400)
      const empty = await (await json(other, '/api/notarytrack/reports', 'GET')).json()
      expect(empty.totals.applications).toBe(0)
    })
  })

  describe('retention', () => {
    let oldApplication: string
    let path: string

    it('flags nothing until a period is set, and validates it', async () => {
      expect(await (await json(tenant, '/api/notarytrack/retention', 'GET')).json()).toEqual({ years: null, due: [] })
      expect((await json(staff, '/api/notarytrack/settings', 'PUT', { retention_years: 3 })).status).toBe(403)
      expect((await json(tenant, '/api/notarytrack/settings', 'PUT', { retention_years: 0 })).status).toBe(400)
      expect((await json(tenant, '/api/notarytrack/settings', 'PUT', { retention_years: 1.5 })).status).toBe(400)
      expect((await json(tenant, '/api/notarytrack/settings', 'PUT', {})).status).toBe(400)
      expect((await json(tenant, '/api/notarytrack/settings', 'PUT', { retention_years: 1 })).status).toBe(200)
      expect((await (await json(tenant, '/api/notarytrack/settings', 'GET')).json()).retentionYears).toBe(1)
    })

    it('lists only finished applications past the period, then removes their files on approval', async () => {
      const longAgo = new Date(Date.now() - 2 * 365 * 86400000).toISOString()
      oldApplication = await newApplication('FTN-2026-0010', { status: 'completed', completed_at: longAgo })
      const recent = await newApplication('FTN-2026-0011', { status: 'completed', completed_at: new Date().toISOString() })
      const open = await newApplication('FTN-2026-0012', { status: 'submitted' })
      path = `${tenant.tenantId}/notarytrack/${oldApplication}/test-${Date.now()}.txt`
      const stored = await supabaseAdmin.storage.from('documents').upload(path, new Blob(['hello']), { contentType: 'text/plain' })
      expect(stored.error).toBeNull()
      const doc = (applicationId: string, storage_path: string) =>
        row('notarytrack_documents', { application_id: applicationId, kind: 'original', storage_path, filename: 'a.txt', sha256: 'abc' })
      const docId = await doc(oldApplication, path)
      await doc(recent, `${tenant.tenantId}/notarytrack/${recent}/keep.txt`)
      await doc(open, `${tenant.tenantId}/notarytrack/${open}/keep.txt`)

      const { due, years } = await (await json(tenant, '/api/notarytrack/retention', 'GET')).json()
      expect(years).toBe(1)
      expect(due.map((d: { reference: string }) => d.reference)).toEqual(['FTN-2026-0010'])

      // Staff cannot, and an application that is not due is ignored.
      expect((await json(staff, '/api/notarytrack/retention', 'POST', { application_ids: [oldApplication] })).status).toBe(403)
      expect((await json(tenant, '/api/notarytrack/retention', 'POST', { application_ids: [recent, open] })).status).toBe(409)
      expect((await json(other, '/api/notarytrack/retention', 'POST', { application_ids: [oldApplication] })).status).toBe(400)

      const purged = await (await json(tenant, '/api/notarytrack/retention', 'POST', { application_ids: [oldApplication, recent] })).json()
      expect(purged).toEqual({ purged: ['FTN-2026-0010'], failed: [] })

      const gone = await supabaseAdmin.storage.from('documents').download(path)
      expect(gone.error).not.toBeNull()
      const { data: after } = await supabaseAdmin.from('notarytrack_documents').select('purged_at').eq('id', docId).single()
      expect(after!.purged_at).toBeTruthy()
      // The application itself, and the record of what happened, remain.
      expect((await json(tenant, `/api/notarytrack/applications/${oldApplication}`, 'GET')).status).toBe(200)
      expect((await json(tenant, `/api/notarytrack/applications/${oldApplication}/documents?doc=${docId}`, 'GET')).status).toBe(410)
      expect((await (await json(tenant, '/api/notarytrack/retention', 'GET')).json()).due).toEqual([])
      const { entries } = await (await json(tenant, `/api/notarytrack/audit?application_id=${oldApplication}`, 'GET')).json()
      expect(entries.map((e: { event_type: string }) => e.event_type)).toContain('files_purged')
    })

    it('does not let the marked rows be changed in any other way', async () => {
      const { error } = await supabaseAdmin.from('notarytrack_documents').update({ filename: 'renamed' }).eq('tenant_id', tenant.tenantId)
      expect(error).not.toBeNull()
    })
  })

  describe('public directory', () => {
    let slug: string

    it('shows nothing until the firm switches it on', async () => {
      slug = (await supabaseAdmin.from('organizations').select('slug').eq('id', tenant.tenantId).single()).data!.slug
      expect(await loadDirectory(slug)).toBeNull()
      expect(await loadDirectory('no-such-firm')).toBeNull()
    })

    it('lists only active, in-date Notaries the firm has chosen to list', async () => {
      const patch = (body: Record<string, unknown>) => json(tenant, '/api/notarytrack/notaries', 'PATCH', { id: profileId, ...body })
      expect((await json(staff, '/api/notarytrack/settings', 'PUT', { directory_enabled: true })).status).toBe(403)
      expect((await json(tenant, '/api/notarytrack/settings', 'PUT', { directory_enabled: true, directory_intro: 'Welcome' })).status).toBe(200)

      // Switched on, but the Notary has not been listed.
      expect((await loadDirectory(slug))!.notaries).toEqual([])

      expect((await patch({ listed_publicly: true, public_bio: 'Twenty years in practice' })).status).toBe(200)
      const listed = (await loadDirectory(slug))!
      expect(listed.intro).toBe('Welcome')
      expect(listed.notaries).toEqual([
        { name: expect.any(String), registrationNumber: 'SCN-1', state: 'Lagos', appointedOn: null, bio: 'Twenty years in practice' },
      ])
      expect(listed.services.map((s) => s.name)).toEqual(['Affidavit'])
      // Nothing that identifies a person beyond the listing.
      expect(JSON.stringify(listed)).not.toMatch(/@|user_id|email/)

      // Suspended Notaries and expired ones drop out.
      expect((await patch({ status: 'suspended' })).status).toBe(200)
      expect((await loadDirectory(slug))!.notaries).toEqual([])
      expect((await patch({ status: 'active' })).status).toBe(200)
      expect((await patch({ expires_on: '2020-01-01' })).status).toBe(200)
      expect((await loadDirectory(slug))!.notaries).toEqual([])
    })

    it('goes away again when switched off', async () => {
      expect((await json(tenant, '/api/notarytrack/settings', 'PUT', { directory_enabled: false })).status).toBe(200)
      expect(await loadDirectory(slug)).toBeNull()
    })
  })
})
