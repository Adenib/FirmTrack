import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, destroyTestTenant, type TestTenant } from '../helpers/test-client'

describe('default lawyer categories', () => {
  let tenant: TestTenant

  beforeAll(async () => {
    tenant = await createTestTenant('LawyerCats')
  }, 90000)

  afterAll(async () => {
    await destroyTestTenant(tenant)
  }, 90000)

  it('gives a new firm the standard categories, most senior first', async () => {
    const { categories } = await (await tenant.fetch('/api/admin/lawyers')).json()
    expect(categories.map((c: { name: string }) => c.name)).toEqual([
      'Senior Partner', 'Partner', 'Associate', 'Junior Associate', 'Paralegal', 'Time Keeper',
    ])
  })
})
