import { describe, it, expect } from 'vitest'

const APP_URL = 'http://localhost:3000'
const get = (p: string) => fetch(`${APP_URL}${p}`, { redirect: 'manual' })

describe('signed-out vendor portal routing', () => {
  it('serves the vendor sign-in page', async () => {
    expect((await get('/vendor-portal/login')).status).toBe(200)
  })

  it('sends other vendor portal pages to the vendor sign-in page', async () => {
    const res = await get('/vendor-portal/dashboard')
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toContain('/vendor-portal/login')
  })
})
