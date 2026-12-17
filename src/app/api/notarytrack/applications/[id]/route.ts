import { after, NextResponse } from 'next/server'
import { notify } from '@/lib/notarytrack/notify'
import QRCode from 'qrcode'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { loadApplication, syncStatus } from '@/lib/notarytrack/applications'
import { withReceiptNumbers } from '@/lib/notarytrack/payments'
import { availableActions, moveError, EDITABLE_STATUSES, type ApplicationStatus } from '@/lib/notarytrack/lifecycle'

type Params = { params: Promise<{ id: string }> }
const notFound = () => NextResponse.json({ error: 'Application not found' }, { status: 404 })

export async function GET(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  if (!loaded) return notFound()

  const { application, facts, canSeeIdentification } = loaded
  const [firm, users, notaries, events] = await Promise.all([
    supabaseAdmin.from('organizations').select('name').eq('id', context.tenantId).single(),
    supabaseAdmin.from('users').select('id, full_name, email').eq('tenant_id', context.tenantId),
    supabaseAdmin.from('notarytrack_notary_profiles').select('id, user_id, registration_number').eq('tenant_id', context.tenantId),
    supabaseAdmin
      .from('notarytrack_audit_log')
      .select('id, event_type, reason, actor_id, created_at')
      .eq('application_id', application.id)
      .eq('tenant_id', context.tenantId)
      .order('created_at'),
  ])
  const nameOf = new Map((users.data || []).map((u) => [u.id, u.full_name || u.email]))

  let certificate = null
  if (loaded.certificate) {
    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
    const verifyUrl = `${origin}/verify/${loaded.certificate.verification_token}`
    certificate = { ...loaded.certificate, verify_url: verifyUrl, qr: await QRCode.toDataURL(verifyUrl, { margin: 1, width: 240 }) }
  }
  const act = loaded.act
  const notary = (notaries.data || []).find((n) => n.id === act?.notary_id)
  const supabase = await createServerClient()
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()

  return NextResponse.json({
    application,
    act: act && { ...act, notary_name: (notary && nameOf.get(notary.user_id)) || null, registration_number: notary?.registration_number || null },
    certificate,
    isAssignedNotary: facts.isAssignedNotary,
    mfaVerified: aal?.currentLevel === 'aal2',
    firmName: firm.data?.name || '',
    payments: withReceiptNumbers(application.reference, loaded.payments)
      .map((p) => ({ ...p, recorded_by_name: nameOf.get(p.recorded_by) || null })),
    balance: loaded.balance,
    appointments: loaded.appointments,
    // Storage paths stay on the server.
    documents: loaded.documents.map(({ storage_path, ...d }) => ({
      ...d,
      can_view: !d.purged_at && (d.kind !== 'identification' || canSeeIdentification),
    })),
    signatories: loaded.signatories,
    checks: loaded.checks.map((c) => ({ ...c, checked_by_name: nameOf.get(c.checked_by) || null })),
    notaries: (notaries.data || [])
      .filter((n) => loaded.usableNotaryIds.includes(n.id) || n.id === application.notary_id)
      .map((n) => ({ id: n.id, name: nameOf.get(n.user_id) || 'Unknown', usable: loaded.usableNotaryIds.includes(n.id) })),
    history: (events.data || []).map((e) => ({ ...e, actor_name: nameOf.get(e.actor_id) || null })),
    actions: availableActions(facts),
    canEdit: EDITABLE_STATUSES.includes(facts.status),
    canManage: context.canManage,
  })
}

// Either { status, reason } to move the application, or { notary_id, notes }.
export async function PATCH(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  if (!loaded) return notFound()
  const { application, facts } = loaded

  const body = await request.json()
  const now = new Date().toISOString()
  const update: Record<string, unknown> = { updated_at: now }
  let eventType: string
  let reason: string | undefined

  if (body.status !== undefined) {
    const to = body.status as ApplicationStatus
    reason = typeof body.reason === 'string' ? body.reason.trim() : undefined
    const problem = moveError(facts, to, reason)
    if (problem) return NextResponse.json({ error: problem }, { status: 400 })
    update.status = to
    update.status_reason = reason || null
    if (to === 'submitted') update.submitted_at = now
    eventType = `status_${to}`
  } else {
    if (!EDITABLE_STATUSES.includes(facts.status)) {
      return NextResponse.json({ error: 'This application can no longer be changed' }, { status: 400 })
    }
    if (body.notary_id !== undefined) {
      if (!context.canManage) return NextResponse.json({ error: 'Owner/admin access required' }, { status: 403 })
      if (body.notary_id && !loaded.usableNotaryIds.includes(body.notary_id)) {
        return NextResponse.json({ error: 'Choose an active Notary' }, { status: 400 })
      }
      update.notary_id = body.notary_id || null
    }
    if (body.notes !== undefined) update.notes = String(body.notes ?? '').trim() || null
    eventType = body.notary_id !== undefined ? 'notary_assigned' : 'updated'
  }

  // Matching on the old status stops two concurrent changes both applying.
  const { data, error } = await supabaseAdmin
    .from('notarytrack_applications')
    .update(update)
    .eq('id', application.id)
    .eq('status', application.status)
    .select('id, status')
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'This application just changed. Reload and try again' }, { status: 409 })

  if (update.status === 'cancelled') {
    const { error: cancelError } = await supabaseAdmin
      .from('notarytrack_appointments')
      .update({ status: 'cancelled', updated_at: now })
      .eq('application_id', application.id)
      .eq('tenant_id', context.tenantId)
      .in('status', ['confirmed', 'requested'])
    if (cancelError) return NextResponse.json({ error: cancelError.message }, { status: 500 })
  }

  await logStaffEvent(context, {
    entityType: 'application', entityId: application.id, applicationId: application.id, eventType, reason,
    metadata: { previous_status: application.status, ...(body.notary_id !== undefined ? { notary_id: body.notary_id || null } : {}) },
  })
  const announce = ['submitted', 'approved', 'correction_required', 'rejected', 'cancelled'] as const
  const event = announce.find((s) => s === update.status) || (update.notary_id ? 'notary_assigned' as const : null)
  if (event) after(() => notify(context.tenantId, application.id, event, context.userId))

  // A service with no fee goes straight from approved to paid.
  if (update.status === 'approved') await syncStatus(context, application.id)
  return NextResponse.json({ application: data })
}
