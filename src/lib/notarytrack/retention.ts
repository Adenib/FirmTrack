import { supabaseAdmin } from './context'

// Applications in these states are finished; the retention clock starts then.
const CLOSED = ['completed', 'rejected', 'cancelled']

export const retentionCutoff = (years: number, now = Date.now()) => {
  const cutoff = new Date(now)
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - years)
  return cutoff.toISOString()
}

// Finished applications older than the firm's retention period that still hold
// files. Nothing is removed here: this is the list for an owner to approve.
export async function dueForPurge(tenantId: string, years: number) {
  const cutoff = retentionCutoff(years)
  const { data, error } = await supabaseAdmin
    .from('notarytrack_applications')
    .select('id, reference, status, completed_at, updated_at, client:notarytrack_clients(full_name), service:notarytrack_services(name)')
    .eq('tenant_id', tenantId)
    .in('status', CLOSED)
    .order('updated_at')
    .limit(2000)
  if (error) throw new Error(error.message)
  const aged = data.filter((a) => (a.completed_at || a.updated_at) < cutoff)
  if (aged.length === 0) return []

  const files: { application_id: string; storage_path: string }[] = []
  const ids = aged.map((a) => a.id)
  for (let i = 0; i < ids.length; i += 200) {
    const { data: docs, error: docError } = await supabaseAdmin
      .from('notarytrack_documents')
      .select('application_id, storage_path')
      .eq('tenant_id', tenantId)
      .is('purged_at', null)
      .in('application_id', ids.slice(i, i + 200))
    if (docError) throw new Error(docError.message)
    files.push(...docs)
  }
  return aged
    .map((a) => ({
      id: a.id,
      reference: a.reference,
      status: a.status,
      closed_on: (a.completed_at || a.updated_at).slice(0, 10),
      client: (a.client as unknown as { full_name: string } | null)?.full_name || '',
      service: (a.service as unknown as { name: string } | null)?.name || '',
      files: files.filter((f) => f.application_id === a.id).map((f) => f.storage_path),
    }))
    .filter((a) => a.files.length > 0)
}
