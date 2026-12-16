import { supabaseAdmin, type StaffContext } from './context'
import { followingStatus, identityPassed, FOLLOWING_STATUSES, type ApplicationStatus, type LifecycleFacts } from './lifecycle'
import { balanceDue } from './payments'
import { logStaffEvent } from './context'

// One application with everything the rules need, or null if it isn't this
// firm's. Every child query is scoped by the application that was just matched.
export async function loadApplication(context: Pick<StaffContext, 'tenantId' | 'userId' | 'canManage'>, id: string) {
  const { data: application } = await supabaseAdmin
    .from('notarytrack_applications')
    .select('*, client:notarytrack_clients(id, full_name, email, phone, client_type, company_name), service:notarytrack_services(id, name, category, required_documents, witnesses_required)')
    .eq('id', id)
    .eq('tenant_id', context.tenantId)
    .maybeSingle()
  if (!application) return null

  const child = (table: string, order: string) =>
    supabaseAdmin.from(table).select('*').eq('application_id', application.id).eq('tenant_id', context.tenantId).order(order)
  const [documents, signatories, checks, payments, appointments, acts, certificates, notaries] = await Promise.all([
    child('notarytrack_documents', 'created_at'),
    child('notarytrack_signatories', 'created_at'),
    child('notarytrack_identity_checks', 'checked_at'),
    child('notarytrack_payments', 'created_at'),
    child('notarytrack_appointments', 'created_at'),
    child('notarytrack_notarial_acts', 'created_at'),
    child('notarytrack_certificates', 'issued_at'),
    supabaseAdmin.from('notarytrack_notary_profiles').select('id, user_id, status, expires_on').eq('tenant_id', context.tenantId),
  ])
  const failed = documents.error || signatories.error || checks.error || payments.error || appointments.error
    || acts.error || certificates.error || notaries.error
  if (failed) throw new Error(failed.message)

  const today = new Date().toISOString().slice(0, 10)
  const usable = (notaries.data || []).filter((n) => n.status === 'active' && (!n.expires_on || n.expires_on >= today))
  const assigned = usable.find((n) => n.id === application.notary_id)

  const facts: LifecycleFacts = {
    status: application.status as ApplicationStatus,
    hasOriginalDocument: documents.data!.some((d) => d.kind === 'original'),
    identityPassed: identityPassed(signatories.data!, checks.data!),
    hasActiveNotary: !!assigned,
    isAssignedNotary: !!assigned && assigned.user_id === context.userId,
    canManage: context.canManage,
  }

  // ID documents are limited to owners, admins and the assigned Notary.
  const canSeeIdentification = context.canManage || facts.isAssignedNotary

  return {
    application,
    documents: documents.data!,
    signatories: signatories.data!,
    checks: checks.data!,
    payments: payments.data!,
    appointments: appointments.data!,
    act: acts.data!.at(-1) || null,
    certificate: certificates.data!.at(-1) || null,
    // The copy the Notary certifies. Uploads stop once the act is recorded.
    finalDocument: documents.data!.filter((d) => d.kind === 'final').at(-1) || null,
    balance: balanceDue(application.fee, payments.data!, !!application.fee_waived_reason),
    usableNotaryIds: usable.map((n) => n.id),
    facts,
    canSeeIdentification,
  }
}

// Call after anything that changes what has been paid or booked.
export async function syncStatus(context: StaffContext, id: string) {
  const loaded = await loadApplication(context, id)
  if (!loaded) return
  const from = loaded.facts.status
  if (!FOLLOWING_STATUSES.includes(from)) return
  const to = followingStatus(loaded.balance === 0, loaded.appointments)
  if (to === from) return

  const { data, error } = await supabaseAdmin
    .from('notarytrack_applications')
    .update({ status: to, status_reason: null, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('tenant_id', context.tenantId)
    .eq('status', from)
    .select('id')
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (data) {
    await logStaffEvent(context, {
      entityType: 'application', entityId: id, applicationId: id, eventType: `status_${to}`,
      metadata: { previous_status: from },
    })
  }
}
