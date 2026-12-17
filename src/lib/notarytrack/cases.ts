import { supabaseAdmin } from './context'

export const CASE_KINDS = ['complaint', 'exception'] as const
export const CASE_STATUSES = ['open', 'investigating', 'resolved', 'dismissed'] as const
export const CASE_PRIORITIES = ['low', 'normal', 'high'] as const
export const CLOSED = ['resolved', 'dismissed']

type NewCase = {
  tenantId: string
  kind: (typeof CASE_KINDS)[number]
  title: string
  description?: string | null
  category?: string | null
  priority?: (typeof CASE_PRIORITIES)[number]
  applicationId?: string | null
  source: 'staff' | 'client'
  openedBy?: string | null
  raisedByClientId?: string | null
}

// Opens a case with the next reference (CASE-0001...). Two cases opened at the
// same moment can pick the same number; the unique index rejects one, which
// then tries again.
export async function openCase(input: NewCase) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { count, error: countError } = await supabaseAdmin
      .from('notarytrack_cases').select('id', { count: 'exact', head: true }).eq('tenant_id', input.tenantId)
    if (countError) throw new Error(countError.message)
    const reference = `CASE-${String((count ?? 0) + 1 + attempt).padStart(4, '0')}`
    const { data, error } = await supabaseAdmin
      .from('notarytrack_cases')
      .insert({
        tenant_id: input.tenantId, reference, kind: input.kind, title: input.title,
        description: input.description || null, category: input.category || null,
        priority: input.priority || 'normal', application_id: input.applicationId || null,
        source: input.source, opened_by: input.openedBy || null, raised_by_client_id: input.raisedByClientId || null,
      })
      .select('id, reference')
      .single()
    if (error?.code === '23505') continue
    if (error) throw new Error(error.message)
    return data
  }
  throw new Error('Could not number the case. Try again')
}
