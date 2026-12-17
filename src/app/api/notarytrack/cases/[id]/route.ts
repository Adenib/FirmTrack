import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { CASE_PRIORITIES, CASE_STATUSES, CLOSED } from '@/lib/notarytrack/cases'

type Params = { params: Promise<{ id: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

async function findCase(tenantId: string, id: string) {
  const { data } = await supabaseAdmin
    .from('notarytrack_cases')
    .select('*, application:notarytrack_applications(id, reference)')
    .eq('id', id)
    .eq('tenant_id', tenantId)
    .maybeSingle()
  return data
}

export async function GET(_request: Request, { params }: Params) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const found = await findCase(context.tenantId, (await params).id)
  if (!found) return bad('Case not found', 404)

  const [notes, staff] = await Promise.all([
    supabaseAdmin.from('notarytrack_case_notes').select('id, body, author_id, created_at')
      .eq('case_id', found.id).eq('tenant_id', context.tenantId).order('created_at'),
    supabaseAdmin.from('users').select('id, full_name, email').eq('tenant_id', context.tenantId),
  ])
  if (notes.error || staff.error) return bad((notes.error || staff.error)!.message, 500)
  const names = new Map(staff.data.map((u) => [u.id, u.full_name || u.email]))
  return NextResponse.json({
    case: found,
    notes: notes.data.map((n) => ({ ...n, author: n.author_id ? names.get(n.author_id) || 'Former staff' : 'Client' })),
  })
}

// Change status, assignment or priority, or add a note.
// { status, resolution, assigned_to, priority } or { note }.
export async function PATCH(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const found = await findCase(context.tenantId, (await params).id)
  if (!found) return bad('Case not found', 404)
  const body = await request.json()

  if (body.note !== undefined) {
    const text = String(body.note).trim()
    if (!text) return bad('Write the note')
    const { error } = await supabaseAdmin.from('notarytrack_case_notes').insert({
      tenant_id: context.tenantId, case_id: found.id, body: text.slice(0, 5000), author_id: context.userId,
    })
    if (error) return bad(error.message, 500)
    await logStaffEvent(context, { entityType: 'case', entityId: found.id, applicationId: found.application_id ?? undefined, eventType: 'case_note_added' })
    return NextResponse.json({ ok: true })
  }

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (body.priority !== undefined) {
    if (!CASE_PRIORITIES.includes(body.priority)) return bad('Unknown priority')
    update.priority = body.priority
  }
  if (body.assigned_to !== undefined) {
    if (body.assigned_to === null || body.assigned_to === '') update.assigned_to = null
    else {
      const { data: member } = await supabaseAdmin
        .from('users').select('id').eq('id', body.assigned_to).eq('tenant_id', context.tenantId).maybeSingle()
      if (!member) return bad('That person is not on your staff')
      update.assigned_to = member.id
    }
  }
  if (body.status !== undefined) {
    if (!CASE_STATUSES.includes(body.status)) return bad('Unknown status')
    const resolution = String(body.resolution ?? found.resolution ?? '').trim()
    if (CLOSED.includes(body.status) && !resolution) return bad('Say how it was resolved or why it was dismissed')
    update.status = body.status
    if (CLOSED.includes(body.status)) {
      update.resolution = resolution.slice(0, 5000)
      update.resolved_by = context.userId
      update.resolved_at = update.updated_at
    } else {
      // Reopened.
      update.resolved_by = null
      update.resolved_at = null
    }
  }

  const { data, error } = await supabaseAdmin
    .from('notarytrack_cases').update(update).eq('id', found.id).eq('tenant_id', context.tenantId).select('id, status').single()
  if (error) return bad(error.message, 500)
  await logStaffEvent(context, {
    entityType: 'case', entityId: found.id, applicationId: found.application_id ?? undefined,
    eventType: body.status !== undefined && body.status !== found.status ? `case_${data.status}` : 'case_updated',
    metadata: { previous_status: found.status },
  })
  return NextResponse.json({ case: data })
}
