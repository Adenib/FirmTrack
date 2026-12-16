import { supabaseAdmin } from './context'

// References run FTN-<year>-0001 per firm. Two people creating at once would
// pick the same number; the unique index rejects one, which retries.
export async function insertApplication(tenantId: string, values: Record<string, unknown>) {
  const prefix = `FTN-${new Date().getFullYear()}-`
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: last } = await supabaseAdmin
      .from('notarytrack_applications')
      .select('reference')
      .eq('tenant_id', tenantId)
      .like('reference', `${prefix}%`)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    const next = (last ? Number(last.reference.slice(prefix.length)) : 0) + 1 + attempt

    const { data, error } = await supabaseAdmin
      .from('notarytrack_applications')
      .insert({ ...values, tenant_id: tenantId, reference: `${prefix}${String(next).padStart(4, '0')}` })
      .select('id, reference')
      .single()
    if (error?.code === '23505') continue
    if (error) return { error: error.message, status: 500 }
    return { application: data }
  }
  return { error: 'Could not allocate a reference. Try again', status: 409 }
}
