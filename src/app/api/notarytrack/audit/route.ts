import { NextResponse } from 'next/server'
import { getStaffContext, supabaseAdmin } from '@/lib/notarytrack/context'

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

// The firm's history, newest first. Owners and admins only: it includes the
// sign-in link requests of clients.
export async function GET(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const params = new URL(request.url).searchParams
  const limit = Math.min(Math.max(Number(params.get('limit')) || 100, 1), 500)
  const applicationId = params.get('application_id')
  const search = (params.get('event') || '').trim()

  let query = supabaseAdmin
    .from('notarytrack_audit_log')
    .select('id, application_id, entity_type, event_type, actor_type, actor_id, reason, metadata, created_at, row_hash')
    .eq('tenant_id', context.tenantId)
    // Sign-in link requests are rate limiting records, not history anyone reads.
    .neq('event_type', 'portal_link_requested')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (applicationId) query = query.eq('application_id', applicationId)
  if (search) query = query.ilike('event_type', `%${search.replace(/[\\%_]/g, '\\$&')}%`)

  const [log, staff] = await Promise.all([
    query,
    supabaseAdmin.from('users').select('id, full_name, email').eq('tenant_id', context.tenantId),
  ])
  if (log.error || staff.error) return bad((log.error || staff.error)!.message, 500)
  const names = new Map(staff.data.map((u) => [u.id, u.full_name || u.email]))

  const ids = [...new Set(log.data.map((e) => e.application_id).filter(Boolean))] as string[]
  const apps = ids.length
    ? await supabaseAdmin.from('notarytrack_applications').select('id, reference').eq('tenant_id', context.tenantId).in('id', ids)
    : { data: [] as { id: string; reference: string }[] }
  const refs = new Map((apps.data || []).map((a) => [a.id, a.reference]))

  return NextResponse.json({
    entries: log.data.map(({ actor_id, row_hash, ...e }) => ({
      ...e,
      reference: e.application_id ? refs.get(e.application_id) || null : null,
      actor: e.actor_type === 'staff' ? names.get(actor_id) || 'Former staff' : e.actor_type === 'client' ? 'Client' : 'System',
      hash: row_hash ? row_hash.slice(0, 12) : null,
    })),
  })
}
