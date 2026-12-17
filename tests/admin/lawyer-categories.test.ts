import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, createTestUser, destroyTestTenant, type TestTenant } from '../helpers/test-client'

describe('default lawyer categories', () => {
  let tenant: TestTenant
  let other: TestTenant
  let staff: TestTenant
  const list = async (who = tenant) => (await (await who.fetch('/api/admin/lawyers')).json()).categories as
    { id: string; name: string; default_rate_ngn: number | null }[]
  const setRate = (who: TestTenant, id: string, default_rate_ngn: unknown) =>
    who.fetch('/api/admin/lawyer-categories', { method: 'PATCH', body: JSON.stringify({ id, default_rate_ngn }) })

  beforeAll(async () => {
    tenant = await createTestTenant('LawyerCats')
    other = await createTestTenant('LawyerCatsOther')
    staff = await createTestUser(tenant, { role: 'staff' })
  }, 240000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant, [staff.userId])
  }, 240000)

  it('gives a new firm the standard categories, most senior first, with default rates', async () => {
    const categories = await list()
    expect(categories.map((c) => [c.name, Number(c.default_rate_ngn)])).toEqual([
      ['Senior Partner', 600000], ['Partner', 500000], ['Senior Associate', 400000], ['Associate', 300000],
      ['Junior Associate', 250000], ['Paralegal', 100000], ['Time Keeper', 100000],
    ])
  })

  it('lets an owner change or clear a default rate, and nobody else', async () => {
    const [seniorPartner, partner] = await list()
    expect((await setRate(tenant, seniorPartner.id, 650000)).status).toBe(200)
    expect(Number((await list())[0].default_rate_ngn)).toBe(650000)
    expect((await setRate(tenant, seniorPartner.id, null)).status).toBe(200)
    expect((await list())[0].default_rate_ngn).toBeNull()

    expect((await setRate(tenant, partner.id, -5)).status).toBe(400)
    expect((await setRate(tenant, partner.id, 'lots')).status).toBe(400)
    expect((await setRate(staff, partner.id, 1)).status).toBe(403)
    expect((await setRate(other, partner.id, 1)).status).toBe(404)
    expect(Number((await list())[1].default_rate_ngn)).toBe(500000)
  })
})
