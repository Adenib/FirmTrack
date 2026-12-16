// The client portal's gate. Portal clients are auth users with no row in
// public.users; everything they can reach is filtered by the firm in the URL
// and by their own client record.
import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { hasActiveModule } from '@/lib/require-module'
import { supabaseAdmin } from './context'
import { loadApplication } from './applications'

export type Firm = { id: string; name: string; slug: string }

export async function findFirm(slug: string): Promise<Firm | null> {
  const { data } = await supabaseAdmin
    .from('organizations')
    .select('id, name, slug, is_active')
    .eq('slug', slug)
    .maybeSingle()
  if (!data || data.is_active === false || !(await hasActiveModule(data.id, 'notarytrack'))) return null
  return { id: data.id, name: data.name, slug: data.slug }
}

// Staff and vendors keep their own sign-in; one identity is never both.
export async function isOtherKindOfUser(userId: string): Promise<boolean> {
  const results = await Promise.all([
    supabaseAdmin.from('users').select('id').eq('id', userId).limit(1),
    supabaseAdmin.from('vendor_portal_users').select('id').eq('auth_user_id', userId).limit(1),
    supabaseAdmin.from('platform_admins').select('id').eq('user_id', userId).limit(1),
  ])
  // Fails closed: an unreadable table counts as "yes".
  return results.some((r) => r.error || (r.data?.length ?? 0) > 0)
}

export type PortalClient = { id: string; full_name: string; email: string }
export type PortalSession = { firm: Firm; userId: string; email: string; client: PortalClient | null }

// The signed-in portal user for this firm, or null. Only a session opened from
// an emailed link counts: that is the proof they own the address, which a
// password session would not be.
export async function getPortalSession(firm: Firm): Promise<PortalSession | null> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return null
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  const methods = (aal?.currentAuthenticationMethods || []).map((m) => (typeof m === 'string' ? m : m.method))
  if (!methods.some((m) => m === 'otp' || m === 'magiclink')) return null
  if (await isOtherKindOfUser(user.id)) return null

  const email = user.email.toLowerCase()
  let { data: client } = await supabaseAdmin
    .from('notarytrack_clients')
    .select('id, full_name, email')
    .eq('tenant_id', firm.id)
    .eq('auth_user_id', user.id)
    .maybeSingle()
  if (!client) {
    // The firm may already have added this person by email.
    const { data: claimed } = await supabaseAdmin
      .from('notarytrack_clients')
      .update({ auth_user_id: user.id, updated_at: new Date().toISOString() })
      .eq('tenant_id', firm.id)
      .eq('email', email)
      .is('auth_user_id', null)
      .select('id, full_name, email')
      .maybeSingle()
    client = claimed
  }
  return { firm, userId: user.id, email, client }
}

const fail = (error: string, status: number) => ({ response: NextResponse.json({ error }, { status }) })

type Signed = PortalSession & { client: PortalClient }

export async function requireClient(
  slug: string
): Promise<{ session: Signed; response?: undefined } | { response: NextResponse; session?: undefined }> {
  const firm = await findFirm(slug)
  if (!firm) return fail('This portal is not available', 404)
  const session = await getPortalSession(firm)
  if (!session) return fail('Sign in to continue', 401)
  if (!session.client) return fail('Complete your details first', 403)
  return { session: { ...session, client: session.client } }
}

// One of the signed-in client's own applications, or null.
export async function loadOwnApplication(session: Signed, id: string) {
  const loaded = await loadApplication({ tenantId: session.firm.id, userId: session.userId, canManage: false }, id)
  return loaded && loaded.application.client_id === session.client.id ? loaded : null
}

export async function logClientEvent(
  session: PortalSession,
  event: { entityType: string; entityId: string; eventType: string; applicationId?: string; metadata?: Record<string, unknown> }
) {
  const { error } = await supabaseAdmin.from('notarytrack_audit_log').insert({
    tenant_id: session.firm.id,
    application_id: event.applicationId ?? null,
    entity_type: event.entityType,
    entity_id: event.entityId,
    actor_type: 'client',
    actor_id: session.userId,
    event_type: event.eventType,
    metadata: event.metadata ?? {},
  })
  if (error) console.error('NotaryTrack audit log write failed:', error.message)
}
