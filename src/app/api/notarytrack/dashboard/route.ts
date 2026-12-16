import { NextResponse } from 'next/server'
import { getStaffContext, supabaseAdmin } from '@/lib/notarytrack/context'
import { lagosDay, summarize, type DashboardInput } from '@/lib/notarytrack/dashboard'

const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

// Supabase returns at most 1000 rows a request; a report must not stop there.
async function readAll(tenantId: string, table: string, columns: string) {
  const rows: unknown[] = []
  for (;;) {
    const { data, error } = await supabaseAdmin
      .from(table).select(columns).eq('tenant_id', tenantId).order('id').range(rows.length, rows.length + 999)
    if (error) throw new Error(error.message)
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

export async function GET(request: Request) {
  const { context, response } = await getStaffContext()
  if (response) return response

  const query = new URL(request.url).searchParams
  const today = lagosDay(Date.now())
  const to = isDate(query.get('to')) ? query.get('to')! : today
  const from = isDate(query.get('from')) ? query.get('from')! : `${to.slice(0, 7)}-01`
  if (from > to) return NextResponse.json({ error: 'The start date is after the end date' }, { status: 400 })

  const read = (table: string, columns: string) => readAll(context.tenantId, `notarytrack_${table}`, columns)
  const [applications, payments, appointments, signatories, checks, acts, profiles, users] = await Promise.all([
    read('applications', 'id, reference, status, fee, currency, fee_waived_reason, notary_id, submitted_at, completed_at, client:notarytrack_clients(full_name), service:notarytrack_services(category)'),
    read('payments', 'id, application_id, amount, currency, received_on'),
    read('appointments', 'id, application_id, status, confirmed_at'),
    read('signatories', 'id, application_id, role'),
    read('identity_checks', 'id, application_id, signatory_id, outcome, checked_at'),
    read('notarial_acts', 'id, notary_id, performed_at'),
    read('notary_profiles', 'id, user_id, status, expires_on'),
    readAll(context.tenantId, 'users', 'id, full_name, email'),
  ])
  const nameOf = new Map((users as { id: string; full_name: string | null; email: string }[]).map((u) => [u.id, u.full_name || u.email]))
  const notaries = (profiles as { id: string; user_id: string; status: string; expires_on: string | null }[])
    .map((n) => ({ ...n, name: nameOf.get(n.user_id) || 'Unknown' }))

  const input = { applications, payments, appointments, signatories, checks, acts, notaries } as DashboardInput
  const myNotaryId = notaries.find((n) => n.user_id === context.userId && n.status === 'active')?.id || null
  return NextResponse.json(summarize(input, { from, to, today, myNotaryId }))
}
