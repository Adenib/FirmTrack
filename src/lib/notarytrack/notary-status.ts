export type NotaryStatus = 'pending' | 'verified' | 'active' | 'suspended' | 'revoked' | 'expired'

// Which status a Notary profile may move to next. FirmTrack does not confer
// Notary status; these record what the firm has checked.
export const NOTARY_TRANSITIONS: Record<NotaryStatus, NotaryStatus[]> = {
  pending: ['verified', 'revoked'],
  verified: ['active', 'revoked'],
  active: ['suspended', 'expired', 'revoked'],
  suspended: ['active', 'revoked'],
  expired: ['verified', 'revoked'],
  revoked: [],
}

// Returns why the move is not allowed, or null if it is.
export function notaryTransitionError(
  profile: { status: NotaryStatus; evidence_path: string | null; expires_on: string | null },
  next: NotaryStatus,
  today = new Date().toISOString().slice(0, 10)
): string | null {
  if (!NOTARY_TRANSITIONS[profile.status]?.includes(next)) {
    return `A ${profile.status} Notary cannot be marked ${next}`
  }
  if (next === 'verified' && !profile.evidence_path) return 'Upload evidence of appointment before verifying'
  if ((next === 'verified' || next === 'active') && profile.expires_on && profile.expires_on < today) {
    return 'The expiry date has passed. Update it first'
  }
  return null
}
