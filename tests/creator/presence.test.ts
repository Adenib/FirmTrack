import { describe, it, expect } from 'vitest'
import { isOnline, chatAvailable, ONLINE_WINDOW_MS } from '@/lib/creator/presence'

const now = Date.parse('2027-01-01T12:00:00Z')
const ago = (ms: number) => new Date(now - ms).toISOString()

describe('platform staff presence', () => {
  it('counts a recent ping as online and an old or missing one as not', () => {
    expect(isOnline(ago(30_000), now)).toBe(true)
    expect(isOnline(ago(ONLINE_WINDOW_MS + 1000), now)).toBe(false)
    expect(isOnline(null, now)).toBe(false)
  })

  it('is available for support only when a console user who can answer support is online', () => {
    const recent = ago(10_000)
    expect(chatAvailable('support', [{ role: 'admin', status: 'active', last_seen_at: recent }], now)).toBe(true)
    // Accounts and developers cannot answer support chats
    expect(chatAvailable('support', [{ role: 'developer', status: 'active', last_seen_at: recent }], now)).toBe(false)
    expect(chatAvailable('support', [{ role: 'accounts', status: 'active', last_seen_at: recent }], now)).toBe(false)
  })

  it('is available for sales for the sales cadre as well as admins', () => {
    const recent = ago(10_000)
    expect(chatAvailable('sales', [{ role: 'sales', status: 'active', last_seen_at: recent }], now)).toBe(true)
    expect(chatAvailable('sales', [{ role: 'developer', status: 'active', last_seen_at: recent }], now)).toBe(false)
  })

  it('ignores deactivated staff and stale pings', () => {
    expect(chatAvailable('sales', [{ role: 'admin', status: 'inactive', last_seen_at: ago(1000) }], now)).toBe(false)
    expect(chatAvailable('sales', [{ role: 'admin', status: 'active', last_seen_at: ago(10 * 60_000) }], now)).toBe(false)
  })
})
