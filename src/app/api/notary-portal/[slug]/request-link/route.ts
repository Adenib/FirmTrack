import { after, NextResponse } from 'next/server'
import { getClientIp } from '@/lib/audit-log'
import { findFirm } from '@/lib/notarytrack/portal'
import { emailIsConfigured } from '@/lib/notarytrack/email'
import { sendSignInLink, tooManyRequests } from '@/lib/notarytrack/portal-link'

type Params = { params: Promise<{ slug: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

export async function POST(request: Request, { params }: Params) {
  const firm = await findFirm((await params).slug)
  if (!firm) return bad('This portal is not available', 404)
  const body = await request.json()
  const email = String(body.email || '').trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) return bad('Enter a valid email address')
  if (!emailIsConfigured()) return bad('Sign-in email is not set up yet. Contact the firm', 503)
  if (await tooManyRequests(firm, email, getClientIp(request))) return bad('Too many requests. Try again later', 429)

  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
  // After the response, so its timing says nothing about the address.
  after(() => sendSignInLink(firm, email, origin))
  return NextResponse.json({ sent: true })
}
