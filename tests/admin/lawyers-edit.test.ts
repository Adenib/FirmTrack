import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, createTestUser, destroyTestTenant, supabaseAdmin, type TestTenant } from '../helpers/test-client'

describe('editing a lawyer', () => {
  let tenant: TestTenant
  let other: TestTenant
  let staff: TestTenant
  let lawyerId: string
  let categoryId: string
  const patch = (who: TestTenant, body: Record<string, unknown>) =>
    who.fetch('/api/admin/lawyers', { method: 'PATCH', body: JSON.stringify(body) })
  const load = async () => {
    const { lawyers } = await (await tenant.fetch('/api/admin/lawyers')).json()
    return lawyers.find((l: { id: string }) => l.id === lawyerId)
  }

  beforeAll(async () => {
    tenant = await createTestTenant('LawyerEdit')
    other = await createTestTenant('LawyerEditOther')
    staff = await createTestUser(tenant, { role: 'staff' })
    const created = await tenant.fetch('/api/admin/lawyers', {
      method: 'POST',
      body: JSON.stringify({
        user_id: tenant.userId, full_name: 'Ada Obi', nickname: 'ADA', initials: 'AO',
        rates: [{ rate_type: 'A', amount: 100 }, { rate_type: 'B', amount: 50 }],
      }),
    })
    lawyerId = (await created.json()).lawyer.id
    const { categories } = await (await tenant.fetch('/api/admin/lawyers')).json()
    categoryId = categories.find((c: { name: string }) => c.name === 'Partner').id
  }, 240000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [staff.userId])
  }, 240000)

  it('changes the details, the category and the status', async () => {
    const res = await patch(tenant, { id: lawyerId, full_name: 'Ada Obi-Eze', nickname: 'adae', initials: 'ae', category_id: categoryId, status: 'inactive' })
    expect(res.status).toBe(200)
    const lawyer = await load()
    expect(lawyer).toMatchObject({ full_name: 'Ada Obi-Eze', nickname: 'ADAE', initials: 'AE', category_id: categoryId, status: 'inactive' })
    expect((await patch(tenant, { id: lawyerId, category_id: null })).status).toBe(200)
    expect((await load()).category_id).toBeNull()
  })

  it('leaves everything else alone when only the status is sent', async () => {
    expect((await patch(tenant, { id: lawyerId, status: 'active' })).status).toBe(200)
    const lawyer = await load()
    expect(lawyer.status).toBe('active')
    expect(lawyer.full_name).toBe('Ada Obi-Eze')
    expect(lawyer.lawyer_rates).toHaveLength(2)
  })

  it('updates, adds and removes rates without leaving duplicates', async () => {
    const res = await patch(tenant, { id: lawyerId, rates: [{ rate_type: 'A', amount: 120 }, { rate_type: 'C', amount: 30 }] })
    expect(res.status).toBe(200)
    const rates = (await load()).lawyer_rates.map((r: { rate_type: string; amount: number }) => [r.rate_type, Number(r.amount)]).sort()
    expect(rates).toEqual([['A', 120], ['C', 30]])
  })

  it('refuses empty names, bad rates, other firms\' categories and non-admins', async () => {
    expect((await patch(tenant, { id: lawyerId, full_name: '  ' })).status).toBe(400)
    expect((await patch(tenant, { id: lawyerId, rates: [{ rate_type: 'Z', amount: 5 }] })).status).toBe(400)
    expect((await patch(tenant, { id: lawyerId, status: 'gone' })).status).toBe(400)
    const { data: foreign } = await supabaseAdmin.from('lawyer_categories').select('id').eq('tenant_id', other.tenantId).limit(1).single()
    expect((await patch(tenant, { id: lawyerId, category_id: foreign!.id })).status).toBe(400)
    expect((await patch(staff, { id: lawyerId, full_name: 'Nope' })).status).toBe(403)
    expect((await patch(other, { id: lawyerId, full_name: 'Nope' })).status).toBe(404)
    expect((await load()).full_name).toBe('Ada Obi-Eze')
  })
})
