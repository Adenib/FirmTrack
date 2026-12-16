import type { SupabaseClient } from '@supabase/supabase-js'
import { listStorageFiles } from '@/lib/storage/list-files'

// Mirrors tests/helpers/test-client.ts's destroyTestTenant: an explicit
// ordered delete rather than relying on cascade behavior, since several of
// these tables predate this repo's migration history and some FKs are
// intentionally ON DELETE SET NULL (e.g. assettrack_tickets.asset_id) so a
// plain cascade from `organizations` would silently leave ticket history
// pointing at nothing deleted, while others simply don't cascade at all.
const TABLES_IN_ORDER = [
  'invoice_reminders',
  'billtrack_settings',
  'doctrack_settings',
  'attendance_records',
  'office_locations',
  'performance_evaluations',
  'tasks',
  'requests',
  'payroll_line_items',
  'payroll_runs',
  'payroll_salaries',
  'leave_types',
  // bank_statement_imports.account_id -> chart_of_accounts and
  // bank_statement_lines.matched_journal_line_id -> journal_lines both have
  // no cascade, so this must be cleared before both below. bank_statement_lines
  // itself cascades from bank_statement_imports via ON DELETE CASCADE.
  'bank_statement_imports',
  'journal_lines',
  'journal_entries',
  'accounting_periods',
  'budgets',
  'activity_log',
  'time_entries',
  'disbursements',
  'invoices',
  'trust_ledger_entries',
  'chart_of_accounts',
  'security_audit_log',
  'ai_inbox_digest_runs',
  'ai_expert_agent_messages',
  'ai_expert_agents',
  'mfa_backup_codes',
  'agent_api_keys',
  'accounts_staff',
  'accounts_categories',
  'internal_cost_rates',
  'lawyer_rates',
  'lawyers',
  'lawyer_categories',
  'conflict_checks',
  'documents',
  'matters',
  'clients',
  'subscriptions',
  'recurring_transaction_templates',
  'assettrack_tickets',
  'assettrack_assets',
  'assettrack_sync_settings',
  // NotaryTrack -- children before parents. Documents, payments and the
  // audit log have DELETE revoked and go by cascade instead.
  'notarytrack_settings',
  'notarytrack_certificates',
  'notarytrack_notarial_acts',
  'notarytrack_appointments',
  'notarytrack_identity_checks',
  'notarytrack_signatories',
  'notarytrack_applications',
  'notarytrack_clients',
  'notarytrack_services',
  'notarytrack_notary_profiles',
  // ProcureTrack -- children before parents, and the whole block before
  // 'journal_entries' above (procuretrack_payments.journal_entry_id has no
  // cascade) and before 'users' below (procuretrack_requisitions.requested_by
  // is NOT NULL with no cascade). procuretrack_audit_log is NOT listed --
  // it has UPDATE/DELETE revoked from service_role, same as document_events,
  // and cleans up via its own tenant_id cascade once 'organizations' below
  // is deleted.
  'procuretrack_invoice_lines',
  'procuretrack_payments',
  'procuretrack_invoices',
  'procuretrack_goods_receipt_lines',
  'procuretrack_goods_receipts',
  'procuretrack_po_amendments',
  'procuretrack_po_lines',
  'procuretrack_purchase_orders',
  'procuretrack_rfq_quotes',
  'procuretrack_rfq_vendors',
  'procuretrack_rfqs',
  'procuretrack_approvals',
  'procuretrack_approval_rules',
  'procuretrack_requisitions',
  'procuretrack_budgets',
  'procuretrack_catalog_items',
  'procuretrack_contracts',
  'vendor_portal_users',
  'vendor_documents',
  // Shared with AssetTrack -- must come after every procuretrack table
  // above that references it without cascade (invoices, purchase_orders,
  // contracts).
  'vendors',
  'departments',
  'app_feedback',
  'app_feedback_prompts',
  'movements',
  'users',
]

const ATTACHMENT_BUCKETS = ['request-attachments', 'documents']

export type DeleteOrganizationResult = {
  tableErrors: { table: string; message: string }[]
  userDeleteErrors: { userId: string; message: string }[]
}

// Attachment buckets are nested (some more than one folder deep) and logos
// are flat; both live under {tenantId}/, so one recursive sweep covers them.
async function destroyFiles(supabaseAdmin: SupabaseClient, tenantId: string, bucket: string) {
  const paths = await listStorageFiles(supabaseAdmin, bucket, tenantId)
  for (let i = 0; i < paths.length; i += 1000) {
    const { error } = await supabaseAdmin.storage.from(bucket).remove(paths.slice(i, i + 1000))
    if (error) throw new Error(error.message)
  }
}

// Deletes every row belonging to this organization across every known
// tenant-scoped table, its storage attachments, its auth users, and
// finally the organization row itself. Best-effort: a failure on one
// table/user doesn't abort the rest, and every failure is returned to the
// caller instead of being swallowed.
export async function deleteOrganization(
  supabaseAdmin: SupabaseClient,
  orgId: string
): Promise<DeleteOrganizationResult> {
  const result: DeleteOrganizationResult = { tableErrors: [], userDeleteErrors: [] }

  const { data: users } = await supabaseAdmin.from('users').select('id').eq('tenant_id', orgId)
  const userIds = (users || []).map((u) => u.id)

  // Vendor portal accounts are a separate Supabase Auth identity space
  // (never rows in public.users), so they need their own auth cleanup --
  // the loop above would otherwise miss them entirely and leave orphaned
  // auth.users rows behind after this organization is gone.
  const { data: vendorPortalUsers } = await supabaseAdmin
    .from('vendor_portal_users')
    .select('auth_user_id')
    .eq('tenant_id', orgId)
    .not('auth_user_id', 'is', null)
  const vendorAuthUserIds = (vendorPortalUsers || []).map((v) => v.auth_user_id as string)

  // NotaryTrack clients likewise, except that one person can be a client of
  // several firms with a single login -- only remove logins no one else uses.
  const { data: notaryClients } = await supabaseAdmin
    .from('notarytrack_clients')
    .select('auth_user_id')
    .eq('tenant_id', orgId)
    .not('auth_user_id', 'is', null)
  const notaryAuthUserIds: string[] = []
  for (const { auth_user_id } of notaryClients || []) {
    const { count } = await supabaseAdmin
      .from('notarytrack_clients')
      .select('id', { count: 'exact', head: true })
      .eq('auth_user_id', auth_user_id)
      .neq('tenant_id', orgId)
    if (count === 0) notaryAuthUserIds.push(auth_user_id as string)
  }

  for (const bucket of [...ATTACHMENT_BUCKETS, 'logos']) {
    await destroyFiles(supabaseAdmin, orgId, bucket).catch((e: Error) => {
      result.tableErrors.push({ table: `storage(${bucket})`, message: e.message })
    })
  }

  for (const table of TABLES_IN_ORDER) {
    const { error } = await supabaseAdmin.from(table).delete().eq('tenant_id', orgId)
    if (error) result.tableErrors.push({ table, message: error.message })
  }

  for (const userId of [...userIds, ...vendorAuthUserIds, ...notaryAuthUserIds]) {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId)
    if (error) result.userDeleteErrors.push({ userId, message: error.message })
  }

  const { error: orgError } = await supabaseAdmin.from('organizations').delete().eq('id', orgId)
  if (orgError) result.tableErrors.push({ table: 'organizations', message: orgError.message })

  return result
}
