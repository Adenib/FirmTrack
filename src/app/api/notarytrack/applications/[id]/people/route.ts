import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { loadApplication } from '@/lib/notarytrack/applications'
import { EDITABLE_STATUSES } from '@/lib/notarytrack/lifecycle'

type Params = { params: Promise<{ id: string }> }
const ID_TYPES = ['passport', 'nin', 'drivers_licence', 'voters_card', 'other']
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const bad = (error: string) => NextResponse.json({ error }, { status: 400 })

// { action: 'signatory', full_name, role, email, phone } adds a signatory or
// witness. { action: 'identity_check', signatory_id?, id_type, id_number_last4,
// outcome, notes } records a manual ID check (no signatory_id = the applicant).
export async function POST(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  if (!loaded) return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  if (!EDITABLE_STATUSES.includes(loaded.facts.status)) return bad('This application can no longer be changed')

  const body = await request.json()
  const base = { tenant_id: context.tenantId, application_id: loaded.application.id }
  let table: string
  let row: Record<string, unknown>

  if (body.action === 'signatory') {
    const role = text(body.role) || 'signatory'
    if (!text(body.full_name)) return bad('full_name is required')
    if (!['signatory', 'witness'].includes(role)) return bad('role must be signatory or witness')
    table = 'notarytrack_signatories'
    row = { ...base, full_name: text(body.full_name), role, email: text(body.email) || null, phone: text(body.phone) || null }
  } else if (body.action === 'identity_check') {
    const last4 = text(body.id_number_last4)
    if (!ID_TYPES.includes(body.id_type)) return bad('Choose the type of ID')
    if (!['passed', 'failed'].includes(body.outcome)) return bad('outcome must be passed or failed')
    // Refused rather than trimmed, so a full ID number is never accepted.
    if (last4.length > 4) return bad('Enter only the last 4 characters of the ID number')
    const signatoryId = text(body.signatory_id) || null
    if (signatoryId && !loaded.signatories.some((s) => s.id === signatoryId)) return bad('That person is not on this application')
    table = 'notarytrack_identity_checks'
    row = {
      ...base, signatory_id: signatoryId, id_type: body.id_type, id_number_last4: last4 || null,
      outcome: body.outcome, notes: text(body.notes) || null, checked_by: context.userId,
    }
  } else {
    return bad('Unknown action')
  }

  const { data, error } = await supabaseAdmin.from(table).insert(row).select('id').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await logStaffEvent(context, {
    entityType: body.action, entityId: data.id, applicationId: loaded.application.id,
    eventType: body.action === 'signatory' ? `${row.role}_added` : `identity_${row.outcome}`,
  })
  return NextResponse.json({ id: data.id }, { status: 201 })
}
