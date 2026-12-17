import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { followingStatus } from '@/lib/notarytrack/lifecycle'
import { balanceDue, withReceiptNumbers } from '@/lib/notarytrack/payments'

describe('payment and appointment rules', () => {
  it('works out the balance without floating point drift', () => {
    expect(balanceDue(0.3, [{ amount: 0.1 }, { amount: 0.2 }], false)).toBe(0)
    expect(balanceDue(5000, [{ amount: 5000 }, { amount: -5000 }], false)).toBe(5000)
    expect(balanceDue(5000, [], true)).toBe(0)
  })

  it('numbers receipts and leaves reversals without one', () => {
    const rows = withReceiptNumbers('FTN-1', [
      { id: 'a', amount: 10, reverses_id: null },
      { id: 'b', amount: -10, reverses_id: 'a' },
      { id: 'c', amount: 10, reverses_id: null },
    ])
    expect(rows.map((r) => [r.receipt_number, r.reversed])).toEqual([['FTN-1-R1', true], [null, false], ['FTN-1-R2', false]])
  })

  it('derives the status from what is on record', () => {
    expect(followingStatus(false, [{ status: 'confirmed' }])).toBe('approved')
    expect(followingStatus(true, [{ status: 'no_show' }])).toBe('paid')
    expect(followingStatus(true, [{ status: 'confirmed' }])).toBe('scheduled')
    expect(followingStatus(true, [{ status: 'attended' }])).toBe('awaiting_notary_action')
  })
})

