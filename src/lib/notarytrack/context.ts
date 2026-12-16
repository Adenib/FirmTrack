import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { hasActiveModule } from '@/lib/require-module'

export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export type StaffContext = { userId: string; tenantId: string; role: string; canManage: boolean }

const fail = (error: string, status: number) => ({ response: NextResponse.json({ error }, { status }) })

// The single gate for NotaryTrack staff routes. The tables have RLS with no
// policies, so every read and write goes through the service role and MUST be
// filtered by the tenantId returned here.
export async function getStaffContext(
  opts: { manage?: boolean } = {}
): Promise<{ context: StaffContext; response?: undefined } | { response: NextResponse; context?: undefined }> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Not authenticated', 401)

  const { data: profile } = await supabaseAdmin.from('users').select('tenant_id, role, is_active').eq('id', user.id).single()
  if (!profile || profile.is_active === false) return fail('No profile', 403)
  if (!(await hasActiveModule(profile.tenant_id, 'notarytrack'))) {
    return fail('NotaryTrack is not active for this firm', 403)
  }

  const canManage = ['owner', 'admin'].includes(profile.role)
  if (opts.manage && !canManage) return fail('Owner/admin access required', 403)

  return { context: { userId: user.id, tenantId: profile.tenant_id, role: profile.role, canManage } }
}

export async function logStaffEvent(
  context: StaffContext,
  event: {
    entityType: string; entityId: string; eventType: string
    applicationId?: string; reason?: string; metadata?: Record<string, unknown>
  }
) {
  const { error } = await supabaseAdmin.from('notarytrack_audit_log').insert({
    tenant_id: context.tenantId,
    application_id: event.applicationId ?? null,
    entity_type: event.entityType,
    entity_id: event.entityId,
    actor_type: 'staff',
    actor_id: context.userId,
    event_type: event.eventType,
    reason: event.reason ?? null,
    metadata: event.metadata ?? {},
  })
  if (error) console.error('NotaryTrack audit log write failed:', error.message)
}
