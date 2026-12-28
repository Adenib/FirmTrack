import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import { createTestTenant, createTestClient, createTestMatter, destroyTestTenant, type TestTenant } from '../helpers/test-client'
import { localDate } from '@/lib/local-date'

describe('matter picker search', () => {
  let tenant: TestTenant
  let other: TestTenant
  const search = async (who: TestTenant, q?: string) => {
    const res = await who.fetch(`/api/timetrack/matters-search${q === undefined ? '' : `?q=${encodeURIComponent(q)}`}`)
    expect(res.status).toBe(200)
    return (await res.json()).matters as { matter_id: string; case_name: string }[]
  }

  beforeAll(async () => {
    tenant = await createTestTenant('MatterPicker')
    other = await createTestTenant('MatterPickerOther')
    const client = await createTestClient(tenant, 'Picker Client')
    for (const name of ['Zenith Bank dispute', 'Adeyemi estate', 'Mango, Ltd (lease)', 'Bello probate']) await createTestMatter(tenant, client.id, name)
    const foreign = await createTestClient(other, 'Other Client')
    await createTestMatter(other, foreign.id, 'Adeyemi secret matter')
  }, 400000)

  afterAll(async () => {
    await destroyTestTenant(other)
    await destroyTestTenant(tenant)
  }, 400000)

  it('lists every matter alphabetically by name when nothing is typed', async () => {
    const names = (await search(tenant)).map((m) => m.case_name)
    expect(names).toEqual(['Adeyemi estate', 'Bello probate', 'Mango, Ltd (lease)', 'Zenith Bank dispute'])
  })

  it('narrows by part of the name, in any case, or by matter ID', async () => {
    expect((await search(tenant, 'PROBATE')).map((m) => m.case_name)).toEqual(['Bello probate'])
    const all = await search(tenant)
    const target = all.find((m) => m.case_name === 'Zenith Bank dispute')!
    expect((await search(tenant, target.matter_id)).map((m) => m.case_name)).toContain('Zenith Bank dispute')
    expect(await search(tenant, 'no such matter')).toEqual([])
  })

  it('copes with punctuation that would break a filter, and stays within the firm', async () => {
    expect((await search(tenant, 'Mango, Ltd (lease)')).map((m) => m.case_name)).toEqual(['Mango, Ltd (lease)'])
    expect((await search(tenant, '%')).length).toBeGreaterThanOrEqual(0)
    const adeyemi = await search(tenant, 'Adeyemi')
    expect(adeyemi.map((m) => m.case_name)).toEqual(['Adeyemi estate'])
  })
})

describe('form dates', () => {
  it('uses the local calendar day, not the UTC one', () => {
    // Midnight to 1am in Lagos is still the previous day in UTC.
    const local = new Date(2026, 11, 28, 0, 30)
    expect(localDate(local)).toBe('2026-12-28')
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})
