import { supabaseAdmin } from './context'
import { findFirm } from './portal'

// What the public may see of a firm's Notaries: only those the firm has
// chosen to list, who are active and in date. No email, phone or user id.
export async function loadDirectory(slug: string) {
  const firm = await findFirm(slug)
  if (!firm) return null
  const { data: settings } = await supabaseAdmin
    .from('notarytrack_settings').select('directory_enabled, directory_intro').eq('tenant_id', firm.id).maybeSingle()
  if (settings?.directory_enabled !== true) return null

  const today = new Date().toISOString().slice(0, 10)
  const [profiles, services] = await Promise.all([
    supabaseAdmin.from('notarytrack_notary_profiles')
      .select('user_id, registration_number, state, appointment_date, expires_on, public_bio')
      .eq('tenant_id', firm.id).eq('status', 'active').eq('listed_publicly', true),
    supabaseAdmin.from('notarytrack_services').select('name, category, description, fee, currency')
      .eq('tenant_id', firm.id).eq('is_active', true).order('category').order('name'),
  ])
  if (profiles.error || services.error) throw new Error((profiles.error || services.error)!.message)

  const current = profiles.data.filter((p) => !p.expires_on || p.expires_on >= today)
  const { data: users } = current.length
    ? await supabaseAdmin.from('users').select('id, full_name').in('id', current.map((p) => p.user_id))
    : { data: [] as { id: string; full_name: string | null }[] }
  const names = new Map((users || []).map((u) => [u.id, u.full_name]))

  return {
    firm,
    intro: settings.directory_intro as string | null,
    notaries: current
      .map((p) => ({
        name: names.get(p.user_id) || 'Notary',
        registrationNumber: p.registration_number as string,
        state: p.state as string | null,
        appointedOn: p.appointment_date as string | null,
        bio: p.public_bio as string | null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    services: services.data,
  }
}
