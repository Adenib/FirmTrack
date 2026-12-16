import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'

// Validates the fields present in the body. Returns the columns to write.
function readFields(body: Record<string, unknown>): { fields: Record<string, unknown> } | { error: string } {
  const fields: Record<string, unknown> = {}
  for (const key of ['name', 'category'] as const) {
    if (body[key] === undefined) continue
    const value = typeof body[key] === 'string' ? (body[key] as string).trim() : ''
    if (!value) return { error: `${key} is required` }
    fields[key] = value
  }
  if (body.description !== undefined) fields.description = String(body.description ?? '').trim() || null
  if (body.fee !== undefined) {
    const fee = Number(body.fee)
    if (body.fee === '' || body.fee === null || !Number.isFinite(fee) || fee < 0) return { error: 'fee must be zero or more' }
    fields.fee = fee
  }
  if (body.witnesses_required !== undefined) {
    const count = Number(body.witnesses_required)
    if (!Number.isInteger(count) || count < 0) return { error: 'witnesses_required must be a whole number, zero or more' }
    fields.witnesses_required = count
  }
  if (body.required_documents !== undefined) {
    const list = body.required_documents
    if (!Array.isArray(list) || !list.every((d) => typeof d === 'string')) return { error: 'required_documents must be a list of names' }
    fields.required_documents = list.map((d: string) => d.trim()).filter(Boolean)
  }
  if (body.is_active !== undefined) fields.is_active = body.is_active === true
  return { fields }
}

export async function GET() {
  const { context, response } = await getStaffContext()
  if (response) return response

  const { data, error } = await supabaseAdmin
    .from('notarytrack_services')
    .select('*')
    .eq('tenant_id', context.tenantId)
    .order('name')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ services: data, canManage: context.canManage })
}

export async function POST(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response

  const result = readFields(await request.json())
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 })
  if (!result.fields.name || !result.fields.category || result.fields.fee === undefined) {
    return NextResponse.json({ error: 'name, category and fee are required' }, { status: 400 })
  }

  const { data, error } = await supabaseAdmin
    .from('notarytrack_services')
    .insert({ ...result.fields, tenant_id: context.tenantId })
    .select()
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await logStaffEvent(context, { entityType: 'service', entityId: data.id, eventType: 'created', metadata: result.fields })
  return NextResponse.json({ service: data }, { status: 201 })
}

// Services are retired with is_active rather than deleted: applications keep
// pointing at them.
export async function PATCH(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response

  const body = await request.json()
  if (typeof body.id !== 'string') return NextResponse.json({ error: 'id is required' }, { status: 400 })
  const result = readFields(body)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 })

  const { data, error } = await supabaseAdmin
    .from('notarytrack_services')
    .update({ ...result.fields, updated_at: new Date().toISOString() })
    .eq('id', body.id)
    .eq('tenant_id', context.tenantId)
    .select()
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Service not found' }, { status: 404 })

  await logStaffEvent(context, { entityType: 'service', entityId: data.id, eventType: 'updated', metadata: result.fields })
  return NextResponse.json({ service: data })
}
