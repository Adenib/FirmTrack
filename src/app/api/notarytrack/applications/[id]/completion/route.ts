import { after, NextResponse } from 'next/server'
import { notify } from '@/lib/notarytrack/notify'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getStaffContext, logStaffEvent, supabaseAdmin, type StaffContext } from '@/lib/notarytrack/context'
import { loadApplication } from '@/lib/notarytrack/applications'
import type { ApplicationStatus } from '@/lib/notarytrack/lifecycle'

type Params = { params: Promise<{ id: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

// Changes the status only if nobody else has, so a step can't happen twice.
async function claim(context: StaffContext, id: string, from: ApplicationStatus, to: ApplicationStatus) {
  const now = new Date().toISOString()
  const { data, error } = await supabaseAdmin
    .from('notarytrack_applications')
    .update({ status: to, updated_at: now, completed_at: to === 'completed' ? now : null })
    .eq('id', id)
    .eq('tenant_id', context.tenantId)
    .eq('status', from)
    .select('id')
    .maybeSingle()
  if (error) throw new Error(error.message)
  return !!data
}

// The last two steps: { action: 'act' | 'register' | 'withdraw' }.
export async function POST(request: Request, { params }: Params) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const loaded = await loadApplication(context, (await params).id)
  if (!loaded) return bad('Application not found', 404)
  const { application, facts, act, certificate, finalDocument } = loaded
  const body = await request.json()

  const log = (eventType: string, entityType: string, entityId: string, metadata: Record<string, unknown>, reason?: string) =>
    logStaffEvent(context, { entityType, entityId, applicationId: application.id, eventType, metadata, reason })

  // Only the assigned Notary records the act, and only after a second factor.
  if (body.action === 'act') {
    if (!facts.isAssignedNotary) return bad('Only the assigned Notary can record the notarial act', 403)
    const supabase = await createServerClient()
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal?.currentLevel !== 'aal2') return bad('Sign in with two-factor authentication to record a notarial act', 403)
    if (facts.status !== 'awaiting_notary_action') return bad('The client has not attended yet, or the act is already recorded')
    if (!finalDocument) return bad('Upload the final notarised copy first')
    if (body.document_id !== finalDocument.id) return bad('A newer final copy was uploaded. Check it and try again', 409)
    const actType = text(body.act_type)
    if (!actType) return bad('Say what kind of act it was')
    const performedAt = Date.parse(body.performed_at)
    if (Number.isNaN(performedAt) || performedAt > Date.now() + 86400000) return bad('Enter when the act was performed')

    if (!(await claim(context, application.id, 'awaiting_notary_action', 'awaiting_enr'))) {
      return bad('This application just changed. Reload and try again', 409)
    }
    const { data, error } = await supabaseAdmin
      .from('notarytrack_notarial_acts')
      .insert({
        tenant_id: context.tenantId, application_id: application.id, notary_id: application.notary_id,
        act_type: actType, performed_at: new Date(performedAt).toISOString(), recorded_by: context.userId,
      })
      .select('id')
      .single()
    if (error) {
      await claim(context, application.id, 'awaiting_enr', 'awaiting_notary_action')
      return bad(error.message, 500)
    }
    await log('act_recorded', 'notarial_act', data.id, { act_type: actType, document_id: finalDocument.id, sha256: finalDocument.sha256 })
    after(() => notify(context.tenantId, application.id, 'act_recorded', context.userId))
    return NextResponse.json({ act: data }, { status: 201 })
  }

  // Registration with the Supreme Court is done outside FirmTrack; this keeps
  // the reference, completes the application and issues the certificate.
  if (body.action === 'register') {
    if (!facts.isAssignedNotary && !context.canManage) return bad('Only the assigned Notary, an owner or an admin can do this', 403)
    if (facts.status !== 'awaiting_enr' || !act || !finalDocument) return bad('There is no notarial act waiting to be registered')
    const reference = text(body.enr_reference)
    const notApplicable = text(body.not_applicable_reason)
    if (!reference && !notApplicable) return bad('Enter the ENR reference, or why registration does not apply')
    if (!reference && !facts.isAssignedNotary) return bad('Only the assigned Notary can say registration does not apply', 403)

    if (!(await claim(context, application.id, 'awaiting_enr', 'completed'))) {
      return bad('This application just changed. Reload and try again', 409)
    }
    const undo = async (message: string) => {
      await claim(context, application.id, 'completed', 'awaiting_enr')
      return bad(message, 500)
    }
    const { error: actError } = await supabaseAdmin
      .from('notarytrack_notarial_acts')
      .update({
        enr_reference: reference || null,
        enr_confirmed_at: reference ? new Date().toISOString() : null,
        enr_not_applicable_reason: reference ? null : notApplicable,
      })
      .eq('id', act.id)
      .eq('tenant_id', context.tenantId)
    if (actError) return undo(actError.message)

    const { data, error } = await supabaseAdmin
      .from('notarytrack_certificates')
      .insert({
        tenant_id: context.tenantId, application_id: application.id,
        certificate_number: `${application.reference}-C`,
        document_id: finalDocument.id, document_hash: finalDocument.sha256, issued_by: context.userId,
      })
      .select('id')
      .single()
    if (error) return undo(error.message)
    await log('completed', 'certificate', data.id, reference ? { enr_reference: reference } : {}, reference ? undefined : notApplicable)
    after(() => notify(context.tenantId, application.id, 'completed', context.userId))
    return NextResponse.json({ certificate: data }, { status: 201 })
  }

  if (body.action === 'withdraw') {
    if (!facts.isAssignedNotary && !context.canManage) return bad('Only the assigned Notary, an owner or an admin can do this', 403)
    if (!certificate || certificate.status !== 'valid') return bad('There is no valid certificate to withdraw')
    const reason = text(body.reason)
    if (!reason) return bad('Give a reason')
    const { error } = await supabaseAdmin
      .from('notarytrack_certificates')
      .update({ status: 'withdrawn', withdrawn_reason: reason })
      .eq('id', certificate.id)
      .eq('tenant_id', context.tenantId)
    if (error) return bad(error.message, 500)
    await log('certificate_withdrawn', 'certificate', certificate.id, {}, reason)
    after(() => notify(context.tenantId, application.id, 'certificate_withdrawn', context.userId))
    return NextResponse.json({ ok: true })
  }

  return bad('Unknown action')
}
