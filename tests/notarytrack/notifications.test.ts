import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { messagesFor } from '@/lib/notarytrack/messages'
import { isReservedAddress } from '@/lib/notarytrack/email'
import { sendReminders } from '@/lib/notarytrack/reminders'

const facts = { reference: 'FTN-1', service: 'Affidavit', balance: 'NGN 5,000', appointment: null }

describe('notification rules', () => {
  it('tells the right people, and the client the amount due', () => {
    expect(messagesFor('submitted', facts).map((m) => m.to)).toEqual(['managers', 'notary'])
    expect(messagesFor('completed', facts).map((m) => m.to)).toEqual(['client', 'notary'])
    const [approved] = messagesFor('approved', facts)
    expect(approved.to).toBe('client')
    expect(approved.text).toContain('NGN 5,000')
  })

  it('never mails reserved test addresses', () => {
    for (const address of ['a@x.firmtrack-test.local', 'a@example.com', 'a@b.test']) expect(isReservedAddress(address)).toBe(true)
    for (const address of ['a@firm.com.ng', 'a@testing.com', 'local@gmail.com']) expect(isReservedAddress(address)).toBe(false)
  })
})

describe('NotaryTrack notifications', () => {
  let tenant: TestTenant
  let notary: TestTenant
  let applicationId: string

  // Emails go out after the response, so give them a moment to be recorded.
  async function emails(event: string, expected: number) {
    for (let i = 0; ; i++) {
      const { data } = await supabaseAdmin.from('notarytrack_audit_log').select('reason')
        .eq('application_id', applicationId).eq('event_type', `email_${event}`)
      if (data!.length >= expected || i === 20) return data!.map((r) => r.reason as string).sort()
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
  }

  beforeAll(async () => {
    tenant = await createTestTenant('NotaryMail')
    await supabaseAdmin.from('subscriptions').insert({ tenant_id: tenant.tenantId, module: 'notarytrack', tier: 'free', is_active: true, price_per_user: 0 })
    notary = await createTestUser(tenant, { role: 'staff' })
    const row = async (table: string, values: Record<string, unknown>) => {
      const { data, error } = await supabaseAdmin.from(table).insert({ tenant_id: tenant.tenantId, ...values }).select('id').single()
      if (error) throw new Error(error.message)
      return data.id as string
    }
    const service = await row('notarytrack_services', { name: 'Affidavit', category: 'Affidavit', fee: 5000 })
    const profile = await row('notarytrack_notary_profiles', { user_id: notary.userId, registration_number: 'SCN-1', status: 'active' })
    const client = await row('notarytrack_clients', { full_name: 'Ada Client', email: 'ada@example.com' })
    applicationId = await row('notarytrack_applications', {
      reference: 'FTN-2026-0001', client_id: client, service_id: service, notary_id: profile, fee: 5000, status: 'under_review',
    })
    await row('notarytrack_identity_checks', { application_id: applicationId, id_type: 'nin', outcome: 'passed' })
  }, 90000)

  afterAll(async () => {
    await destroyTestTenant(tenant, [notary.userId])
  }, 90000)

  it('emails the client on approval and payment, and records it', async () => {
    const approve = await notary.fetch(`/api/notarytrack/applications/${applicationId}`, { method: 'PATCH', body: JSON.stringify({ status: 'approved' }) })
    expect(approve.status).toBe(200)
    expect(await emails('approved', 1)).toEqual(['to the client (not sent)'])
    const paid = await tenant.fetch(`/api/notarytrack/applications/${applicationId}/payments`, {
      method: 'POST', body: JSON.stringify({ action: 'payment', amount: 5000, method: 'cash' }),
    })
    expect(paid.status).toBe(201)
    expect(await emails('payment_recorded', 1)).toEqual(['to the client (not sent)'])
  })

  it('reminds of tomorrow\'s appointment once', async () => {
    await supabaseAdmin.from('notarytrack_appointments').insert({
      tenant_id: tenant.tenantId, application_id: applicationId, office: 'Head office', status: 'confirmed',
      confirmed_at: new Date(Date.now() + 86400000).toISOString(),
    })
    expect((await sendReminders(Date.now(), tenant.tenantId)).appointments).toBe(1)
    expect(await emails('appointment_reminder', 2)).toEqual(['to the Notary (not sent)', 'to the client (not sent)'])
    expect((await sendReminders(Date.now(), tenant.tenantId)).appointments).toBe(0)
  }, 60000)

  it('keeps the reminder job closed to outsiders', async () => {
    expect((await fetch('http://localhost:3000/api/cron/notarytrack-reminders')).status).toBe(401)
  })
})
