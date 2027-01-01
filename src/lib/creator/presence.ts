import { canAccessCreatorPage } from '@/lib/creator-permissions'

// Someone counts as online if the Creator Console pinged within this window.
// The console pings every minute, so this tolerates one missed ping.
export const ONLINE_WINDOW_MS = 2.5 * 60 * 1000

export function isOnline(lastSeenAt: string | null | undefined, now = Date.now()): boolean {
  if (!lastSeenAt) return false
  const t = new Date(lastSeenAt).getTime()
  return Number.isFinite(t) && now - t <= ONLINE_WINDOW_MS
}

// Is a team member online who can answer this kind of chat?
export function chatAvailable(
  kind: 'support' | 'sales',
  staff: { role: string; status: string | null; last_seen_at: string | null }[],
  now = Date.now()
): boolean {
  return staff.some(
    (s) => s.status !== 'inactive' && canAccessCreatorPage(s.role, kind) && isOnline(s.last_seen_at, now)
  )
}
