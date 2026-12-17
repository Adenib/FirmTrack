// The single source of truth for "what tenant data exists and how it's
// related" -- used by both backup (export) and restore (import). Table
// order matches tests/helpers/test-client.ts's destroyTestTenant cleanup
// list, REVERSED (that list is children-first for delete; restore needs
// parents-first for insert), plus two tables that list omits
// (task_codes, ft_calendar_events) and document_versions/document_events
// (deliberately absent from the delete list since cascade handles them on
// delete, but restore has no cascade on create and must insert them
// explicitly).
//
// Deliberately excluded (not backed up/restored at all): microsoft_graph_tokens
// (OAuth refresh tokens -- meaningless across a restore, users just
// reconnect), agent_api_keys (desktop-agent keys tied to old installs),
// mfa_backup_codes (hashed one-time codes tied to an old MFA enrollment
// that won't exist on a freshly-created restored user anyway),
// vendor_portal_users (each row points at a login in the source org, and
// vendors have to be re-invited after a restore), support_requests and
// support_messages (restoring them would duplicate tickets in FirmTrack's
// own support queue), and ai_inbox_digest_runs / app_feedback_prompts
// (send and reminder bookkeeping).

export type TableConfig = {
  name: string
  // Most tables have their own uuid `id` primary key that gets a fresh
  // uuid on restore. billtrack_settings/doctrack_settings use tenant_id
  // itself as the primary key -- no separate id column to remap.
  idColumn: 'id' | null
  // Whether rows are found by a direct tenant_id column (the default) or
  // indirectly via a parent table's already-restored id set (only
  // document_versions needs this -- it has no tenant_id column at all).
  scope?: { via: string; parentIdColumn: string }
  // column name -> name of the table (already earlier in RESTORE_ORDER,
  // or 'users'/'organizations') whose id map remaps this column's value.
  fkColumns?: Record<string, string>
  // Same idea, but the column holds an array of ids rather than one.
  arrayFkColumns?: Record<string, string>
  // Columns holding an id whose table depends on a sibling column, with no
  // DB-level FK. Remapped from whichever earlier table owns the old id.
  polymorphicColumns?: string[]
  // Columns holding a path in the 'documents' storage bucket. The file is
  // copied under the restored org and the column rewritten to match.
  fileColumns?: string[]
  // JSON columns that embed ids of earlier rows; those ids are remapped.
  jsonColumns?: string[]
  // Columns emptied on restore because they point at a login in the source org.
  clearColumns?: string[]
  // uuid columns that are unique platform-wide: kept as they were unless the
  // source row still exists, in which case the copy gets a new value.
  regenerateOnClash?: string[]
}

