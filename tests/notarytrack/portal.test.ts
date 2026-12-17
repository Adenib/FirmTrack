import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { uploadFile } from '../../src/lib/notarytrack/upload-file'

const APP_URL = 'http://localhost:3000'
const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
const address = (name: string) => `portal-${name}-${unique}@firmtrack-test.local`

type Fetch = TestTenant['fetch']

const withCookie = (cookie: string): Fetch => (path, init = {}) =>
  fetch(`${APP_URL}${path}`, {
    ...init,
    headers: { ...(init.body instanceof FormData ? {} : { 'content-type': 'application/json' }), ...(init.headers || {}), cookie },
  })
const cookiesFrom = (res: Response) => res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
const post = (who: Fetch, path: string, body: unknown = {}) => who(path, { method: 'POST', body: JSON.stringify(body) })
const anyone = withCookie('')

describe('NotaryTrack client portal', () => {
  let firm: TestTenant
  let otherFirm: TestTenant
  let slug: string
  let otherSlug: string
  let serviceId: string
  let ada: Fetch
  let ben: Fetch
  let applicationId: string
  const authUsers: string[] = []
  const portal = (path: string, s = slug) => `/api/notary-portal/${s}${path}`
  const own = (suffix = '') => portal(`/applications/${applicationId}${suffix}`)

  // What the emailed link does, with the token taken straight from Supabase.
  async function signIn(email: string, s = slug) {
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email })
    if (error) throw error
    authUsers.push(data.user.id)
    const res = await post(anyone, portal('/confirm', s), {
      token_hash: data.properties.hashed_token, type: data.properties.verification_type,
    })
    return { res, fetch: withCookie(cookiesFrom(res)), userId: data.user.id }
  }

  beforeAll(async () => {
    firm = await createTestTenant('NotaryPortal')
    otherFirm = await createTestTenant('NotaryPortalOther')
    for (const t of [firm, otherFirm]) {
      await supabaseAdmin.from('subscriptions').insert({ tenant_id: t.tenantId, module: 'notarytrack', tier: 'free', is_active: true, price_per_user: 0 })
    }
    const slugOf = async (t: TestTenant) =>
      (await supabaseAdmin.from('organizations').select('slug').eq('id', t.tenantId).single()).data!.slug as string
    slug = await slugOf(firm)
    otherSlug = await slugOf(otherFirm)
    const { data } = await supabaseAdmin.from('notarytrack_services')
      .insert({ tenant_id: firm.tenantId, name: 'Affidavit', category: 'Affidavit', fee: 5000 }).select('id').single()
    serviceId = data!.id
  }, 90000)

  afterAll(async () => {
    await destroyTestTenant(otherFirm)
    await destroyTestTenant(firm, authUsers)
  }, 90000)

  it('is closed to unknown firms and to people not signed in', async () => {
    expect((await anyone(portal('/me', 'no-such-firm'))).status).toBe(404)
    const me = await (await anyone(portal('/me'))).json()
    expect(me.signedIn).toBe(false)
    expect((await post(anyone, portal('/applications'), { service_id: serviceId })).status).toBe(401)
    const page = await fetch(`${APP_URL}/notary-portal/${slug}`, { redirect: 'manual' })
    expect(page.status).toBe(200)
  })

  it('signs a new client in from the link, once, and records their details', async () => {
    const { data } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email: address('ada') })
    authUsers.push(data.user!.id)
    const token = { token_hash: data.properties!.hashed_token, type: data.properties!.verification_type }
    const first = await post(anyone, portal('/confirm'), token)
    expect(first.status).toBe(200)
    ada = withCookie(cookiesFrom(first))
    expect((await post(anyone, portal('/confirm'), token)).status).toBe(400)

    expect((await (await ada(portal('/me'))).json()).client).toBeNull()
    expect((await post(ada, portal('/applications'), { service_id: serviceId })).status).toBe(403)
    expect((await post(ada, portal('/profile'), { full_name: 'Ada Client', email: 'someone@else.test' })).status).toBe(201)
    const me = await (await ada(portal('/me'))).json()
    expect(me.client.email).toBe(address('ada'))
  })

  it('refuses a password session, even for the right address', async () => {
    const password = 'TestPassword123!'
    const email = address('password')
    const { data } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true })
    authUsers.push(data.user!.id)
    await supabaseAdmin.from('notarytrack_clients').insert({ tenant_id: firm.tenantId, full_name: 'Victim', email })
    const login = await post(anyone, '/api/auth/login', { email, password })
    expect(login.status).toBe(200)
    const me = await (await withCookie(cookiesFrom(login))(portal('/me'))).json()
    expect(me.signedIn).toBe(false)
  })

  it('refuses staff, both by link and by their existing session', async () => {
    expect((await signIn(firm.email)).res.status).toBe(403)
    expect((await (await firm.fetch(portal('/me'))).json()).signedIn).toBe(false)
  })

  it('answers a link request the same for any address, and limits them', async () => {
    const ask = (email: string) => post(anyone, portal('/request-link'), { email })
    const stranger = await ask(address('stranger'))
    const staffAddress = await ask(firm.email)
    expect(await stranger.json()).toEqual(await staffAddress.json())
    expect(stranger.status).toBe(200)

    const flood = address('flood')
    for (let i = 0; i < 3; i++) expect((await ask(flood)).status).toBe(200)
    expect((await ask(flood)).status).toBe(429)
    expect((await ask('not-an-email')).status).toBe(400)
  })

  it('links a client the firm had already added', async () => {
    const { data: record } = await supabaseAdmin.from('notarytrack_clients')
      .insert({ tenant_id: firm.tenantId, full_name: 'Ben Client', email: address('ben') }).select('id').single()
    const session = await signIn(address('ben'))
    expect(session.res.status).toBe(200)
    ben = session.fetch
    expect((await (await ben(portal('/me'))).json()).client.id).toBe(record!.id)
  })

  it('lets a client apply, upload and submit', async () => {
    const created = await post(ada, portal('/applications'), { service_id: serviceId, notes: 'Urgent' })
    expect(created.status).toBe(201)
    applicationId = (await created.json()).application.id

    expect((await ada(own(), { method: 'PATCH' })).status).toBe(400)
    // Bigger than the host allows through the app, so it has to go to storage.
    const mine = new File(['%PDF-1.4 mine', new Uint8Array(6 * 1024 * 1024)], 'mine.pdf', { type: 'application/pdf' })
    expect((await uploadFile(own('/documents'), mine, { kind: 'original' }, ada)).status).toBe(201)
    // A finish request cannot point at a file outside this application.
    const stray = { step: 'finish', kind: 'original', filename: 'x.pdf', path: `${otherFirm.tenantId}/notarytrack/x/${'0'.repeat(36)}.pdf` }
    expect((await post(ada, own('/documents'), stray)).status).toBe(400)
    expect((await ada(own(), { method: 'PATCH' })).status).toBe(200)

    const staffView = await (await firm.fetch(`/api/notarytrack/applications/${applicationId}`)).json()
    expect(staffView.application.status).toBe('submitted')
    expect(staffView.documents).toHaveLength(1)
  })

  it('keeps one client out of another\'s application, and out of other firms', async () => {
    expect((await ben(own())).status).toBe(404)
    expect((await ben(own(), { method: 'PATCH' })).status).toBe(404)
    expect((await ben(own('/appointment'), { method: 'POST', body: '{}' })).status).toBe(404)
    expect((await ada(portal(`/applications/${applicationId}`, otherSlug))).status).toBe(403)
    expect((await ada(`/api/notarytrack/applications/${applicationId}`)).status).toBe(403)
    expect((await ada('/api/notarytrack/applications')).status).toBe(403)
  })

  it('shows the client nothing internal', async () => {
    await supabaseAdmin.from('notarytrack_applications').update({ notes: 'INTERNAL-NOTE', status: 'approved' }).eq('id', applicationId)
    await supabaseAdmin.from('notarytrack_identity_checks').insert({
      tenant_id: firm.tenantId, application_id: applicationId, id_type: 'passport', outcome: 'passed', notes: 'INTERNAL-CHECK',
    })
    const { data: staffFile } = await supabaseAdmin.from('notarytrack_documents').insert({
      tenant_id: firm.tenantId, application_id: applicationId, kind: 'supporting', filename: 'INTERNAL-FILE.pdf',
      storage_path: `${firm.tenantId}/notarytrack/none`, sha256: 'x',
    }).select('id').single()

    const res = await ada(own())
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).not.toContain('INTERNAL')
    expect(body).not.toContain('storage_path')
    expect((await ada(own(`/documents?doc=${staffFile!.id}`))).status).toBe(404)
  })

  it('takes a time request once paid, which the firm then books', async () => {
    const later = new Date(Date.now() + 3 * 86400000).toISOString()
    expect((await post(ada, own('/appointment'), { requested_at: later })).status).toBe(400)
    await supabaseAdmin.from('notarytrack_applications').update({ status: 'paid', fee: 0 }).eq('id', applicationId)
    expect((await post(ada, own('/appointment'), { requested_at: later })).status).toBe(201)
    const detail = await (await ada(own())).json()
    expect(detail.appointments).toEqual([expect.objectContaining({ status: 'requested' })])
  })

  it('shows the firm\'s payment instructions, set by an owner or admin', async () => {
    const saved = await firm.fetch('/api/notarytrack/settings', {
      method: 'PUT', body: JSON.stringify({ payment_instructions: 'Test Bank 0123456789' }),
    })
    expect(saved.status).toBe(200)
    expect((await (await ada(own())).json()).paymentInstructions).toBe('Test Bank 0123456789')
    expect((await ada('/api/notarytrack/settings')).status).toBe(403)
  })

  it('signs out', async () => {
    const res = await post(ada, portal('/signout'))
    expect(res.status).toBe(200)
  })
})
