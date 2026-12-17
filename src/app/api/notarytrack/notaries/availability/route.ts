import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin, type StaffContext } from '@/lib/notarytrack/context'
import { loadAvailability } from '@/lib/notarytrack/availability-load'

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

// A Notary may change their own hours; owners and admins may change anyone's.
async function findNotary(context: StaffContext, id: unknown, forChange: boolean) {
  if (typeof id !== 'string') return null
  const { data } = await supabaseAdmin
    .from('notarytrack_notary_profiles')
    .select('id, user_id')
    .eq('id', id)
    .eq('tenant_id', context.tenantId)
    .maybeSingle()
  if (!data) return null
  if (forChange && !context.canManage && data.user_id !== context.userId) return 'forbidden' as const
  return data
}

export async function GET(request: Request) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const notary = await findNotary(context, new URL(request.url).searchParams.get('notary_id'), false)
  if (!notary || notary === 'forbidden') return bad('Notary not found', 404)
  return NextResponse.json(await loadAvailability(context.tenantId, notary.id))
}

// Replaces the weekly hours: { notary_id, hours: [{ weekday, start, end }] }.
export async function PUT(request: Request) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const body = await request.json()
  const notary = await findNotary(context, body.notary_id, true)
  if (!notary) return bad('Notary not found', 404)
  if (notary === 'forbidden') return bad('Only the Notary or an owner or admin can change these hours', 403)

  if (!Array.isArray(body.hours) || body.hours.length > 70) return bad('hours must be a list')
  const rows = []
  for (const h of body.hours) {
    if (!Number.isInteger(h?.weekday) || h.weekday < 0 || h.weekday > 6) return bad('Weekday must be 0 (Sunday) to 6 (Saturday)')
    if (!isTime(h.start) || !isTime(h.end) || h.end <= h.start) return bad('Each period needs a start time before its end time (HH:MM)')
    rows.push({ tenant_id: context.tenantId, notary_id: notary.id, weekday: h.weekday, start_time: h.start, end_time: h.end })
  }
  // Two periods on one day must not overlap.
  for (const a of rows) {
    for (const b of rows) {
      if (a !== b && a.weekday === b.weekday && a.start_time < b.end_time && b.start_time < a.end_time) {
        return bad('Two periods on the same day overlap')
      }
    }
  }

  const removed = await supabaseAdmin.from('notarytrack_availability').delete().eq('notary_id', notary.id).eq('tenant_id', context.tenantId)
  if (removed.error) return bad(removed.error.message, 500)
  if (rows.length) {
    const added = await supabaseAdmin.from('notarytrack_availability').insert(rows)
    if (added.error) return bad(added.error.message, 500)
  }
  await logStaffEvent(context, { entityType: 'notary_profile', entityId: notary.id, eventType: 'availability_changed', metadata: { periods: rows.length } })
  return NextResponse.json(await loadAvailability(context.tenantId, notary.id))
}

// Adds time off: { notary_id, starts_on, ends_on, reason }.
export async function POST(request: Request) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const body = await request.json()
  const notary = await findNotary(context, body.notary_id, true)
  if (!notary) return bad('Notary not found', 404)
  if (notary === 'forbidden') return bad('Only the Notary or an owner or admin can change this', 403)
  if (!isDate(body.starts_on) || !isDate(body.ends_on)) return bad('Give the first and last day away (YYYY-MM-DD)')
  if (body.ends_on < body.starts_on) return bad('The last day cannot be before the first')

  const { data, error } = await supabaseAdmin
    .from('notarytrack_time_off')
    .insert({
      tenant_id: context.tenantId, notary_id: notary.id, starts_on: body.starts_on, ends_on: body.ends_on,
      reason: String(body.reason || '').trim().slice(0, 200) || null,
    })
    .select('id')
    .single()
  if (error) return bad(error.message, 500)
  await logStaffEvent(context, {
    entityType: 'notary_profile', entityId: notary.id, eventType: 'time_off_added',
    metadata: { starts_on: body.starts_on, ends_on: body.ends_on },
  })
  return NextResponse.json({ id: data.id }, { status: 201 })
}

// ?id=<time off id>
export async function DELETE(request: Request) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return bad('id is required')
  const { data: entry } = await supabaseAdmin
    .from('notarytrack_time_off').select('id, notary_id').eq('id', id).eq('tenant_id', context.tenantId).maybeSingle()
  if (!entry) return bad('Not found', 404)
  const notary = await findNotary(context, entry.notary_id, true)
  if (!notary) return bad('Not found', 404)
  if (notary === 'forbidden') return bad('Only the Notary or an owner or admin can change this', 403)

  const { error } = await supabaseAdmin.from('notarytrack_time_off').delete().eq('id', id).eq('tenant_id', context.tenantId)
  if (error) return bad(error.message, 500)
  await logStaffEvent(context, { entityType: 'notary_profile', entityId: notary.id, eventType: 'time_off_removed' })
  return NextResponse.json({ ok: true })
}
