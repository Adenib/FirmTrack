import { after, NextResponse } from 'next/server'
import { notify } from '@/lib/notarytrack/notify'
import { supabaseAdmin } from '@/lib/notarytrack/context'
import { notaryUnavailableReason } from '@/lib/notarytrack/availability-load'
import { loadOwnApplication, logClientEvent, requireClient } from '@/lib/notarytrack/portal'

type Params = { params: Promise<{ slug: string; id: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

// Asks for a time. Staff confirm it by booking the appointment.
export async function POST(request: Request, { params }: Params) {
  const { slug, id } = await params
  const { session, response } = await requireClient(slug)
  if (response) return response
  const loaded = await loadOwnApplication(session, id)
  if (!loaded) return bad('Application not found', 404)
  if (loaded.facts.status !== 'paid') return bad('You can ask for a time once the fee is paid')
  const when = Date.parse((await request.json()).requested_at)
  if (Number.isNaN(when) || when < Date.now()) return bad('Choose a time in the future')

  if (loaded.application.notary_id) {
    const away = await notaryUnavailableReason(session.firm.id, loaded.application.notary_id, new Date(when))
    if (away) return bad(`${away}. Choose another time`)
  }

  const { error: replaceError } = await supabaseAdmin
    .from('notarytrack_appointments')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('application_id', loaded.application.id)
    .eq('status', 'requested')
  if (replaceError) return bad(replaceError.message, 500)
  const { data, error } = await supabaseAdmin
    .from('notarytrack_appointments')
    .insert({
      tenant_id: session.firm.id, application_id: loaded.application.id, notary_id: loaded.application.notary_id,
      requested_at: new Date(when).toISOString(), status: 'requested',
    })
    .select('id')
    .single()
  if (error) return bad(error.message, 500)
  await logClientEvent(session, {
    entityType: 'appointment', entityId: data.id, applicationId: loaded.application.id, eventType: 'appointment_requested',
  })
  after(() => notify(session.firm.id, loaded.application.id, 'appointment_requested'))
  return NextResponse.json({ ok: true }, { status: 201 })
}
