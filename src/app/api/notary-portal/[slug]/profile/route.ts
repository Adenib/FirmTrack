import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/notarytrack/context'
import { findFirm, getPortalSession, logClientEvent } from '@/lib/notarytrack/portal'

type Params = { params: Promise<{ slug: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })
const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : '')

// A first-time client's details. The email comes from the session, never the form.
export async function POST(request: Request, { params }: Params) {
  const firm = await findFirm((await params).slug)
  if (!firm) return bad('This portal is not available', 404)
  const session = await getPortalSession(firm)
  if (!session) return bad('Sign in to continue', 401)
  if (session.client) return bad('Your details are already recorded', 409)

  const body = await request.json()
  const fullName = text(body.full_name)
  const clientType = text(body.client_type) || 'individual'
  if (!fullName) return bad('Enter your full name')
  if (!['individual', 'company', 'representative'].includes(clientType)) return bad('Unknown client type')

  const { data, error } = await supabaseAdmin
    .from('notarytrack_clients')
    .insert({
      tenant_id: firm.id, auth_user_id: session.userId, email: session.email, full_name: fullName,
      client_type: clientType, phone: text(body.phone) || null, company_name: text(body.company_name) || null,
    })
    .select('id')
    .single()
  if (error?.code === '23505') return bad('This email is already registered with the firm. Contact them', 409)
  if (error) return bad(error.message, 500)
  await logClientEvent(session, { entityType: 'client', entityId: data.id, eventType: 'client_registered' })
  return NextResponse.json({ id: data.id }, { status: 201 })
}
