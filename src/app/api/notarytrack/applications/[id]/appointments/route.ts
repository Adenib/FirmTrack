import { after, NextResponse } from 'next/server'
import { notify } from '@/lib/notarytrack/notify'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { loadApplication, syncStatus } from '@/lib/notarytrack/applications'
import { notaryUnavailableReason } from '@/lib/notarytrack/availability-load'

// Appointments have no set length, so this much is kept between a Notary's bookings.
const GAP_MS = 30 * 60_000

type Params = { params: Promise<{ id: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

// Book (or rebook) the physical appointment: { confirmed_at, office }.
export async function POST(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  if (!loaded) return bad('Application not found', 404)
  const { application, facts } = loaded

  if (!['paid', 'scheduled'].includes(facts.status)) return bad('An appointment can be booked once the fee is paid or waived')
  if (!facts.hasActiveNotary) return bad('The assigned Notary is no longer active')
  const body = await request.json()
  const when = Date.parse(body.confirmed_at)
  if (Number.isNaN(when)) return bad('Choose a date and time')
  const office = String(body.office || '').trim()
  if (!office) return bad('Say where the appointment is')

  const away = await notaryUnavailableReason(context.tenantId, application.notary_id, new Date(when))
  if (away) return bad(away, 409)

  // The Notary cannot see two clients at once. Matched on who each application
  // is assigned to now, so a reassigned booking still counts.
  const { data: clashes, error: clashError } = await supabaseAdmin
    .from('notarytrack_appointments')
    .select('confirmed_at, application:notarytrack_applications!inner(reference, notary_id)')
    .eq('tenant_id', context.tenantId)
    .eq('status', 'confirmed')
    .eq('application.notary_id', application.notary_id)
    .neq('application_id', application.id)
    .gt('confirmed_at', new Date(when - GAP_MS).toISOString())
    .lt('confirmed_at', new Date(when + GAP_MS).toISOString())
    .limit(1)
  if (clashError) return bad(clashError.message, 500)
  const clash = clashes[0]
  if (clash) {
    const at = new Date(clash.confirmed_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })
    const { reference } = clash.application as unknown as { reference: string }
    return bad(`The Notary is already booked at ${at} (${reference}). Leave at least 30 minutes between appointments`, 409)
  }

  // A new booking replaces the old one.
  const now = new Date().toISOString()
  const rebooking = loaded.appointments.some((a) => a.status === 'confirmed')
  const { error: replaceError } = await supabaseAdmin
    .from('notarytrack_appointments')
    .update({ status: 'cancelled', updated_at: now })
    .eq('application_id', application.id)
    .eq('tenant_id', context.tenantId)
    .in('status', ['confirmed', 'requested'])
  if (replaceError) return bad(replaceError.message, 500)

  const { data, error } = await supabaseAdmin
    .from('notarytrack_appointments')
    .insert({
      tenant_id: context.tenantId, application_id: application.id, notary_id: application.notary_id,
      office, confirmed_at: new Date(when).toISOString(), status: 'confirmed',
    })
    .select('id')
    .single()
  // The database refuses an overlap that slipped past the check above.
  if (error?.code === '23P01') return bad('The Notary has just been booked within 30 minutes of that time. Choose another time', 409)
  if (error) return bad(error.message, 500)

  await logStaffEvent(context, {
    entityType: 'appointment', entityId: data.id, applicationId: application.id,
    eventType: rebooking ? 'appointment_rescheduled' : 'appointment_booked',
    metadata: { confirmed_at: new Date(when).toISOString(), office },
  })
  await syncStatus(context, application.id)
  after(() => notify(context.tenantId, application.id, 'appointment_booked', context.userId))
  return NextResponse.json({ appointment: data }, { status: 201 })
}

// Record what happened: { appointment_id, status, reason }.
export async function PATCH(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  if (!loaded) return bad('Application not found', 404)
  const { application, facts } = loaded

  const body = await request.json()
  const appointment = loaded.appointments.find((a) => a.id === body.appointment_id)
  if (!appointment) return bad('Appointment not found', 404)
  if (appointment.status !== 'confirmed') return bad('That appointment is already closed')
  if (!['attended', 'no_show', 'cancelled'].includes(body.status)) return bad('Unknown status')
  const reason = String(body.reason || '').trim()
  if (body.status === 'cancelled' && !reason) return bad('Give a reason')
  if (body.status === 'attended' && facts.status !== 'scheduled') return bad('The fee must be paid before the client is seen')
  if (body.status !== 'cancelled' && Date.parse(appointment.confirmed_at) > Date.now() + 86400000) {
    return bad('That appointment has not happened yet')
  }

  const { data, error } = await supabaseAdmin
    .from('notarytrack_appointments')
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq('id', appointment.id)
    .eq('tenant_id', context.tenantId)
    .eq('status', 'confirmed')
    .select('id')
    .maybeSingle()
  if (error) return bad(error.message, 500)
  if (!data) return bad('This appointment just changed. Reload and try again', 409)

  await logStaffEvent(context, {
    entityType: 'appointment', entityId: appointment.id, applicationId: application.id,
    eventType: `appointment_${body.status}`, reason: reason || undefined,
  })
  await syncStatus(context, application.id)
  const event = ({ cancelled: 'appointment_cancelled', no_show: 'appointment_missed' } as const)[body.status as 'cancelled' | 'no_show']
  if (event) after(() => notify(context.tenantId, application.id, event, context.userId))
  return NextResponse.json({ appointment: data })
}
