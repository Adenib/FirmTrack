import { after, NextResponse } from 'next/server'
import { notify } from '@/lib/notarytrack/notify'
import { openCase } from '@/lib/notarytrack/cases'
import { supabaseAdmin } from '@/lib/notarytrack/context'
import { loadOwnApplication, logClientEvent, requireClient } from '@/lib/notarytrack/portal'

type Params = { params: Promise<{ slug: string; id: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

const MAX_OPEN = 5

// A client's complaint about their own application: { description }.
export async function POST(request: Request, { params }: Params) {
  const { slug, id } = await params
  const { session, response } = await requireClient(slug)
  if (response) return response
  const loaded = await loadOwnApplication(session, id)
  if (!loaded) return bad('Application not found', 404)

  const description = String((await request.json()).description || '').trim().slice(0, 5000)
  if (!description) return bad('Tell us what went wrong')

  // Stops one client filling the firm's list.
  const { count } = await supabaseAdmin
    .from('notarytrack_cases').select('id', { count: 'exact', head: true })
    .eq('tenant_id', session.firm.id).eq('raised_by_client_id', session.client.id).in('status', ['open', 'investigating'])
  if ((count ?? 0) >= MAX_OPEN) return bad('You already have several complaints being looked at. Wait for the firm to reply')

  const created = await openCase({
    tenantId: session.firm.id, kind: 'complaint', category: 'Client complaint', title: `Complaint about ${loaded.application.reference}`,
    description, applicationId: loaded.application.id, source: 'client', raisedByClientId: session.client.id,
  })
  await logClientEvent(session, {
    entityType: 'case', entityId: created.id, applicationId: loaded.application.id, eventType: 'case_opened',
    metadata: { reference: created.reference, kind: 'complaint' },
  })
  after(() => notify(session.firm.id, loaded.application.id, 'complaint_lodged'))
  return NextResponse.json({ reference: created.reference }, { status: 201 })
}
