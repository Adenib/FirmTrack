// The one place that decides whether an application may change status. Pure, so
// the API enforces it and tells the screen which actions to offer.
//
// After approval the status follows the payments and appointments on record
// (see followingStatus). Recording the notarial act and registering it carry
// their own data, so those two steps live in the completion route.

export type ApplicationStatus =
  | 'draft' | 'submitted' | 'under_review' | 'correction_required' | 'approved' | 'paid'
  | 'scheduled' | 'awaiting_notary_action' | 'awaiting_enr' | 'completed' | 'rejected' | 'cancelled'

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  draft: 'Draft', submitted: 'Submitted', under_review: 'Under review', correction_required: 'Correction required',
  approved: 'Approved', paid: 'Paid', scheduled: 'Scheduled', awaiting_notary_action: 'Awaiting Notary',
  awaiting_enr: 'Awaiting ENR', completed: 'Completed', rejected: 'Rejected', cancelled: 'Cancelled',
}

// Details, documents and people can only be changed before the Notary decides.
export const EDITABLE_STATUSES: ApplicationStatus[] = ['draft', 'submitted', 'under_review', 'correction_required']

export type LifecycleFacts = {
  status: ApplicationStatus
  hasOriginalDocument: boolean
  identityPassed: boolean
  hasActiveNotary: boolean
  // The person asking is the active Notary assigned to this application.
  isAssignedNotary: boolean
  canManage: boolean
}

type Move = {
  from: ApplicationStatus[]
  label: string
  needsReason?: boolean
  // Who may do it. Moves without this are open to any staff member.
  allowed?: (f: LifecycleFacts) => boolean
  // Why it can't happen yet, or null.
  blocked?: (f: LifecycleFacts) => string | null
}

const notaryOnly = (f: LifecycleFacts) => f.isAssignedNotary

export const MOVES: Partial<Record<ApplicationStatus, Move>> = {
  submitted: {
    from: ['draft', 'correction_required'],
    label: 'Submit',
    blocked: (f) => (f.hasOriginalDocument ? null : 'Upload the document to be notarised first'),
  },
  under_review: {
    from: ['submitted'],
    label: 'Start review',
    blocked: (f) => (f.hasActiveNotary ? null : 'Assign an active Notary first'),
  },
  approved: {
    from: ['under_review'],
    label: 'Approve',
    allowed: notaryOnly,
    blocked: (f) => (f.identityPassed ? null : 'Every signatory needs a passed identity check'),
  },
  correction_required: { from: ['under_review'], label: 'Request correction', needsReason: true, allowed: notaryOnly },
  rejected: { from: ['under_review'], label: 'Reject', needsReason: true, allowed: notaryOnly },
  cancelled: {
    from: ['draft', 'submitted', 'under_review', 'correction_required', 'approved', 'paid', 'scheduled', 'awaiting_notary_action'],
    label: 'Cancel application',
    needsReason: true,
    allowed: (f) => f.canManage,
  },
}

// Returns why the move is refused, or null if it is allowed.
export function moveError(facts: LifecycleFacts, to: ApplicationStatus, reason?: string): string | null {
  const move = MOVES[to]
  if (!move || !move.from.includes(facts.status)) {
    return `An application that is ${STATUS_LABELS[facts.status].toLowerCase()} cannot be moved to ${STATUS_LABELS[to]?.toLowerCase() ?? to}`
  }
  if (move.allowed && !move.allowed(facts)) {
    return to === 'cancelled' ? 'Only an owner or admin can cancel' : 'Only the assigned Notary can do this'
  }
  const blocked = move.blocked?.(facts)
  if (blocked) return blocked
  if (move.needsReason && !reason?.trim()) return 'Give a reason'
  return null
}

// The moves this person could make now, including ones waiting on something.
export function availableActions(facts: LifecycleFacts) {
  return (Object.entries(MOVES) as [ApplicationStatus, Move][])
    .filter(([, m]) => m.from.includes(facts.status) && (!m.allowed || m.allowed(facts)))
    .map(([to, m]) => ({ to, label: m.label, needsReason: !!m.needsReason, blocked: m.blocked?.(facts) ?? null }))
}

type Check = { signatory_id: string | null; outcome: string; checked_at: string }

// Each signatory needs their latest check to have passed. With no signatories
// listed, the applicant is the one signing (checks with no signatory_id).
export function identityPassed(signatories: { id: string; role: string }[], checks: Check[]): boolean {
  const latestPassed = (signatoryId: string | null) => {
    const own = checks.filter((c) => c.signatory_id === signatoryId)
    own.sort((a, b) => Date.parse(b.checked_at) - Date.parse(a.checked_at))
    return own[0]?.outcome === 'passed'
  }
  const signing = signatories.filter((s) => s.role === 'signatory')
  return signing.length ? signing.every((s) => latestPassed(s.id)) : latestPassed(null)
}

// The statuses nobody chooses by hand: they follow what has been recorded.
export const FOLLOWING_STATUSES: ApplicationStatus[] = ['approved', 'paid', 'scheduled', 'awaiting_notary_action']

export function followingStatus(covered: boolean, appointments: { status: string }[]): ApplicationStatus {
  if (!covered) return 'approved'
  if (appointments.some((a) => a.status === 'attended')) return 'awaiting_notary_action'
  return appointments.some((a) => a.status === 'confirmed') ? 'scheduled' : 'paid'
}
