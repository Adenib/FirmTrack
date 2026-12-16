// The dashboard's sums. Pure: the route fetches one firm's rows and this counts them.
import { identityPassed, type ApplicationStatus } from './lifecycle'
import { balanceDue } from './payments'

type Money = Record<string, number> // by currency

export type DashboardInput = {
  applications: {
    id: string; reference: string; status: ApplicationStatus; fee: number; currency: string; fee_waived_reason: string | null
    notary_id: string | null; submitted_at: string | null; completed_at: string | null
    client: { full_name: string } | null; service: { category: string } | null
  }[]
  payments: { application_id: string; amount: number; currency: string; received_on: string }[]
  appointments: { id: string; application_id: string; status: string; confirmed_at: string | null }[]
  signatories: { id: string; application_id: string; role: string }[]
  checks: { application_id: string; signatory_id: string | null; outcome: string; checked_at: string }[]
  acts: { notary_id: string; performed_at: string }[]
  notaries: { id: string; name: string; status: string; expires_on: string | null }[]
}

// The firm's calendar day (Nigeria is UTC+1 all year).
export const lagosDay = (at: string | number | Date) => new Date(new Date(at).getTime() + 3600000).toISOString().slice(0, 10)
const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)

function add(total: Money, currency: string, amount: number) {
  total[currency] = Math.round(((total[currency] || 0) + Number(amount)) * 100) / 100
}

function averageDays(rows: { submitted_at: string | null; completed_at: string | null }[]) {
  const spans = rows
    .filter((r) => r.submitted_at && r.completed_at)
    .map((r) => (Date.parse(r.completed_at!) - Date.parse(r.submitted_at!)) / 86400000)
  return spans.length ? Math.round((spans.reduce((a, b) => a + b, 0) / spans.length) * 10) / 10 : null
}

export function summarize(
  input: DashboardInput,
  { from, to, today, myNotaryId }: { from: string; to: string; today: string; myNotaryId: string | null }
) {
  const { applications, payments, appointments } = input
  const within = (at: string | null) => !!at && lagosDay(at) >= from && lagosDay(at) <= to
  const byId = new Map(applications.map((a) => [a.id, a]))

  const counts: Partial<Record<ApplicationStatus, number>> = {}
  for (const a of applications) counts[a.status] = (counts[a.status] || 0) + 1

  const outstanding: Money = {}
  for (const a of applications.filter((a) => a.status === 'approved')) {
    add(outstanding, a.currency, balanceDue(a.fee, payments.filter((p) => p.application_id === a.id), !!a.fee_waived_reason))
  }

  const needsIdentity = (a: DashboardInput['applications'][number]) =>
    (a.status === 'submitted' || a.status === 'under_review') && !identityPassed(
      input.signatories.filter((s) => s.application_id === a.id),
      input.checks.filter((c) => c.application_id === a.id)
    )

  const upcoming = appointments
    .filter((p) => p.status === 'confirmed' && p.confirmed_at && lagosDay(p.confirmed_at) >= today && lagosDay(p.confirmed_at) <= addDays(today, 7))
    .sort((a, b) => Date.parse(a.confirmed_at!) - Date.parse(b.confirmed_at!))
    .map((p) => {
      const a = byId.get(p.application_id)
      return {
        id: p.id, application_id: p.application_id, confirmed_at: p.confirmed_at!, today: lagosDay(p.confirmed_at!) === today,
        reference: a?.reference || '', client: a?.client?.full_name || '', mine: !!myNotaryId && a?.notary_id === myNotaryId,
      }
    })

  // What is waiting on the person asking, if they are a Notary.
  const own = applications.filter((a) => a.notary_id === myNotaryId)
  const mine = myNotaryId
    ? {
        toDecide: own.filter((a) => a.status === 'under_review').length,
        identityPending: own.filter(needsIdentity).length,
        toPerform: own.filter((a) => a.status === 'awaiting_notary_action').length,
        toRegister: own.filter((a) => a.status === 'awaiting_enr').length,
        today: upcoming.filter((p) => p.today && p.mine).length,
      }
    : null

  const received = applications.filter((a) => within(a.submitted_at))
  const completed = applications.filter((a) => within(a.completed_at))
  const inPeriod = payments.filter((p) => p.received_on >= from && p.received_on <= to)
  const money: Money = {}
  for (const p of inPeriod) add(money, p.currency, p.amount)

  const categories = new Map<string, { received: number; completed: number; money: Money }>()
  const category = (applicationId: string) => {
    const name = byId.get(applicationId)?.service?.category || 'Other'
    if (!categories.has(name)) categories.set(name, { received: 0, completed: 0, money: {} })
    return categories.get(name)!
  }
  for (const a of received) category(a.id).received++
  for (const a of completed) category(a.id).completed++
  for (const p of inPeriod) add(category(p.application_id).money, p.currency, p.amount)

  return {
    counts,
    // Shown on the Under review tile, so it counts only those.
    identityPending: applications.filter((a) => a.status === 'under_review' && needsIdentity(a)).length,
    unassigned: applications.filter((a) => a.status === 'submitted' && !a.notary_id).length,
    requestedTimes: appointments.filter((p) => p.status === 'requested').length,
    outstanding,
    upcoming,
    mine,
    expiring: input.notaries
      .filter((n) => n.status === 'active' && n.expires_on && n.expires_on <= addDays(today, 30))
      .map((n) => ({ name: n.name, expires_on: n.expires_on!, expired: n.expires_on! < today })),
    period: {
      from, to,
      received: received.length,
      completed: completed.length,
      averageDays: averageDays(completed),
      money,
      byCategory: [...categories].map(([name, row]) => ({ name, ...row })).sort((a, b) => b.received - a.received),
      byNotary: input.notaries
        .map((n) => ({
          name: n.name,
          acts: input.acts.filter((x) => x.notary_id === n.id && within(x.performed_at)).length,
          toDecide: applications.filter((a) => a.notary_id === n.id && a.status === 'under_review').length,
          averageDays: averageDays(completed.filter((a) => a.notary_id === n.id)),
        }))
        .filter((n) => n.acts || n.toDecide || n.averageDays !== null),
    },
  }
}

export type Dashboard = ReturnType<typeof summarize>
