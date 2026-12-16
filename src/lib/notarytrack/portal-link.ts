// Emails a single-use sign-in link to a portal client.
import { supabaseAdmin } from './context'
import { escapeHtml, sendEmail } from './email'
import { isOtherKindOfUser, type Firm } from './portal'

// Records the request and says whether it is over a limit. Recording first
// means requests sent all at once still count each other.
export async function tooManyRequests(firm: Firm, email: string, ip: string | null): Promise<boolean> {
  const { error } = await supabaseAdmin.from('notarytrack_audit_log').insert({
    tenant_id: firm.id, entity_type: 'portal', entity_id: firm.id, actor_type: 'client',
    event_type: 'portal_link_requested', metadata: { email, ip },
  })
  if (error) throw new Error(error.message)

  const count = async (column: string, value: string, minutes: number) => {
    const { count, error } = await supabaseAdmin
      .from('notarytrack_audit_log')
      .select('id', { count: 'exact', head: true })
      .eq('event_type', 'portal_link_requested')
      .eq(column, value)
      .gte('created_at', new Date(Date.now() - minutes * 60000).toISOString())
    if (error) throw new Error(error.message)
    return count ?? 0
  }
  // Per address, per network address, and per firm per day.
  if ((await count('metadata->>email', email, 15)) > 3) return true
  if (ip && (await count('metadata->>ip', ip, 60)) > 20) return true
  return (await count('tenant_id', firm.id, 24 * 60)) > 200
}

// Sends nothing to a staff or vendor address. The caller answers the same way
// either way, so nobody can tell which addresses have accounts.
export async function sendSignInLink(firm: Firm, email: string, origin: string) {
  // Checked before making a token, which would cancel a staff member's pending
  // password reset. Wildcards in the address are escaped for ilike.
  const { data: staff, error: staffError } = await supabaseAdmin
    .from('users').select('id').ilike('email', email.replace(/[\\%_]/g, '\\$&')).limit(1)
  if (staffError || staff.length) return

  const { data, error } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email })
  if (error || !data.user) return console.error('Portal sign-in link failed:', error?.message)
  if (await isOtherKindOfUser(data.user.id)) return

  const url = `${origin}/notary-portal/${firm.slug}/confirm?token_hash=${data.properties.hashed_token}&type=${data.properties.verification_type}`
  await sendEmail({
    to: email,
    fromName: firm.name,
    subject: `Your sign-in link for ${firm.name}`,
    html: `<p>Use this link to sign in to the ${escapeHtml(firm.name)} notarisation portal. It works once and expires shortly.</p>
<p><a href="${escapeHtml(url)}">Sign in</a></p><p>If you did not ask for this, ignore this email.</p>`,
  })
}
