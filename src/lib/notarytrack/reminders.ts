// The daily run: tomorrow's appointments, and Notary appointments running out.
import { supabaseAdmin } from './context'
import { escapeHtml, sendEmail } from './email'
import { lagosDay } from './dashboard'
import { notify } from './notify'
import { hasActiveModule } from '@/lib/require-module'

// onlyTenant exists for tests, so they never email another firm's people.
export async function sendReminders(now = Date.now(), onlyTenant?: string) {
  const tomorrow = lagosDay(now + 86400000)
  const start = new Date(`${tomorrow}T00:00:00+01:00`)
  let bookings = supabaseAdmin
    .from('notarytrack_appointments')
    .select('tenant_id, application_id')
    .eq('status', 'confirmed')
    .gte('confirmed_at', start.toISOString())
    .lt('confirmed_at', new Date(start.getTime() + 86400000).toISOString())
  if (onlyTenant) bookings = bookings.eq('tenant_id', onlyTenant)
  const { data: due, error } = await bookings
  if (error) throw new Error(error.message)

  let appointments = 0
  for (const booking of due) {
    if (!(await hasActiveModule(booking.tenant_id, 'notarytrack'))) continue
    // A second run on the same day sends nothing again.
    const { count } = await supabaseAdmin
      .from('notarytrack_audit_log')
      .select('id', { count: 'exact', head: true })
      .eq('application_id', booking.application_id)
      .eq('event_type', 'email_appointment_reminder')
      .gte('created_at', new Date(now - 20 * 3600000).toISOString())
    if (count) continue
    await notify(booking.tenant_id, booking.application_id, 'appointment_reminder')
    appointments++
  }

  // Sent 30 and 7 days ahead only, rather than every day of the last month.
  const days = [7, 30].map((n) => lagosDay(now + n * 86400000))
  let profiles = supabaseAdmin
    .from('notarytrack_notary_profiles')
    .select('tenant_id, user_id, expires_on')
    .eq('status', 'active')
    .in('expires_on', days)
  if (onlyTenant) profiles = profiles.eq('tenant_id', onlyTenant)
  const { data: expiring, error: profileError } = await profiles
  if (profileError) throw new Error(profileError.message)

  let credentials = 0
  for (const profile of expiring) {
    if (!(await hasActiveModule(profile.tenant_id, 'notarytrack'))) continue
    const [{ data: firm }, { data: people }] = await Promise.all([
      supabaseAdmin.from('organizations').select('name').eq('id', profile.tenant_id).single(),
      supabaseAdmin.from('users').select('id, email, full_name, role').eq('tenant_id', profile.tenant_id).neq('is_active', false),
    ])
    const notary = people?.find((u) => u.id === profile.user_id)
    const text = `The Notary appointment of ${notary?.full_name || notary?.email || 'a Notary'} expires on ${profile.expires_on}. Applications cannot be approved or notarised by them after that.`
    for (const person of people || []) {
      if (person.id !== profile.user_id && !['owner', 'admin'].includes(person.role)) continue
      await sendEmail({
        to: person.email, fromName: firm?.name || 'FirmTrack', subject: 'Notary appointment expiring', html: `<p>${escapeHtml(text)}</p>`,
      })
    }
    credentials++
  }
  return { appointments, credentials }
}