describe('NotaryTrack payments and appointments', () => {
  let tenant: TestTenant
  let other: TestTenant
  let notary: TestTenant
  let staff: TestTenant
  let applicationId: string
  let paymentId: string
  const tomorrow = new Date(Date.now() + 2 * 86400000).toISOString()
  const earlier = new Date(Date.now() - 3600000).toISOString()

  const send = (who: TestTenant, suffix: string, body: unknown, method = 'POST') =>
    who.fetch(`/api/notarytrack/applications/${applicationId}${suffix}`, { method, body: JSON.stringify(body) })
  const detail = async () => (await tenant.fetch(`/api/notarytrack/applications/${applicationId}`)).json()
  const status = async () => (await detail()).application.status
  const pay = (who: TestTenant, amount: number) => send(who, '/payments', { action: 'payment', amount, method: 'bank_transfer' })
  const book = (confirmed_at: string) => send(staff, '/appointments', { confirmed_at, office: 'Head office' })

  beforeAll(async () => {
    tenant = await createTestTenant('NotaryPay')
    other = await createTestTenant('NotaryPayOther')
    for (const t of [tenant, other]) {
      await supabaseAdmin.from('subscriptions').insert({ tenant_id: t.tenantId, module: 'notarytrack', tier: 'free', is_active: true, price_per_user: 0 })
    }
    notary = await createTestUser(tenant, { role: 'staff' })
    staff = await createTestUser(tenant, { role: 'staff' })
    const row = async (table: string, values: Record<string, unknown>) => {
      const { data, error } = await supabaseAdmin.from(table).insert({ tenant_id: tenant.tenantId, ...values }).select('id').single()
      if (error) throw new Error(error.message)
      return data.id as string
    }
    const service = await row('notarytrack_services', { name: 'Affidavit', category: 'Affidavit', fee: 5000 })
    const profile = await row('notarytrack_notary_profiles', { user_id: notary.userId, registration_number: 'SCN-1', status: 'active' })
    const client = await row('notarytrack_clients', { full_name: 'Ada Client', email: 'ada@example.com' })
    applicationId = await row('notarytrack_applications', {
      reference: 'FTN-2026-0001', client_id: client, service_id: service, notary_id: profile, fee: 5000, status: 'approved',
    })
  }, 90000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [notary.userId, staff.userId])
  }, 90000)

  it('lets only an owner or admin record money, within the balance', async () => {
    expect((await pay(staff, 1000)).status).toBe(403)
    expect((await pay(other, 1000)).status).toBe(404)
    expect((await pay(tenant, 6000)).status).toBe(400)
    expect((await pay(tenant, -1)).status).toBe(400)
    expect((await book(tomorrow)).status).toBe(400)
  })

  it('becomes paid only when the whole fee is in', async () => {
    const first = await pay(tenant, 2000)
    expect(first.status).toBe(201)
    paymentId = (await first.json()).payment.id
    expect(await status()).toBe('approved')
    expect((await pay(tenant, 3000)).status).toBe(201)
    expect(await status()).toBe('paid')
  })

  it('books, reschedules and records a no-show', async () => {
    expect((await book(tomorrow)).status).toBe(201)
    expect(await status()).toBe('scheduled')
    const { appointment } = await (await book(earlier)).json()
    const booked = (await detail()).appointments.filter((a: { status: string }) => a.status === 'confirmed')
    expect(booked).toHaveLength(1)
    expect((await send(staff, '/appointments', { appointment_id: appointment.id, status: 'no_show' }, 'PATCH')).status).toBe(200)
    expect(await status()).toBe('paid')
  })

  it('goes back to approved when a payment is reversed, once only', async () => {
    const { appointment } = await (await book(earlier)).json()
    const reversal = { action: 'reversal', payment_id: paymentId, reason: 'Transfer bounced' }
    expect((await send(tenant, '/payments', { ...reversal, reason: '' })).status).toBe(400)
    expect((await send(tenant, '/payments', reversal)).status).toBe(201)
    expect((await send(tenant, '/payments', reversal)).status).toBe(409)
    expect(await status()).toBe('approved')
    expect((await send(staff, '/appointments', { appointment_id: appointment.id, status: 'attended' }, 'PATCH')).status).toBe(400)

    expect((await pay(tenant, 2000)).status).toBe(201)
    expect(await status()).toBe('scheduled')
    expect((await send(staff, '/appointments', { appointment_id: appointment.id, status: 'attended' }, 'PATCH')).status).toBe(200)
    expect(await status()).toBe('awaiting_notary_action')
  })

  it('lists them for this firm only', async () => {
    expect((await (await staff.fetch('/api/notarytrack/payments')).json()).payments).toHaveLength(4)
    expect((await (await other.fetch('/api/notarytrack/payments')).json()).payments).toHaveLength(0)
    expect((await (await other.fetch('/api/notarytrack/appointments')).json()).appointments).toHaveLength(0)
  })

  it('accepts a waiver with a reason instead of payment', async () => {
    const { data: first } = await supabaseAdmin.from('notarytrack_applications').select('*').eq('id', applicationId).single()
    const { data: second } = await supabaseAdmin.from('notarytrack_applications').insert({
      tenant_id: tenant.tenantId, reference: 'FTN-2026-0002', client_id: first!.client_id, service_id: first!.service_id,
      notary_id: first!.notary_id, fee: 5000, status: 'approved',
    }).select('id').single()
    applicationId = second!.id

    expect((await send(staff, '/payments', { action: 'waiver', reason: 'Pro bono' })).status).toBe(403)
    expect((await send(tenant, '/payments', { action: 'waiver' })).status).toBe(400)
    expect((await send(tenant, '/payments', { action: 'waiver', reason: 'Pro bono' })).status).toBe(200)
    expect(await status()).toBe('paid')
    expect((await detail()).balance).toBe(0)

    expect((await book(tomorrow)).status).toBe(201)

    // The same Notary, another application.
    const booked = applicationId
    const { data: third } = await supabaseAdmin.from('notarytrack_applications').insert({
      tenant_id: tenant.tenantId, reference: 'FTN-2026-0003', client_id: first!.client_id, service_id: first!.service_id,
      notary_id: first!.notary_id, fee: 0, status: 'paid', fee_waived_reason: 'Pro bono',
    }).select('id').single()
    applicationId = third!.id
    const minutes = (n: number) => new Date(Date.parse(tomorrow) + n * 60_000).toISOString()
    const clash = await book(minutes(20))
    expect(clash.status).toBe(409)
    expect((await clash.json()).error).toContain('FTN-2026-0002')
    expect((await book(minutes(30))).status).toBe(201)
    applicationId = booked

    expect((await send(tenant, '', { status: 'cancelled', reason: 'Client withdrew' }, 'PATCH')).status).toBe(200)
    expect((await detail()).appointments.map((a: { status: string }) => a.status)).toEqual(['cancelled'])
  })
})
