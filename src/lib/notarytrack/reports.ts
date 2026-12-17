// The reports' sums. Pure: the route fetches one firm's rows and this counts them.
import { lagosDay } from './dashboard'
import { balanceDue } from './payments'

type Money = Record<string, number> // by currency

export type ReportApplication = {
  id: string; reference: string; status: string; fee: number; currency: string; fee_waived_reason: string | null
  notary_id: string | null; created_at: string; submitted_at: string | null; completed_at: string | null
  client: { full_name: string } | null; service: { name: string } | null
}
export type ReportInput = {
  applications: ReportApplication[]
  payments: { application_id: string; amount: number }[]
  notaries: { id: string; name: string }[]
}

export const opened = (a: Pick<ReportApplication, 'submitted_at' | 'created_at'>) => a.submitted_at || a.created_at

const round = (n: number) => Math.round(n * 100) / 100
function add(total: Money, currency: string, amount: number) {
  total[currency] = round((total[currency] || 0) + amount)
}

const average = (spans: number[]) => (spans.length ? Math.round((spans.reduce((a, b) => a + b, 0) / spans.length) * 10) / 10 : null)
const turnaround = (rows: ReportApplication[]) =>
  average(rows.filter((r) => r.submitted_at && r.completed_at).map((r) => (Date.parse(r.completed_at!) - Date.parse(r.submitted_at!)) / 86400000))

export function buildReport(input: ReportInput) {
  const names = new Map(input.notaries.map((n) => [n.id, n.name]))
  const paidBy = new Map<string, number>()
  for (const p of input.payments) paidBy.set(p.application_id, round((paidBy.get(p.application_id) || 0) + Number(p.amount)))

  const rows = input.applications.map((a) => {
    const paid = paidBy.get(a.id) || 0
    const waived = !!a.fee_waived_reason
    const notary = a.notary_id ? names.get(a.notary_id) || 'Former Notary' : 'Not assigned'
    return { ...a, notary, paid, balance: balanceDue(a.fee, input.payments.filter((p) => p.application_id === a.id), waived), waived }
  })

  const billed: Money = {}
  const collected: Money = {}
  const outstanding: Money = {}
  const byStatus: Record<string, number> = {}
  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1
    if (!r.waived && r.status !== 'draft' && r.status !== 'rejected' && r.status !== 'cancelled') add(billed, r.currency, Number(r.fee))
    add(collected, r.currency, r.paid)
    if (r.status === 'approved') add(outstanding, r.currency, r.balance)
  }

  const group = (key: (r: (typeof rows)[number]) => string) => {
    const map = new Map<string, typeof rows>()
    for (const r of rows) map.set(key(r), [...(map.get(key(r)) || []), r])
    return map
  }
  const summary = (label: string, list: typeof rows) => {
    const money: Money = {}
    for (const r of list) add(money, r.currency, r.paid)
    return {
      label, applications: list.length, completed: list.filter((r) => r.status === 'completed').length,
      collected: money, averageDays: turnaround(list),
    }
  }

  return {
    totals: {
      applications: rows.length,
      completed: byStatus.completed || 0,
      closedUnfinished: (byStatus.rejected || 0) + (byStatus.cancelled || 0),
      averageDays: turnaround(rows),
      billed, collected, outstanding,
    },
    byStatus,
    byService: [...group((r) => r.service?.name || 'Unknown')].map(([label, list]) => summary(label, list)).sort((a, b) => b.applications - a.applications),
    byNotary: [...group((r) => r.notary)]
      .map(([label, list]) => summary(label, list)).sort((a, b) => b.applications - a.applications),
    byMonth: [...group((r) => lagosDay(opened(r)).slice(0, 7))]
      .map(([label, list]) => summary(label, list)).sort((a, b) => a.label.localeCompare(b.label)),
    rows,
  }
}

// One cell of a CSV. Leading = + - @ would be run as a formula by a
// spreadsheet, so those are defused.
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function reportCsv(report: ReturnType<typeof buildReport>): string {
  const header = ['Reference', 'Client', 'Service', 'Notary', 'Status', 'Opened', 'Completed', 'Fee', 'Currency', 'Paid', 'Balance', 'Fee waived']
  const lines = [header.map(csvCell).join(',')]
  for (const r of report.rows) {
    lines.push([
      r.reference, r.client?.full_name, r.service?.name, r.notary,
      r.status, lagosDay(opened(r)), r.completed_at ? lagosDay(r.completed_at) : '', r.fee, r.currency, r.paid, r.balance, r.waived ? 'Yes' : 'No',
    ].map(csvCell).join(','))
  }
  return lines.join('\r\n') + '\r\n'
}
