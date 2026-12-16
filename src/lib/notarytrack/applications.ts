import { supabaseAdmin, type StaffContext } from './context'
import { identityPassed, type ApplicationStatus, type LifecycleFacts } from './lifecycle'

// One application with everything the rules need, or null if it isn't this
// firm's. Every child query is scoped by the application that was just matched.
export async function loadApplication(context: StaffContext, id: string) {
  const { data: application } = await supabaseAdmin
    .from('notarytrack_applications')
    .select('*, client:notarytrack_clients(id, full_name, email, phone, client_type, company_name), service:notarytrack_services(id, name, category, required_documents, witnesses_required)')
    .eq('id', id)
    .eq('tenant_id', context.tenantId)
    .maybeSingle()
  if (!application) return null

  const child = (table: string, order: string) =>
    supabaseAdmin.from(table).select('*').eq('application_id', application.id).eq('tenant_id', context.tenantId).order(order)
  const [documents, signatories, checks, notaries] = await Promise.all([
    child('notarytrack_documents', 'created_at'),
    child('notarytrack_signatories', 'created_at'),
    child('notarytrack_identity_checks', 'checked_at'),
    supabaseAdmin.from('notarytrack_notary_profiles').select('id, user_id, status, expires_on').eq('tenant_id', context.tenantId),
  ])
  const failed = documents.error || signatories.error || checks.error || notaries.error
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
    usableNotaryIds: usable.map((n) => n.id),
    facts,
    canSeeIdentification,
  }
}
