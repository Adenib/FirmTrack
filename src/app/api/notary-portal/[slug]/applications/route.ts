import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/notarytrack/context'
import { insertApplication } from '@/lib/notarytrack/create-application'
import { logClientEvent, requireClient } from '@/lib/notarytrack/portal'

type Params = { params: Promise<{ slug: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })
const MAX_DRAFTS = 10

export async function POST(request: Request, { params }: Params) {
  const { session, response } = await requireClient((await params).slug)
  if (response) return response
  const body = await request.json()

  const { data: service } = await supabaseAdmin
    .from('notarytrack_services')
    .select('id, fee, currency')
    .eq('id', String(body.service_id || ''))
    .eq('tenant_id', session.firm.id)
    .eq('is_active', true)
    .maybeSingle()
  if (!service) return bad('Choose a service')

  const { count } = await supabaseAdmin
    .from('notarytrack_applications')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', session.firm.id)
    .eq('client_id', session.client.id)
    .eq('status', 'draft')
  if ((count ?? 0) >= MAX_DRAFTS) return bad('Submit your existing drafts before starting another')

  const result = await insertApplication(session.firm.id, {
    client_id: session.client.id, service_id: service.id, fee: service.fee, currency: service.currency,
    notes: String(body.notes || '').trim().slice(0, 2000) || null,
  })
  if (!result.application) return bad(result.error!, result.status)
  const { id } = result.application
  await logClientEvent(session, { entityType: 'application', entityId: id, applicationId: id, eventType: 'created' })
  return NextResponse.json({ application: result.application }, { status: 201 })
}