export const RESTORE_ORDER: TableConfig[] = [
  { name: 'clients', idColumn: 'id' },
  { name: 'subscriptions', idColumn: 'id' },
  { name: 'accounttrack_currency_settings', idColumn: null, fkColumns: { enabled_by: 'users' } },
  { name: 'accounttrack_exchange_rates', idColumn: 'id', fkColumns: { created_by: 'users' } },
  { name: 'lawyer_categories', idColumn: 'id' },
  { name: 'lawyers', idColumn: 'id', fkColumns: { user_id: 'users', category_id: 'lawyer_categories' } },
  { name: 'lawyer_rates', idColumn: 'id', fkColumns: { lawyer_id: 'lawyers' } },
  { name: 'accounts_categories', idColumn: 'id' },
  { name: 'accounts_staff', idColumn: 'id', fkColumns: { user_id: 'users', category_id: 'accounts_categories' } },
  { name: 'task_codes', idColumn: 'id' },
  { name: 'ft_calendar_events', idColumn: 'id', fkColumns: { created_by: 'users', assigned_to: 'users' } },
  {
    name: 'matters',
    idColumn: 'id',
    fkColumns: { client_id: 'clients', responsible_lawyer: 'users', assigned_lawyer: 'users', rate_approved_by: 'users' },
    arrayFkColumns: { other_staff: 'users' },
  },
  { name: 'conflict_checks', idColumn: 'id', fkColumns: { matter_id: 'matters', searched_by: 'users' } },
  { name: 'documents', idColumn: 'id', fkColumns: { matter_id: 'matters', created_by: 'users' } },
  {
    name: 'document_versions',
    idColumn: 'id',
    scope: { via: 'documents', parentIdColumn: 'document_id' },
    fkColumns: { document_id: 'documents', uploaded_by: 'users' },
  },
  { name: 'document_events', idColumn: 'id', fkColumns: { document_id: 'documents', user_id: 'users' } },
  { name: 'chart_of_accounts', idColumn: 'id' },
  { name: 'journal_entries', idColumn: 'id', fkColumns: { created_by: 'users' } },
  {
    name: 'journal_lines',
    idColumn: 'id',
    fkColumns: { journal_entry_id: 'journal_entries', account_id: 'chart_of_accounts', matter_id: 'matters', lawyer_id: 'lawyers' },
  },
  { name: 'accounting_periods', idColumn: 'id', fkColumns: { closed_by: 'users', closing_entry_id: 'journal_entries', revaluation_entry_id: 'journal_entries' } },
  { name: 'invoices', idColumn: 'id', fkColumns: { matter_id: 'matters', created_by: 'users', reminders_paused_by: 'users' } },
  { name: 'disbursements', idColumn: 'id', fkColumns: { matter_id: 'matters', lawyer_id: 'lawyers', invoice_id: 'invoices', created_by: 'users' } },
  { name: 'trust_ledger_entries', idColumn: 'id', fkColumns: { matter_id: 'matters', created_by: 'users' } },
  { name: 'invoice_reminders', idColumn: 'id', fkColumns: { invoice_id: 'invoices' } },
  { name: 'billtrack_settings', idColumn: null },
  { name: 'doctrack_settings', idColumn: null },
  {
    name: 'time_entries',
    idColumn: 'id',
    fkColumns: { user_id: 'users', lawyer_id: 'lawyers', matter_id: 'matters', task_code_id: 'task_codes', created_by: 'users', invoice_id: 'invoices', calendar_event_id: 'ft_calendar_events' },
  },
  { name: 'activity_log', idColumn: 'id', fkColumns: { user_id: 'users', converted_to_entry_id: 'time_entries' } },
  { name: 'budgets', idColumn: 'id', fkColumns: { lawyer_id: 'lawyers', matter_id: 'matters', created_by: 'users' } },
  { name: 'payroll_salaries', idColumn: 'id', fkColumns: { user_id: 'users', created_by: 'users' } },
  { name: 'payroll_runs', idColumn: 'id', fkColumns: { created_by: 'users', posted_by: 'users' } },
  { name: 'payroll_line_items', idColumn: 'id', fkColumns: { payroll_run_id: 'payroll_runs', user_id: 'users' } },
  { name: 'leave_types', idColumn: 'id' },
  { name: 'requests', idColumn: 'id', fkColumns: { user_id: 'users', reviewed_by: 'users', paid_in_payroll_run_id: 'payroll_runs' } },
  { name: 'tasks', idColumn: 'id', fkColumns: { matter_id: 'matters', created_by: 'users', assigned_to: 'users' } },
  { name: 'performance_evaluations', idColumn: 'id', fkColumns: { staff_user_id: 'users', reviewer_user_id: 'users' } },
  { name: 'office_locations', idColumn: 'id' },
  { name: 'attendance_records', idColumn: 'id', fkColumns: { user_id: 'users' } },
  { name: 'security_audit_log', idColumn: 'id', fkColumns: { user_id: 'users' } },

  // ProcureTrack and AssetTrack. 'departments' and 'vendors' come first
  // because both modules point at them.
  { name: 'departments', idColumn: 'id', fkColumns: { manager_id: 'users' } },
  { name: 'vendors', idColumn: 'id', fkColumns: { created_by: 'users' } },
  { name: 'vendor_documents', idColumn: 'id', fkColumns: { vendor_id: 'vendors', uploaded_by: 'users' }, fileColumns: ['storage_path'] },
  { name: 'assettrack_assets', idColumn: 'id', fkColumns: { assigned_to: 'users', created_by: 'users' } },
  { name: 'assettrack_tickets', idColumn: 'id', fkColumns: { asset_id: 'assettrack_assets', reported_by: 'users', decision_by: 'users', vendor_id: 'vendors' } },
  { name: 'assettrack_ticket_events', idColumn: 'id', fkColumns: { ticket_id: 'assettrack_tickets', user_id: 'users' } },
  { name: 'assettrack_sync_settings', idColumn: null, fkColumns: { last_synced_by: 'users' } },
  { name: 'procuretrack_catalog_items', idColumn: 'id', fkColumns: { preferred_vendor_id: 'vendors' } },
  { name: 'procuretrack_budgets', idColumn: 'id', fkColumns: { department_id: 'departments', created_by: 'users' } },
  { name: 'procuretrack_requisitions', idColumn: 'id', fkColumns: { requested_by: 'users', department_id: 'departments', catalog_item_id: 'procuretrack_catalog_items' } },
  { name: 'procuretrack_approval_rules', idColumn: 'id', fkColumns: { department_id: 'departments' } },
  { name: 'procuretrack_approvals', idColumn: 'id', fkColumns: { requisition_id: 'procuretrack_requisitions', decided_by: 'users' } },
  { name: 'procuretrack_rfqs', idColumn: 'id', fkColumns: { requisition_id: 'procuretrack_requisitions', created_by: 'users' } },
  { name: 'procuretrack_rfq_vendors', idColumn: 'id', fkColumns: { rfq_id: 'procuretrack_rfqs', vendor_id: 'vendors' } },
  { name: 'procuretrack_rfq_quotes', idColumn: 'id', fkColumns: { rfq_id: 'procuretrack_rfqs', vendor_id: 'vendors' }, fileColumns: ['attachment_path'] },
  { name: 'procuretrack_purchase_orders', idColumn: 'id', fkColumns: { requisition_id: 'procuretrack_requisitions', vendor_id: 'vendors', department_id: 'departments', created_by: 'users' } },
  { name: 'procuretrack_po_lines', idColumn: 'id', fkColumns: { po_id: 'procuretrack_purchase_orders', catalog_item_id: 'procuretrack_catalog_items' } },
  { name: 'procuretrack_po_amendments', idColumn: 'id', fkColumns: { po_id: 'procuretrack_purchase_orders', created_by: 'users' } },
  { name: 'procuretrack_goods_receipts', idColumn: 'id', fkColumns: { po_id: 'procuretrack_purchase_orders', received_by: 'users' } },
  { name: 'procuretrack_goods_receipt_lines', idColumn: 'id', fkColumns: { grn_id: 'procuretrack_goods_receipts', po_line_id: 'procuretrack_po_lines' } },
  { name: 'procuretrack_contracts', idColumn: 'id', fkColumns: { vendor_id: 'vendors', created_by: 'users' }, fileColumns: ['document_path'] },
  { name: 'procuretrack_invoices', idColumn: 'id', fkColumns: { po_id: 'procuretrack_purchase_orders', vendor_id: 'vendors', created_by: 'users' }, fileColumns: ['attachment_path'] },
  { name: 'procuretrack_invoice_lines', idColumn: 'id', fkColumns: { invoice_id: 'procuretrack_invoices', po_line_id: 'procuretrack_po_lines' } },
  { name: 'procuretrack_payments', idColumn: 'id', fkColumns: { invoice_id: 'procuretrack_invoices', paid_by: 'users', journal_entry_id: 'journal_entries' } },
  { name: 'procuretrack_audit_log', idColumn: 'id', fkColumns: { user_id: 'users' }, polymorphicColumns: ['document_id'] },

  // Accounting and matters.
  { name: 'accounts', idColumn: 'id' },
  { name: 'transactions', idColumn: 'id', fkColumns: { account_id: 'accounts', created_by: 'users' } },
  { name: 'bills', idColumn: 'id', fkColumns: { created_by: 'users' } },
  { name: 'exchange_rates', idColumn: 'id', polymorphicColumns: ['set_by'] },
  { name: 'internal_cost_rates', idColumn: 'id', fkColumns: { lawyer_id: 'lawyers', category_id: 'lawyer_categories', created_by: 'users' } },
  { name: 'bank_statement_imports', idColumn: 'id', fkColumns: { account_id: 'chart_of_accounts', imported_by: 'users' } },
  { name: 'bank_statement_lines', idColumn: 'id', fkColumns: { import_id: 'bank_statement_imports', matched_journal_line_id: 'journal_lines', matched_by: 'users' } },
  { name: 'recurring_transaction_templates', idColumn: 'id', fkColumns: { created_by: 'users' }, jsonColumns: ['payload'] },
  { name: 'matter_lawyers', idColumn: 'id', fkColumns: { matter_id: 'matters', user_id: 'users' } },
  { name: 'matter_workflow_history', idColumn: 'id', fkColumns: { matter_id: 'matters', changed_by: 'users' } },

  // People and HR.
  { name: 'employees', idColumn: 'id', fkColumns: { user_id: 'users' } },
  { name: 'leave_requests', idColumn: 'id', fkColumns: { employee_id: 'employees', approved_by: 'users' } },
  { name: 'wfh_activity_checks', idColumn: 'id', fkColumns: { user_id: 'users', attendance_record_id: 'attendance_records' } },
  { name: 'movements', idColumn: 'id', fkColumns: { user_id: 'users' } },
  { name: 'timetrack_settings', idColumn: null },
  { name: 'app_evaluation_entries', idColumn: 'id', fkColumns: { user_id: 'users' } },
  { name: 'app_evaluation_scorecards', idColumn: 'id', fkColumns: { evaluator_user_id: 'users' } },
  { name: 'app_feedback', idColumn: 'id', fkColumns: { user_id: 'users' } },
  { name: 'audit_logs', idColumn: 'id', fkColumns: { user_id: 'users' }, polymorphicColumns: ['record_id'] },

  // AITrack.
  { name: 'ai_playbooks', idColumn: 'id', fkColumns: { created_by: 'users' } },
  { name: 'ai_document_drafts', idColumn: 'id', fkColumns: { matter_id: 'matters', created_by: 'users' } },
  { name: 'ai_document_reviews', idColumn: 'id', fkColumns: { document_id: 'documents', document_version_id: 'document_versions', playbook_id: 'ai_playbooks', reviewed_by: 'users' } },
  { name: 'ai_research_memos', idColumn: 'id', fkColumns: { matter_id: 'matters', created_by: 'users' } },
  { name: 'ai_expert_agents', idColumn: 'id', fkColumns: { created_by: 'users' } },
  { name: 'ai_expert_agent_messages', idColumn: 'id', fkColumns: { agent_id: 'ai_expert_agents', user_id: 'users' } },
  { name: 'ai_tabular_reviews', idColumn: 'id', fkColumns: { created_by: 'users' } },
  { name: 'ai_tabular_review_rows', idColumn: 'id', fkColumns: { tabular_review_id: 'ai_tabular_reviews', document_id: 'documents' } },
  { name: 'ai_usage_log', idColumn: 'id' },

  // NotaryTrack. Portal clients register again after a restore.
  { name: 'notarytrack_settings', idColumn: 'id' },
  { name: 'notarytrack_notary_profiles', idColumn: 'id', fkColumns: { user_id: 'users', verified_by: 'users' }, fileColumns: ['evidence_path'] },
  { name: 'notarytrack_availability', idColumn: 'id', fkColumns: { notary_id: 'notarytrack_notary_profiles' } },
  { name: 'notarytrack_time_off', idColumn: 'id', fkColumns: { notary_id: 'notarytrack_notary_profiles' } },
  { name: 'notarytrack_services', idColumn: 'id' },
  { name: 'notarytrack_clients', idColumn: 'id', clearColumns: ['auth_user_id'] },
  { name: 'notarytrack_applications', idColumn: 'id', fkColumns: { client_id: 'notarytrack_clients', service_id: 'notarytrack_services', notary_id: 'notarytrack_notary_profiles', fee_waived_by: 'users', created_by: 'users' } },
  { name: 'notarytrack_cases', idColumn: 'id', fkColumns: { application_id: 'notarytrack_applications', raised_by_client_id: 'notarytrack_clients', assigned_to: 'users', opened_by: 'users', resolved_by: 'users' } },
  { name: 'notarytrack_case_notes', idColumn: 'id', fkColumns: { case_id: 'notarytrack_cases', author_id: 'users' } },
  { name: 'notarytrack_documents', idColumn: 'id', fkColumns: { application_id: 'notarytrack_applications', uploaded_by: 'users' }, fileColumns: ['storage_path'] },
  { name: 'notarytrack_signatories', idColumn: 'id', fkColumns: { application_id: 'notarytrack_applications' } },
  { name: 'notarytrack_identity_checks', idColumn: 'id', fkColumns: { application_id: 'notarytrack_applications', signatory_id: 'notarytrack_signatories', checked_by: 'users' } },
  { name: 'notarytrack_appointments', idColumn: 'id', fkColumns: { application_id: 'notarytrack_applications', notary_id: 'notarytrack_notary_profiles' } },
  { name: 'notarytrack_payments', idColumn: 'id', fkColumns: { application_id: 'notarytrack_applications', reverses_id: 'notarytrack_payments', recorded_by: 'users' } },
  { name: 'notarytrack_notarial_acts', idColumn: 'id', fkColumns: { application_id: 'notarytrack_applications', notary_id: 'notarytrack_notary_profiles', recorded_by: 'users' } },
  { name: 'notarytrack_certificates', idColumn: 'id', fkColumns: { application_id: 'notarytrack_applications', document_id: 'notarytrack_documents', issued_by: 'users' }, regenerateOnClash: ['verification_token'] },
  // The restored log is chained afresh by its trigger, which also builds the
  // firm's notarytrack_audit_heads row, so that table is not backed up.
  { name: 'notarytrack_audit_log', idColumn: 'id', polymorphicColumns: ['application_id', 'entity_id', 'actor_id'] },
]

// journal_entries.source_id and ft_calendar_events.linked_id are
// polymorphic (their target table depends on a sibling column,
// source_type/linked_module) and neither has a real DB-level FK
// constraint -- left unmapped on restore (historical/informational only,
// won't fail an insert) rather than special-cased per source/module type.
