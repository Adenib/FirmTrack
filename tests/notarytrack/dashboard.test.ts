import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'
import { lagosDay, summarize, type DashboardInput } from '@/lib/notarytrack/dashboard'

const application = (id: string, extra: Partial<DashboardInput['applications'][number]>): DashboardInput['applications'][number] => ({
  id, reference: id, status: 'draft', fee: 100, currency: 'NGN', fee_waived_reason: null, notary_id: null,
  submitted_at: null, completed_at: null, client: null, service: { category: 'Affidavit' }, ...extra,
})
const empty: DashboardInput = { applications: [], payments: [], appointments: [], signatories: [], checks: [], acts: [], notaries: [] }
const period = { from: '2026-03-01', to: '2026-03-31', today: '2026-03-15', myNotaryId: 'n1' }

describe('dashboard sums', () => {
  it('counts the period by the Lagos day, and nets reversals', () => {
    const result = summarize({
      ...empty,
      applications: [
        application('a', { status: 'completed', submitted_at: '2026-02-28T23:30:00Z', completed_at: '2026-03-03T23:30:00Z' }),
        application('b', { status: 'approved', submitted_at: '2026-04-01T10:00:00Z' }),
      ],
      payments: [
        { application_id: 'a', amount: 100, currency: 'NGN', received_on: '2026-03-02' },
        { application_id: 'b', amount: 60, currency: 'NGN', received_on: '2026-03-05' },
        { application_id: 'b', amount: -60, currency: 'NGN', received_on: '2026-03-06' },
      ],
    }, period)
    expect(result.period).toMatchObject({ received: 1, completed: 1, averageDays: 3, money: { NGN: 100 } })
    expect(result.outstanding).toEqual({ NGN: 100 })
  })

  it('lists what waits on the Notary asking, and expiring appointments', () => {
    const result = summarize({
      ...empty,
      applications: [
        application('a', { status: 'under_review', notary_id: 'n1' }),
        application('b', { status: 'under_review', notary_id: 'n2' }),
        application('c', { status: 'scheduled', notary_id: 'n1' }),
      ],
      checks: [{ application_id: 'b', signatory_id: null, outcome: 'passed', checked_at: '2026-03-01' }],
      appointments: [{ id: 'p', application_id: 'c', status: 'confirmed', confirmed_at: '2026-03-15T09:00:00Z' }],
      notaries: [{ id: 'n1', name: 'Ngozi', status: 'active', expires_on: '2026-04-01' }],
    }, period)
    expect(result.mine).toEqual({ toDecide: 1, identityPending: 1, toPerform: 0, toRegister: 0, today: 1 })
    expect(result.identityPending).toBe(1)
    expect(result.expiring).toEqual([{ name: 'Ngozi', expires_on: '2026-04-01', expired: false }])
  })
})

describe('NotaryTrack dashboard route', () => {
  let tenant: TestTenant
  let other: TestTenant
  let notary: TestTenant

  beforeAll(async () => {
    tenant = await createTestTenant('NotaryDash')
    other = await createTestTenant('NotaryDashOther')
    for (const t of [tenant, other]) {
      await supabaseAdmin.from('subscriptions').insert({ tenant_id: t.tenantId, module: 'notarytrack', tier: 'free', is_active: true, price_per_user: 0 })
    }
    notary = await createTestUser(tenant, { role: 'staff' })
    const row = async (table: string, values: Record<string, unknown>) => {
      const { data, error } = await supabaseAdmin.from(table).insert({ tenant_id: tenant.tenantId, ...values }).select('id').single()
      if (error) throw new Error(error.message)
      return data.id as string
    }
    const service = await row('notarytrack_services', { name: 'Affidavit', category: 'Affidavit', fee: 5000 })
    const profile = await row('notarytrack_notary_profiles', { user_id: notary.userId, registration_number: 'SCN-1', status: 'active' })
    const client = await row('notarytrack_clients', { full_name: 'Ada Client', email: 'ada@example.com' })
    const application = await row('notarytrack_applications', {
      reference: 'FTN-2026-0001', client_id: client, service_id: service, notary_id: profile, fee: 5000,
      status: 'under_review', submitted_at: new Date().toISOString(),
    })
    await row('notarytrack_payments', { application_id: application, amount: 2000, method: 'cash', received_on: lagosDay(Date.now()) })
  }, 90000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [notary.userId])
  }, 90000)

  it('shows each firm only its own figures, with a personal queue for the Notary', async () => {
    const mine = await (await notary.fetch('/api/notarytrack/dashboard')).json()
    expect(mine.mine.toDecide).toBe(1)
    expect(mine.period).toMatchObject({ received: 1, money: { NGN: 2000 } })
    expect((await (await tenant.fetch('/api/notarytrack/dashboard')).json()).mine).toBeNull()

    const theirs = await (await other.fetch('/api/notarytrack/dashboard')).json()
    expect(theirs.counts).toEqual({})
    expect(theirs.period).toMatchObject({ received: 0, money: {} })
    expect((await tenant.fetch('/api/notarytrack/dashboard?from=2026-02-01&to=2026-01-01')).status).toBe(400)
  })
})
