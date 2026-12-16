import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/notarytrack/context'
import { findFirm, getPortalSession } from '@/lib/notarytrack/portal'

type Params = { params: Promise<{ slug: string }> }

export async function GET(_request: Request, { params }: Params) {
  const firm = await findFirm((await params).slug)
  if (!firm) return NextResponse.json({ error: 'This portal is not available' }, { status: 404 })
  const session = await getPortalSession(firm)
  if (!session) return NextResponse.json({ firmName: firm.name, signedIn: false })
  if (!session.client) return NextResponse.json({ firmName: firm.name, signedIn: true, email: session.email, client: null })

  const [services, applications] = await Promise.all([
    supabaseAdmin
      .from('notarytrack_services')
      .select('id, name, description, fee, currency, required_documents')
      .eq('tenant_id', firm.id)
      .eq('is_active', true)
      .order('name'),
    supabaseAdmin
      .from('notarytrack_applications')
      .select('id, reference, status, created_at, service:notarytrack_services(name)')
      .eq('tenant_id', firm.id)
      .eq('client_id', session.client.id)
      .order('created_at', { ascending: false }),
  ])
  const failed = services.error || applications.error
  if (failed) return NextResponse.json({ error: failed.message }, { status: 500 })
  return NextResponse.json({
    firmName: firm.name, signedIn: true, email: session.email, client: session.client,
    services: services.data, applications: applications.data,
  })
}
