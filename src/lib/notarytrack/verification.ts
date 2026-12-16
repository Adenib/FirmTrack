import { supabaseAdmin } from './context'

// What anyone holding the link may see. Deliberately no client name, file name
// or withdrawal reason: add a field here only if the public may know it.
export async function lookupCertificate(token: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return null
  const { data: certificate } = await supabaseAdmin
    .from('notarytrack_certificates')
    .select('certificate_number, status, issued_at, document_hash, tenant_id, application_id')
    .eq('verification_token', token)
    .maybeSingle()
  if (!certificate) return null

  const [firm, application, act] = await Promise.all([
    supabaseAdmin.from('organizations').select('name').eq('id', certificate.tenant_id).single(),
    supabaseAdmin
      .from('notarytrack_applications')
      .select('reference, service:notarytrack_services(category)')
      .eq('id', certificate.application_id)
      .single(),
    supabaseAdmin
      .from('notarytrack_notarial_acts')
      .select('performed_at, enr_reference, notary:notarytrack_notary_profiles(registration_number, user_id)')
      .eq('application_id', certificate.application_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  const notary = act.data?.notary as unknown as { registration_number: string; user_id: string } | null
  const user = notary
    ? (await supabaseAdmin.from('users').select('full_name').eq('id', notary.user_id).maybeSingle()).data
    : null
  const service = application.data?.service as unknown as { category: string } | null

  return {
    certificateNumber: certificate.certificate_number as string,
    valid: certificate.status === 'valid',
    issuedAt: certificate.issued_at as string,
    documentHash: certificate.document_hash as string,
    firm: firm.data?.name || '',
    reference: application.data?.reference || '',
    category: service?.category || '',
    notaryName: user?.full_name || '',
    registrationNumber: notary?.registration_number || '',
    performedAt: (act.data?.performed_at as string) || null,
    enrReference: (act.data?.enr_reference as string) || null,
  }
}
