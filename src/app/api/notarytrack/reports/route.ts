import { NextResponse } from 'next/server'
import { getStaffContext, supabaseAdmin } from '@/lib/notarytrack/context'
import { buildReport, reportCsv, type ReportApplication } from '@/lib/notarytrack/reports'

const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const LIMIT = 10000

// ?from=YYYY-MM-DD&to=YYYY-MM-DD[&format=csv]. Applications opened in the
// period (the day they were submitted, or created if never submitted).
export async function GET(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const params = new URL(request.url).searchParams
  const today = new Date(Date.now() + 3600000).toISOString().slice(0, 10)
  const to = isDay(params.get('to')) ? params.get('to')! : today
  const from = isDay(params.get('from')) ? params.get('from')! : new Date(Date.parse(to) - 89 * 86400000).toISOString().slice(0, 10)
  if (from > to) return NextResponse.json({ error: 'The start date is after the end date' }, { status: 400 })

  // Lagos days run from 23:00 UTC the day before.
  const start = new Date(Date.parse(from) - 3600000).toISOString()
  const end = new Date(Date.parse(to) + 86400000 - 3600000).toISOString()

  const [applications, notaries, staff] = await Promise.all([
    supabaseAdmin
      .from('notarytrack_applications')
      .select('id, reference, status, fee, currency, fee_waived_reason, notary_id, created_at, submitted_at, completed_at, client:notarytrack_clients(full_name), service:notarytrack_services(name)')
      .eq('tenant_id', context.tenantId)
      .or(`and(submitted_at.gte.${start},submitted_at.lt.${end}),and(submitted_at.is.null,created_at.gte.${start},created_at.lt.${end})`)
      .order('created_at')
      .limit(LIMIT),
    supabaseAdmin.from('notarytrack_notary_profiles').select('id, user_id').eq('tenant_id', context.tenantId),
    supabaseAdmin.from('users').select('id, full_name, email').eq('tenant_id', context.tenantId),
  ])
  if (applications.error || notaries.error || staff.error) {
    return NextResponse.json({ error: (applications.error || notaries.error || staff.error)!.message }, { status: 500 })
  }

  const ids = applications.data.map((a) => a.id)
  const payments: { application_id: string; amount: number }[] = []
  // In batches so the request line stays short.
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabaseAdmin
      .from('notarytrack_payments').select('application_id, amount').eq('tenant_id', context.tenantId).in('application_id', ids.slice(i, i + 200))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    payments.push(...data)
  }

  const names = new Map(staff.data.map((u) => [u.id, u.full_name || u.email]))
  const report = buildReport({
    applications: applications.data as unknown as ReportApplication[],
    payments,
    notaries: notaries.data.map((n) => ({ id: n.id, name: names.get(n.user_id) || 'Unknown' })),
  })

  if (params.get('format') === 'csv') {
    return new NextResponse(reportCsv(report), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="notarytrack-report-${from}-to-${to}.csv"`,
      },
    })
  }
  const { rows, ...summary } = report
  return NextResponse.json({ from, to, truncated: applications.data.length >= LIMIT, ...summary })
}
