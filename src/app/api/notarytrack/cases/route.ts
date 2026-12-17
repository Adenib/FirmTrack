import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { CASE_KINDS, CASE_PRIORITIES, openCase } from '@/lib/notarytrack/cases'

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

// Owners and admins review cases; complaints can be about the staff who would
// otherwise see them.
export async function GET(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const params = new URL(request.url).searchParams
  const status = params.get('status')
  const kind = params.get('kind')

  let query = supabaseAdmin
    .from('notarytrack_cases')
    .select('*, application:notarytrack_applications(reference)')
    .eq('tenant_id', context.tenantId)
    .order('created_at', { ascending: false })
    .limit(500)
  if (status === 'active') query = query.in('status', ['open', 'investigating'])
  else if (status) query = query.eq('status', status)
  if (kind) query = query.eq('kind', kind)

  const [cases, staff] = await Promise.all([
    query,
    supabaseAdmin.from('users').select('id, full_name, email').eq('tenant_id', context.tenantId).neq('is_active', false).order('full_name'),
  ])
  if (cases.error || staff.error) return bad((cases.error || staff.error)!.message, 500)
  return NextResponse.json({ cases: cases.data, staff: staff.data })
}

// Any staff member can log a case: { kind, title, description, category, priority, application_id }.
export async function POST(request: Request) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const body = await request.json()

  if (!CASE_KINDS.includes(body.kind)) return bad('kind must be complaint or exception')
  const title = String(body.title || '').trim()
  if (!title) return bad('Give the case a title')
  const priority = body.priority || 'normal'
  if (!CASE_PRIORITIES.includes(priority)) return bad('Unknown priority')

  let applicationId: string | null = null
  if (body.application_id) {
    const { data: application } = await supabaseAdmin
      .from('notarytrack_applications').select('id').eq('id', body.application_id).eq('tenant_id', context.tenantId).maybeSingle()
    if (!application) return bad('Application not found', 404)
    applicationId = application.id
  }

  const created = await openCase({
    tenantId: context.tenantId, kind: body.kind, title: title.slice(0, 200),
    description: String(body.description || '').trim().slice(0, 5000), category: String(body.category || '').trim().slice(0, 100),
    priority, applicationId, source: 'staff', openedBy: context.userId,
  })
  await logStaffEvent(context, {
    entityType: 'case', entityId: created.id, applicationId: applicationId ?? undefined, eventType: 'case_opened',
    metadata: { reference: created.reference, kind: body.kind },
  })
  return NextResponse.json({ case: created }, { status: 201 })
}
