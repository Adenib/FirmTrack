import { sendEmail, escapeHtml } from '@/lib/notarytrack/email'

const ACCESS: Record<string, string> = {
  admin: 'everything in the Creator Console',
  accounts: 'Overview and Revenue',
  developer: 'Overview, Organizations and Signups',
  sales: 'Sales Chat only',
  creator: 'everything in the Creator Console',
}

// Tells a person they have Creator Console (Platform staff) access. Never
// includes a password: a new login's password is given to them separately.
export async function sendStaffAddedEmail(input: {
  to: string
  name?: string | null
  cadre: string
  hasFirmLogin: boolean
}) {
  const origin = process.env.NEXT_PUBLIC_APP_URL || 'https://firmtracks.com'
  const hello = input.name ? `Hello ${escapeHtml(input.name)},` : 'Hello,'
  const password = input.hasFirmLogin
    ? 'Sign in with the email and password you already use for FirmTrack. The same login now opens both your firm and the Creator Console.'
    : 'Your login was created for you. Whoever added you will give you the password separately. Please change it after your first sign-in.'
  const html = `<p>${hello}</p>
<p>You have been added to FirmTrack Platform Staff as <strong>${escapeHtml(input.cadre)}</strong>. You can see ${escapeHtml(ACCESS[input.cadre] || 'part of the Creator Console')}.</p>
<p>${password}</p>
<p><a href="${origin}/creator">Open the Creator Console</a></p>
<p>The Creator Console can reach every firm's data, so please keep your password private. If this looks unexpected, reply to this email.</p>`
  try {
    return await sendEmail({ to: input.to, fromName: 'FirmTrack', subject: 'You have been added to FirmTrack Platform Staff', html })
  } catch (e) {
    console.error('Staff email failed:', e)
    return 'failed' as const
  }
}
