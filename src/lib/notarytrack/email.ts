// NotaryTrack's one way of sending mail (Resend, same account as BillTrack).
const sender = () => process.env.NOTARYTRACK_FROM_EMAIL || process.env.BILLTRACK_FROM_EMAIL
export const emailIsConfigured = () => !!(process.env.RESEND_API_KEY && sender())

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// Domains reserved for tests and examples. Sending to them only bounces and
// harms the sending reputation.
export const isReservedAddress = (email: string) => /[@.](local|test|invalid|example|example\.(com|net|org))$/i.test(email)

export async function sendEmail(input: { to: string; fromName: string; subject: string; html: string }) {
  if (!emailIsConfigured() || isReservedAddress(input.to)) return 'skipped' as const
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: `${input.fromName.replace(/[<>"\r\n,]/g, '')} <${sender()}>`,
      to: [input.to], subject: input.subject, html: input.html,
    }),
  })
  if (res.ok) return 'sent' as const
  console.error('NotaryTrack email failed:', res.status, await res.text())
  return 'failed' as const
}
