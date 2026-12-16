// Sends the emails for one event and notes each in the application's history.
// Routes call it with after(), and it never throws: a mail problem must not
// undo or delay what the person just did.
import { supabaseAdmin } from './context'
import { escapeHtml, sendEmail } from './email'
import { messagesFor, type Audience, type NotifyEvent } from './messages'
import { balanceDue } from './payments'

export const formatLagos = (at: string) =>
  `${new Date(at).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Lagos' })} (Nigerian time)`

export async function notify(tenantId: string, applicationId: string, event: NotifyEvent, actorId?: string) {
  try {
    const { data: a } = await supabaseAdmin
      .from('notarytrack_applications')
      .select('reference, fee, currency, fee_waived_reason, notary_id, client:notarytrack_clients(full_name, email), service:notarytrack_services(name)')
      .eq('id', applicationId)
      .eq('tenant_id', tenantId)
      .maybeSingle()
    if (!a) return
    const [firm, payments, appointments, profile, managers] = await Promise.all([
      supabaseAdmin.from('organizations').select('name, slug').eq('id', tenantId).single(),
      supabaseAdmin.from('notarytrack_payments').select('amount').eq('application_id', applicationId),
      supabaseAdmin.from('notarytrack_appointments').select('confirmed_at, office')
        .eq('application_id', applicationId).eq('status', 'confirmed').limit(1).maybeSingle(),
      a.notary_id
        ? supabaseAdmin.from('notarytrack_notary_profiles').select('user_id').eq('id', a.notary_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseAdmin.from('users').select('id, email').eq('tenant_id', tenantId).in('role', ['owner', 'admin']).neq('is_active', false),
    ])
    const notary = profile.data
      ? (await supabaseAdmin.from('users').select('id, email').eq('id', profile.data.user_id).maybeSingle()).data
      : null

    const client = a.client as unknown as { full_name: string; email: string }
    const balance = balanceDue(a.fee, payments.data || [], !!a.fee_waived_reason)
    const booking = appointments.data
    const messages = messagesFor(event, {
      reference: a.reference,
      service: (a.service as unknown as { name: string }).name,
      balance: balance > 0 ? `${a.currency} ${balance.toLocaleString('en-GB')}` : null,
      appointment: booking?.confirmed_at ? `${formatLagos(booking.confirmed_at)} at ${booking.office}` : null,
    })

    const origin = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const firmName = firm.data?.name || 'FirmTrack'
    const sent = new Set<string>()
    for (const message of messages) {
      // People are not emailed about what they have just done themselves.
      const staff = (message.to === 'notary' ? (notary ? [notary] : []) : managers.data || []).filter((u) => u.id !== actorId)
      const recipients = message.to === 'client' ? [client.email] : staff.map((u) => u.email)
      const link = message.to === 'client'
        ? `${origin}/notary-portal/${firm.data?.slug}/applications/${applicationId}`
        : `${origin}/notarytrack/applications/${applicationId}`
      const greeting = message.to === 'client' ? `<p>Hello ${escapeHtml(client.full_name)},</p>` : ''

      const results: string[] = []
      for (const email of recipients) {
        // A Notary who is also an owner hears once.
        if (sent.has(email)) continue
        sent.add(email)
        results.push(await sendEmail({
          to: email, fromName: firmName, subject: message.subject,
          html: `${greeting}<p>${escapeHtml(message.text)}</p><p><a href="${escapeHtml(link)}">Open the application</a></p>`,
        }))
      }
      if (results.length) await record(tenantId, applicationId, event, message.to, results)
    }
  } catch (err) {
    console.error(`NotaryTrack notification ${event} failed:`, err)
  }
}

async function record(tenantId: string, applicationId: string, event: NotifyEvent, to: Audience, results: string[]) {
  const who = { client: 'to the client', notary: 'to the Notary', managers: 'to owners and admins' }[to]
  const problem = results.includes('failed') ? ' (failed)' : results.includes('sent') ? '' : ' (not sent)'
  const { error } = await supabaseAdmin.from('notarytrack_audit_log').insert({
    tenant_id: tenantId, application_id: applicationId, entity_type: 'email', entity_id: applicationId,
    actor_type: 'system', event_type: `email_${event}`, reason: who + problem,
  })
  if (error) console.error('NotaryTrack audit log write failed:', error.message)
}
