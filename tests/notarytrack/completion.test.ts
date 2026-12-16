import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createServerClient } from '@supabase/ssr'
import { createHash } from 'crypto'
import * as otpauth from 'otpauth'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { challengeAndVerifyWithRetry } from '@/lib/mfa-verify'

const APP_URL = 'http://localhost:3000'

// Enrols a second factor and returns a fetch carrying the resulting aal2 cookies.
async function withSecondFactor(user: TestTenant): Promise<TestTenant['fetch']> {
  const jar = new Map<string, string>()
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) => cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  })
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: 'TestPassword123!' })
  if (error) throw error
  const { data, error: enrolError } = await client.auth.mfa.enroll({ factorType: 'totp' })
  if (enrolError) throw enrolError
  const code = new otpauth.TOTP({ secret: otpauth.Secret.fromBase32(data.totp.secret), algorithm: 'SHA1', digits: 6, period: 30 }).generate()
  const { error: verifyError } = await challengeAndVerifyWithRetry(client, data.id, code)
  if (verifyError) throw verifyError
  // The cookie jar is written from an auth event, so let it settle.
  await new Promise((resolve) => setTimeout(resolve, 500))
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
  return (path, init = {}) => fetch(`${APP_URL}${path}`, {
    ...init,
    headers: { ...(init.body instanceof FormData ? {} : { 'content-type': 'application/json' }), ...(init.headers || {}), cookie },
  })
}

describe('NotaryTrack completion and verification', () => {
  let tenant: TestTenant
  let notary: TestTenant
  let staff: TestTenant
  let applicationId: string
  let documentId: string
  let token: string
  const contents = '%PDF-1.4 notarised affidavit'
  const api = (suffix = '') => `/api/notarytrack/applications/${applicationId}${suffix}`
  const act = (who: TestTenant['fetch'], extra: Record<string, unknown> = {}) =>
    who(api('/completion'), {
      method: 'POST',
      body: JSON.stringify({ action: 'act', act_type: 'Affidavit', performed_at: new Date().toISOString().slice(0, 10), document_id: documentId, ...extra }),
    })
  const step = (who: TestTenant, body: unknown) => who.fetch(api('/completion'), { method: 'POST', body: JSON.stringify(body) })
  const upload = (kind: string) => {
    const form = new FormData()
    form.append('kind', kind)
    form.append('file', new Blob([contents], { type: 'application/pdf' }), 'secret-client-name.pdf')
    return staff.fetch(api('/documents'), { method: 'POST', body: form })
  }
  const detail = async () => (await tenant.fetch(api())).json()

  beforeAll(async () => {
    tenant = await createTestTenant('NotaryDone')
    await supabaseAdmin.from('subscriptions').insert({ tenant_id: tenant.tenantId, module: 'notarytrack', tier: 'free', is_active: true, price_per_user: 0 })
    notary = await createTestUser(tenant, { role: 'staff' })
    staff = await createTestUser(tenant, { role: 'staff' })
    const row = async (table: string, values: Record<string, unknown>) => {
      const { data, error } = await supabaseAdmin.from(table).insert({ tenant_id: tenant.tenantId, ...values }).select('id').single()
      if (error) throw new Error(error.message)
      return data.id as string
    }
    const service = await row('notarytrack_services', { name: 'Affidavit', category: 'Affidavit', fee: 0 })
    const profile = await row('notarytrack_notary_profiles', { user_id: notary.userId, registration_number: 'SCN-9', status: 'active' })
    const client = await row('notarytrack_clients', { full_name: 'Private Person', email: 'private@example.com' })
    applicationId = await row('notarytrack_applications', {
      reference: 'FTN-2026-0001', client_id: client, service_id: service, notary_id: profile, fee: 0, status: 'awaiting_notary_action',
    })
  }, 90000)

  afterAll(async () => {
    await destroyTestTenant(tenant, [notary.userId, staff.userId])
  }, 90000)

  it('needs a final copy, the assigned Notary and a second factor', async () => {
    documentId = '00000000-0000-0000-0000-000000000000'
    const uploaded = await upload('final')
    expect(uploaded.status).toBe(201)
    documentId = (await uploaded.json()).document.id
    expect((await upload('supporting')).status).toBe(400)

    expect((await act(tenant.fetch)).status).toBe(403)
    const withoutFactor = await act(notary.fetch)
    expect(withoutFactor.status).toBe(403)
    expect((await withoutFactor.json()).error).toMatch(/two-factor/)

    const verified = await withSecondFactor(notary)
    expect((await act(verified, { document_id: applicationId })).status).toBe(409)
    expect((await act(verified)).status).toBe(201)
    expect((await act(verified)).status).toBe(400)
    expect((await detail()).application.status).toBe('awaiting_enr')
  }, 60000)

  it('completes with an ENR reference and issues one certificate', async () => {
    expect((await step(staff, { action: 'register', enr_reference: 'ENR-1' })).status).toBe(403)
    expect((await step(tenant, { action: 'register', not_applicable_reason: 'x' })).status).toBe(403)
    expect((await step(tenant, { action: 'register', enr_reference: 'ENR-1' })).status).toBe(201)
    expect((await step(tenant, { action: 'register', enr_reference: 'ENR-2' })).status).toBe(400)

    const done = await detail()
    expect(done.application.status).toBe('completed')
    expect(done.certificate.certificate_number).toBe('FTN-2026-0001-C')
    expect(done.certificate.document_hash).toBe(createHash('sha256').update(contents).digest('hex'))
    expect(done.certificate.qr).toMatch(/^data:image\/png/)
    token = done.certificate.verification_token
  })

  it('shows the public the certificate without the client or file name', async () => {
    const res = await fetch(`${APP_URL}/verify/${token}`, { redirect: 'manual' })
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('This certificate is valid')
    expect(html).toContain('ENR-1')
    expect(html).toContain('SCN-9')
    expect(html).not.toContain('Private Person')
    expect(html).not.toContain('private@example.com')
    expect(html).not.toContain('secret-client-name')

    const missing = await fetch(`${APP_URL}/verify/00000000-0000-0000-0000-000000000000`, { redirect: 'manual' })
    expect(await missing.text()).toContain('No certificate found')
  })

  it('shows a withdrawal at once, without its reason', async () => {
    expect((await step(staff, { action: 'withdraw', reason: 'x' })).status).toBe(403)
    expect((await step(tenant, { action: 'withdraw', reason: 'Issued in error' })).status).toBe(200)
    const html = await (await fetch(`${APP_URL}/verify/${token}`)).text()
    expect(html).toContain('has been withdrawn')
    expect(html).not.toContain('Issued in error')
  })
})
