import { after, NextResponse } from 'next/server'
import { notify } from '@/lib/notarytrack/notify'
import { supabaseAdmin } from '@/lib/notarytrack/context'
import { loadOwnApplication, logClientEvent, requireClient } from '@/lib/notarytrack/portal'
import { moveError } from '@/lib/notarytrack/lifecycle'
import { withReceiptNumbers } from '@/lib/notarytrack/payments'

type Params = { params: Promise<{ slug: string; id: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

// Everything here is chosen field by field: internal notes, staff names, ID
// checks, waiver reasons and storage paths must not reach the client.
export async function GET(request: Request, { params }: Params) {
  const { slug, id } = await params
  const { session, response } = await requireClient(slug)
  if (response) return response
  const loaded = await loadOwnApplication(session, id)
  if (!loaded) return bad('Application not found', 404)
  const { application: a, certificate, facts } = loaded

  const { data: settings } = await supabaseAdmin
    .from('notarytrack_settings')
    .select('payment_instructions')
    .eq('tenant_id', session.firm.id)
    .maybeSingle()
  const completed = a.status === 'completed'
  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin

  return NextResponse.json({
    firmName: session.firm.name,
    clientName: a.client.company_name ? `${a.client.full_name} for ${a.client.company_name}` : a.client.full_name,
    application: {
      reference: a.reference, status: a.status, fee: a.fee, currency: a.currency,
      // Why it was sent back, rejected or cancelled.
      reason: ['correction_required', 'rejected', 'cancelled'].includes(a.status) ? a.status_reason : null,
    },
    service: { name: a.service.name, required_documents: a.service.required_documents },
    documents: loaded.documents
      .filter((d) => d.uploaded_by_client || (completed && d.id === loaded.finalDocument?.id))
      .map((d) => ({ id: d.id, kind: d.kind, filename: d.filename, version: d.version })),
    balance: loaded.balance,
    paymentInstructions: settings?.payment_instructions || null,
    payments: withReceiptNumbers(a.reference, loaded.payments).map((p) => ({
      id: p.id, amount: p.amount, method: p.method, reference: p.reference, received_on: p.received_on,
      receipt_number: p.receipt_number, reversed: p.reversed, reverses_id: p.reverses_id,
    })),
    appointments: loaded.appointments.map((p) => ({
      id: p.id, office: p.office, status: p.status, confirmed_at: p.confirmed_at, requested_at: p.requested_at,
    })),
    certificate: certificate && {
      certificate_number: certificate.certificate_number,
      valid: certificate.status === 'valid',
      verify_url: `${origin}/verify/${certificate.verification_token}`,
    },
    canEdit: facts.status === 'draft' || facts.status === 'correction_required',
  })
}

// Submitting is the only status change a client makes.
export async function PATCH(_request: Request, { params }: Params) {
  const { slug, id } = await params
  const { session, response } = await requireClient(slug)
  if (response) return response
  const loaded = await loadOwnApplication(session, id)
  if (!loaded) return bad('Application not found', 404)

  const problem = moveError(loaded.facts, 'submitted')
  if (problem) return bad(problem)
  const now = new Date().toISOString()
  const { data, error } = await supabaseAdmin
    .from('notarytrack_applications')
    .update({ status: 'submitted', status_reason: null, submitted_at: now, updated_at: now })
    .eq('id', loaded.application.id)
    .eq('status', loaded.facts.status)
    .select('id')
    .maybeSingle()
  if (error) return bad(error.message, 500)
  if (!data) return bad('This application just changed. Reload and try again', 409)
  await logClientEvent(session, {
    entityType: 'application', entityId: data.id, applicationId: data.id, eventType: 'status_submitted',
  })
  after(() => notify(session.firm.id, data.id, 'submitted'))
  return NextResponse.json({ ok: true })
}
