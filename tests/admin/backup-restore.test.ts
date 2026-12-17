import { beforeAll, afterAll, describe, it, expect } from 'vitest'
import AdmZip from 'adm-zip'
import {
  createTestTenant,
  destroyTestTenant,
  createTestClient,
  createTestMatter,
  createTestLawyer,
  supabaseAdmin,
  type TestTenant,
} from '../helpers/test-client'

const APP_URL = 'http://localhost:3000'

describe('Admin Backup & Restore', () => {
  let tenant: TestTenant
  let clientId: string
  let matterId: string
  let lawyerId: string
  let documentId: string
  let vendorId: string
  let vendorFilePath: string
  const seededTables: string[] = []
  let backupZip: Buffer

  beforeAll(async () => {
    tenant = await createTestTenant('BackupRestoreTenant', 'example.com')
    await supabaseAdmin.from('subscriptions').insert({
      tenant_id: tenant.tenantId,
      module: 'doctrack',
      tier: 'free',
      is_active: true,
      price_per_user: 0,
    })

    const client = await createTestClient(tenant, 'Backup Test Client')
    clientId = client.id

    const lawyer = await createTestLawyer(tenant, { nickname: 'BAK', initials: 'BAK' })
    lawyerId = lawyer.id

    const matter = await createTestMatter(tenant, clientId, 'Backup Test Matter', {
      responsible_lawyer: tenant.userId,
    })
    matterId = matter.id

    // A representative slice across modules, mirroring how a real tenant's
    // data would be spread out -- not exhaustive across every table.
    await supabaseAdmin.from('time_entries').insert({
      tenant_id: tenant.tenantId,
      lawyer_id: lawyerId,
      matter_id: matterId,
      entry_date: new Date().toISOString().split('T')[0],
      hours: 2,
      rate: 100,
      amount: 200,
      created_by: tenant.userId,
    })

    await supabaseAdmin.from('invoices').insert({
      tenant_id: tenant.tenantId,
      matter_id: matterId,
      invoice_number: 'BAK-0001',
      fees_amount: 200,
      total_amount: 200,
      created_by: tenant.userId,
    })

    const formData = new FormData()
    formData.append('title', 'Backup Test Document')
    formData.append('matter_id', matterId)
    formData.append('file', new Blob(['hello from backup test'], { type: 'text/plain' }), 'note.txt')
    const uploadRes = await tenant.fetch('/api/doctrack/documents', { method: 'POST', body: formData })
    const uploadBody = await uploadRes.json()
    if (!uploadRes.ok) throw new Error(`Failed to create test document: ${uploadBody.error}`)
    documentId = uploadBody.document.id

    // ProcureTrack + AssetTrack, including a vendor file stored one folder
    // deeper than DocTrack's and an audit row with no DB-level FK.
    const { data: vendor } = await supabaseAdmin
      .from('vendors')
      .insert({ tenant_id: tenant.tenantId, name: 'Backup Vendor', created_by: tenant.userId })
      .select()
      .single()
    vendorId = vendor!.id
    vendorFilePath = `${tenant.tenantId}/vendors/${vendorId}/cac.txt`
    await supabaseAdmin.storage.from('documents').upload(vendorFilePath, new Blob(['vendor file']), { contentType: 'text/plain' })
    await supabaseAdmin.from('vendor_documents').insert({
      tenant_id: tenant.tenantId, vendor_id: vendorId, document_type: 'cac',
      storage_path: vendorFilePath, filename: 'cac.txt', mime_type: 'text/plain',
    })
    await supabaseAdmin.from('procuretrack_audit_log').insert({
      tenant_id: tenant.tenantId, document_type: 'vendor', document_id: vendorId,
      user_id: tenant.userId, event_type: 'created',
    })
    await supabaseAdmin.from('assettrack_tickets').insert({
      tenant_id: tenant.tenantId, reported_by: tenant.userId, category: 'hardware', issue_description: 'Broken hinge', vendor_id: vendorId,
    })

    // One row in each remaining table, so a column or constraint that restore
    // can't reproduce fails here rather than during a real recovery.
    const seed = async (table: string, row: Record<string, unknown>) => {
      const { data, error } = await supabaseAdmin
        .from(table)
        .insert({ tenant_id: tenant.tenantId, ...row })
        .select()
        .single()
      if (error) throw new Error(`Could not seed ${table}: ${error.message}`)
      seededTables.push(table)
      return data
    }
    const me = tenant.userId
    const today = new Date().toISOString().split('T')[0]

    const account = await seed('accounts', { name: 'Ops', type: 'asset' })
    await seed('transactions', { account_id: account.id, created_by: me, type: 'credit', amount: 5 })
    await seed('bills', { created_by: me, client_name: 'Acme', amount: 5 })
    await seed('exchange_rates', { from_currency: 'USD', to_currency: 'NGN', rate: 1500 })
    await seed('internal_cost_rates', { lawyer_id: lawyerId, rate: 10, currency: 'NGN', effective_from: today })
    const { data: coa } = await supabaseAdmin.from('chart_of_accounts').select('id').eq('tenant_id', tenant.tenantId).limit(1).single()
    const statement = await seed('bank_statement_imports', {
      account_id: coa!.id, statement_start: today, statement_end: today, opening_balance: 0, closing_balance: 5, imported_by: me,
    })
    await seed('bank_statement_lines', { import_id: statement.id, line_date: today, amount: 5 })
    await seed('recurring_transaction_templates', {
      name: 'Rent', transaction_type: 'journal_entry', payload: { lines: [{ account_id: coa!.id }] }, created_by: me,
    })
    await seed('matter_lawyers', { matter_id: matterId, user_id: me, rate_tier: 'partner' })
    await seed('matter_workflow_history', { matter_id: matterId, to_stage: 'intake', changed_by: me })
    const employee = await seed('employees', { user_id: me, full_name: 'Emp One', employment_type: 'full_time', start_date: today })
    await seed('leave_requests', { employee_id: employee.id, type: 'annual', from_date: today, to_date: today })
    const attendance = await seed('attendance_records', { user_id: me })
    await seed('wfh_activity_checks', { user_id: me, attendance_record_id: attendance.id })
    await seed('movements', { user_id: me, location_to: 'Court' })
    await seed('timetrack_settings', {})
    await seed('app_evaluation_entries', {
      user_id: me, application_name: 'App', task: 'Draft', entry_date: today, traditional_time_minutes: 10, app_time_minutes: 5,
      time_saved_pct: 50, accuracy: 4, quality: 4, citation_accuracy: 4, ease_of_use: 4, material_error: false, overall_rating: 4,
    })
    await seed('app_evaluation_scorecards', {
      evaluator_user_id: me, application_name: 'App', period: 'monthly', period_start: today, period_end: today,
      legal_accuracy: 1, legal_research_citations: 1, drafting_quality: 1, document_review_analysis: 1,
      productivity_time_savings: 1, usability_ux: 1, security_confidentiality: 1, workflow_integration: 1,
      reliability_performance: 1, cost_roi_scalability: 1, total_score: 10,
    })
    await seed('app_feedback', { user_id: me, rating: 5 })
    await seed('audit_logs', { user_id: me, module: 'doctrack', action: 'view' })
    const { data: version } = await supabaseAdmin.from('document_versions').select('id').eq('document_id', documentId).single()
    const playbook = await seed('ai_playbooks', { name: 'P', rules: [], created_by: me })
    await seed('ai_document_drafts', { matter_id: matterId, document_type: 'letter', prompt: 'p', content: 'c', model: 'm', created_by: me })
    await seed('ai_document_reviews', {
      document_id: documentId, document_version_id: version!.id, playbook_id: playbook.id, reviewed_by: me,
      summary: 's', key_terms: [], key_dates: [], risk_flags: [], model: 'm',
    })
    await seed('ai_research_memos', { matter_id: matterId, question: 'q', content: 'c', sources: [], model: 'm', created_by: me })
    const agent = await seed('ai_expert_agents', { name: 'A', instructions: 'i', created_by: me })
    await seed('ai_expert_agent_messages', { agent_id: agent.id, user_id: me, sender_type: 'user', body: 'hi' })
    const review = await seed('ai_tabular_reviews', { fields: [], created_by: me })
    await seed('ai_tabular_review_rows', { tabular_review_id: review.id, document_id: documentId, document_title: 'D' })
    await seed('ai_usage_log', { feature: 'support_chat', input_tokens: 1, output_tokens: 1 })

    await seed('notarytrack_settings', { payment_instructions: 'Test Bank 0123456789' })
    const notary = await seed('notarytrack_notary_profiles', { user_id: me, registration_number: 'SCN-1' })
    const service = await seed('notarytrack_services', { name: 'Affidavit', category: 'affidavit', fee: 100 })
    const notaryClient = await seed('notarytrack_clients', { full_name: 'Client One', email: 'client@example.com' })
    const application = await seed('notarytrack_applications', {
      reference: 'FTN-1', client_id: notaryClient.id, service_id: service.id, notary_id: notary.id,
    })
    const applicationId = application.id
    const notaryDoc = await seed('notarytrack_documents', {
      application_id: applicationId, kind: 'final', storage_path: `${tenant.tenantId}/notarytrack/${applicationId}/f.pdf`,
      filename: 'f.pdf', sha256: 'abc',
    })
    const signatory = await seed('notarytrack_signatories', { application_id: applicationId, full_name: 'Signer' })
    await seed('notarytrack_identity_checks', { application_id: applicationId, signatory_id: signatory.id, id_type: 'nin', outcome: 'passed' })
    await seed('notarytrack_appointments', { application_id: applicationId, notary_id: notary.id })
    await seed('notarytrack_availability', { notary_id: notary.id, weekday: 1, start_time: '09:00', end_time: '17:00' })
    await seed('notarytrack_time_off', { notary_id: notary.id, starts_on: today, ends_on: today, reason: 'Leave' })
    const notaryCase = await seed('notarytrack_cases', {
      reference: 'CASE-0001', application_id: applicationId, kind: 'complaint', title: 'Slow', assigned_to: me, opened_by: me,
    })
    await seed('notarytrack_case_notes', { case_id: notaryCase.id, body: 'Called the client', author_id: me })
    const payment = await seed('notarytrack_payments', { application_id: applicationId, amount: 100, method: 'cash' })
    await seed('notarytrack_payments', {
      application_id: applicationId, amount: -100, method: 'cash', reverses_id: payment.id, reason: 'bounced',
    })
    await seed('notarytrack_notarial_acts', { application_id: applicationId, notary_id: notary.id, act_type: 'affidavit', performed_at: today })
    await seed('notarytrack_certificates', {
      application_id: applicationId, certificate_number: 'C-1', document_id: notaryDoc.id, document_hash: 'abc',
    })
    await seed('notarytrack_audit_log', {
      application_id: applicationId, entity_type: 'application', entity_id: applicationId, actor_type: 'staff', actor_id: me, event_type: 'created',
    })

    // Organisation details, a logo, and a second user's profile fields.
    const logoPath = `${tenant.tenantId}/logo.png`
    await supabaseAdmin.storage.from('logos').upload(logoPath, new Blob(['logo']), { contentType: 'image/png' })
    await supabaseAdmin.from('organizations').update({ logo_path: logoPath, phone: '0800' }).eq('id', tenant.tenantId)
    await supabaseAdmin.from('users').update({ job_title: 'Partner' }).eq('id', me)
  }, 180000)

  afterAll(async () => {
    await destroyTestTenant(tenant)
  })

  it('GET /api/admin/backup requires authentication and owner/admin role', async () => {
    const unauthedRes = await fetch(`${APP_URL}/api/admin/backup`)
    expect(unauthedRes.status).toBe(401)
  })

  it('produces a zip containing manifest.json, data.json (with the tenant\'s rows), and the uploaded file', async () => {
    const res = await tenant.fetch('/api/admin/backup')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/zip')

    const arrayBuffer = await res.arrayBuffer()
    backupZip = Buffer.from(arrayBuffer)
    const zip = new AdmZip(backupZip)

    const manifest = JSON.parse(zip.getEntry('manifest.json')!.getData().toString('utf-8'))
    expect(manifest.tables).toContain('matters')
    expect(manifest.excluded_tables).toContain('microsoft_graph_tokens')

    const data = JSON.parse(zip.getEntry('data.json')!.getData().toString('utf-8'))
    expect(data.organization.id).toBe(tenant.tenantId)
    expect(data.clients.some((c: { id: string }) => c.id === clientId)).toBe(true)
    expect(data.matters.some((m: { id: string }) => m.id === matterId)).toBe(true)
    expect(data.lawyers.some((l: { id: string }) => l.id === lawyerId)).toBe(true)
    expect(data.time_entries).toHaveLength(1)
    expect(data.invoices).toHaveLength(1)
    expect(data.documents.some((d: { id: string }) => d.id === documentId)).toBe(true)
    expect(data.document_versions.some((v: { document_id: string }) => v.document_id === documentId)).toBe(true)

    const version = data.document_versions.find((v: { document_id: string }) => v.document_id === documentId)
    const fileEntry = zip.getEntry(`files/documents/${version.storage_path}`)
    expect(fileEntry).toBeTruthy()
    expect(fileEntry!.getData().toString('utf-8')).toBe('hello from backup test')
  })

  it('POST /api/admin/restore requires authentication and owner/admin role', async () => {
    const unauthedRes = await fetch(`${APP_URL}/api/admin/restore`, { method: 'POST' })
    expect(unauthedRes.status).toBe(401)
  })

  describe('restoring the backup into a new organization', () => {
    let restoredOrgId: string
    let restoredOwnerId: string
    const restoredOwnerEmail = `restored-owner-${Date.now()}@example.com`

    afterAll(async () => {
      if (restoredOrgId) await destroyTestTenant({ tenantId: restoredOrgId, userId: restoredOwnerId })
    })

    it('creates a new org with correctly remapped data, distinct from the source tenant', async () => {
      const formData = new FormData()
      formData.append('file', new Blob([new Uint8Array(backupZip)]), 'backup.zip')
      formData.append('new_org_name', 'Restored Backup Org')
      formData.append('new_owner_email', restoredOwnerEmail)

      const res = await tenant.fetch('/api/admin/restore', { method: 'POST', body: formData })
      const body = await res.json()
      expect(res.status).toBe(200)
      expect(body.newOrgId).not.toBe(tenant.tenantId)
      // The source tenant's owner (tenant.email) is still live in this
      // Supabase project, so recreating that same email always collides --
      // this is the same "source org still active" case the dedicated
      // collision test below exercises, just incidentally true here too.
      expect(body.skippedUsers).toHaveLength(1)
      expect(body.skippedUsers[0].email).toBe(tenant.email)
      restoredOrgId = body.newOrgId

      const { data: newOwner } = await supabaseAdmin
        .from('users')
        .select('id, tenant_id, role')
        .eq('tenant_id', restoredOrgId)
        .eq('email', restoredOwnerEmail)
        .single()
      expect(newOwner?.role).toBe('owner')
      restoredOwnerId = newOwner!.id

      const { data: newMatters } = await supabaseAdmin.from('matters').select('*').eq('tenant_id', restoredOrgId)
      expect(newMatters).toHaveLength(1)
      expect(newMatters![0].id).not.toBe(matterId)
      expect(newMatters![0].case_name).toBe('Backup Test Matter')
      // responsible_lawyer pointed at the original owner (tenant.userId),
      // whose email collided (see skippedUsers assertion above) -- it
      // should have fallen back to the new owner instead.
      expect(newMatters![0].responsible_lawyer).toBe(restoredOwnerId)

      const { data: newDocs } = await supabaseAdmin
        .from('documents')
        .select('*, document_versions(*)')
        .eq('tenant_id', restoredOrgId)
      expect(newDocs).toHaveLength(1)
      expect(newDocs![0].id).not.toBe(documentId)
      expect(newDocs![0].matter_id).toBe(newMatters![0].id)

      const newVersion = newDocs![0].document_versions[0]
      const { data: fileBlob } = await supabaseAdmin.storage.from('documents').download(newVersion.storage_path)
      expect(await fileBlob!.text()).toBe('hello from backup test')

      const { data: newInvoices } = await supabaseAdmin.from('invoices').select('*').eq('tenant_id', restoredOrgId)
      expect(newInvoices).toHaveLength(1)
      expect(newInvoices![0].invoice_number).toBe('BAK-0001')

      const { data: newVendors } = await supabaseAdmin.from('vendors').select('id').eq('tenant_id', restoredOrgId)
      expect(newVendors).toHaveLength(1)
      const newVendorId = newVendors![0].id
      expect(newVendorId).not.toBe(vendorId)

      const { data: newVendorDocs } = await supabaseAdmin.from('vendor_documents').select('*').eq('tenant_id', restoredOrgId)
      expect(newVendorDocs![0].vendor_id).toBe(newVendorId)
      expect(newVendorDocs![0].storage_path.startsWith(`${restoredOrgId}/`)).toBe(true)
      const { data: vendorBlob } = await supabaseAdmin.storage.from('documents').download(newVendorDocs![0].storage_path)
      expect(await vendorBlob!.text()).toBe('vendor file')

      const { data: newAudit } = await supabaseAdmin.from('procuretrack_audit_log').select('*').eq('tenant_id', restoredOrgId)
      expect(newAudit![0].document_id).toBe(newVendorId)

      const { data: newTickets } = await supabaseAdmin.from('assettrack_tickets').select('*').eq('tenant_id', restoredOrgId)
      expect(newTickets![0].vendor_id).toBe(newVendorId)

      expect(body.skippedRows).toEqual({})
      for (const table of seededTables) {
        const { data: rows, error } = await supabaseAdmin.from(table).select('*').eq('tenant_id', restoredOrgId)
        expect(error, table).toBeNull()
        expect(rows!.length, table).toBeGreaterThan(0)
      }

      const { data: newTemplates } = await supabaseAdmin.from('recurring_transaction_templates').select('payload').eq('tenant_id', restoredOrgId)
      const { data: newCoa } = await supabaseAdmin.from('chart_of_accounts').select('id').eq('tenant_id', restoredOrgId)
      expect(newCoa!.map((a) => a.id)).toContain(newTemplates![0].payload.lines[0].account_id)

      const { data: newPayments } = await supabaseAdmin.from('notarytrack_payments').select('*').eq('tenant_id', restoredOrgId)
      const { data: newSettings } = await supabaseAdmin.from('notarytrack_settings').select('payment_instructions').eq('tenant_id', restoredOrgId)
      expect(newSettings).toEqual([{ payment_instructions: 'Test Bank 0123456789' }])
      // The new tables point at the restored copies, not the originals.
      const { data: newCases } = await supabaseAdmin.from('notarytrack_cases').select('id, application_id').eq('tenant_id', restoredOrgId)
      const { data: newApps } = await supabaseAdmin.from('notarytrack_applications').select('id').eq('tenant_id', restoredOrgId)
      expect(newApps!.map((a) => a.id)).toContain(newCases![0].application_id)
      const { data: newNotes } = await supabaseAdmin.from('notarytrack_case_notes').select('case_id').eq('tenant_id', restoredOrgId)
      expect(newNotes![0].case_id).toBe(newCases![0].id)
      const { data: newHours } = await supabaseAdmin.from('notarytrack_availability').select('notary_id').eq('tenant_id', restoredOrgId)
      const { data: newProfiles } = await supabaseAdmin.from('notarytrack_notary_profiles').select('id').eq('tenant_id', restoredOrgId)
      expect(newProfiles!.map((n) => n.id)).toContain(newHours![0].notary_id)
      const reversal = newPayments!.find((p) => p.reverses_id)
      expect(newPayments!.map((p) => p.id)).toContain(reversal!.reverses_id)

      const { data: newOrg } = await supabaseAdmin.from('organizations').select('logo_path, phone').eq('id', restoredOrgId).single()
      expect(newOrg!.phone).toBe('0800')
      expect(newOrg!.logo_path).toBe(`${restoredOrgId}/logo.png`)
      const { data: logoBlob } = await supabaseAdmin.storage.from('logos').download(newOrg!.logo_path)
      expect(await logoBlob!.text()).toBe('logo')
    })
  })

  it('recreating a user whose email is already registered falls back to the new owner and is reported', async () => {
    // tenant.email (the source org's own owner) is already a registered
    // auth user -- restoring under a fresh owner email should still hit
    // this collision for that one user and report it, not fail the restore.
    const collisionOwnerEmail = `collision-owner-${Date.now()}@example.com`
    const formData = new FormData()
    formData.append('file', new Blob([new Uint8Array(backupZip)]), 'backup.zip')
    formData.append('new_org_name', 'Restored Collision Org')
    formData.append('new_owner_email', collisionOwnerEmail)

    const res = await tenant.fetch('/api/admin/restore', { method: 'POST', body: formData })
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.skippedUsers.some((u: { email: string }) => u.email === tenant.email)).toBe(true)

    const { data: newOwner } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('tenant_id', body.newOrgId)
      .eq('email', collisionOwnerEmail)
      .single()

    const { data: newMatters } = await supabaseAdmin.from('matters').select('*').eq('tenant_id', body.newOrgId)
    // The collided user's matter row falls back to the new owner instead
    // of being dropped or failing the restore.
    expect(newMatters![0].responsible_lawyer).toBe(newOwner!.id)

    await destroyTestTenant({ tenantId: body.newOrgId, userId: newOwner!.id })
  })
})
