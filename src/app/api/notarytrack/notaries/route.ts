import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { notaryTransitionError, type NotaryStatus } from '@/lib/notarytrack/notary-status'

const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

// Details that were checked at verification: changing one undoes it.
const CHECKED_FIELDS = ['registration_number', 'appointment_date']

function readDetails(body: Record<string, unknown>): { fields: Record<string, unknown> } | { error: string } {
  const fields: Record<string, unknown> = {}
  if (body.registration_number !== undefined) {
    const value = typeof body.registration_number === 'string' ? body.registration_number.trim() : ''
    if (!value) return { error: 'registration_number is required' }
    fields.registration_number = value
  }
  if (body.listed_publicly !== undefined) fields.listed_publicly = body.listed_publicly === true
  if (body.public_bio !== undefined) fields.public_bio = String(body.public_bio ?? '').trim().slice(0, 500) || null
  if (body.state !== undefined) fields.state = String(body.state ?? '').trim() || null
  for (const key of ['appointment_date', 'expires_on'] as const) {
    if (body[key] === undefined) continue
    if (body[key] === null || body[key] === '') fields[key] = null
    else if (isDate(body[key])) fields[key] = body[key]
    else return { error: `${key} must be a date (YYYY-MM-DD)` }
  }
  return { fields }
}

export async function GET() {
  const { context, response } = await getStaffContext()
  if (response) return response

  const [notaries, staff] = await Promise.all([
    supabaseAdmin.from('notarytrack_notary_profiles').select('*').eq('tenant_id', context.tenantId).order('created_at'),
    supabaseAdmin.from('users').select('id, full_name, email, is_active').eq('tenant_id', context.tenantId).order('full_name'),
  ])
  if (notaries.error || staff.error) {
    return NextResponse.json({ error: (notaries.error || staff.error)!.message }, { status: 500 })
  }
  const byId = new Map(staff.data.map((u) => [u.id, u]))
  return NextResponse.json({
    notaries: notaries.data.map(({ evidence_path, ...n }) => ({
      ...n,
      has_evidence: !!evidence_path,
      name: byId.get(n.user_id)?.full_name || byId.get(n.user_id)?.email || 'Unknown',
    })),
    // Only managers need the staff list, to add someone as a Notary.
    staff: context.canManage ? staff.data.filter((u) => u.is_active !== false) : [],
    canManage: context.canManage,
    userId: context.userId,
  })
}

export async function POST(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response

  const body = await request.json()
  const result = readDetails(body)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 })
  if (typeof body.user_id !== 'string' || !result.fields.registration_number) {
    return NextResponse.json({ error: 'user_id and registration_number are required' }, { status: 400 })
  }

  const { data: member } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('id', body.user_id)
    .eq('tenant_id', context.tenantId)
    .maybeSingle()
  if (!member) return NextResponse.json({ error: 'That person is not on your staff' }, { status: 400 })

  const { data, error } = await supabaseAdmin
    .from('notarytrack_notary_profiles')
    .insert({ ...result.fields, user_id: member.id, tenant_id: context.tenantId })
    .select('id, status')
    .single()
  if (error?.code === '23505') return NextResponse.json({ error: 'That person already has a Notary profile' }, { status: 409 })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await logStaffEvent(context, { entityType: 'notary_profile', entityId: data.id, eventType: 'created', metadata: result.fields })
  return NextResponse.json({ notary: data }, { status: 201 })
}

export async function PATCH(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response

  const body = await request.json()
  if (typeof body.id !== 'string') return NextResponse.json({ error: 'id is required' }, { status: 400 })

  const { data: current } = await supabaseAdmin
    .from('notarytrack_notary_profiles')
    .select('*')
    .eq('id', body.id)
    .eq('tenant_id', context.tenantId)
    .maybeSingle()
  if (!current) return NextResponse.json({ error: 'Notary profile not found' }, { status: 404 })

  const result = readDetails(body)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 })
  const update: Record<string, unknown> = { ...result.fields, updated_at: new Date().toISOString() }

  const next = body.status as NotaryStatus | undefined
  const changedChecked = CHECKED_FIELDS.some((f) => f in result.fields && result.fields[f] !== current[f])

  if (next !== undefined) {
    if (changedChecked) return NextResponse.json({ error: 'Save the details first, then change the status' }, { status: 400 })
    const problem = notaryTransitionError({ ...current, ...result.fields }, next)
    if (problem) return NextResponse.json({ error: problem }, { status: 400 })
    update.status = next
    if (next === 'verified') {
      update.verified_by = context.userId
      update.verified_at = update.updated_at
    }
  } else if (changedChecked && current.status !== 'revoked') {
    update.status = 'pending'
    update.verified_by = null
    update.verified_at = null
  }

  // Matching on the old status stops two concurrent changes both applying.
  const { data, error } = await supabaseAdmin
    .from('notarytrack_notary_profiles')
    .update(update)
    .eq('id', current.id)
    .eq('status', current.status)
    .select('id, status')
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'This profile just changed. Reload and try again' }, { status: 409 })

  await logStaffEvent(context, {
    entityType: 'notary_profile',
    entityId: current.id,
    eventType: data.status === current.status ? 'updated' : `status_${data.status}`,
    reason: typeof body.reason === 'string' ? body.reason : undefined,
    metadata: { ...result.fields, previous_status: current.status },
  })
  return NextResponse.json({ notary: data })
}
