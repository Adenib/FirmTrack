import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'
import { insertApplication } from '@/lib/notarytrack/create-application'

const CLIENT_TYPES = ['individual', 'company', 'representative']
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

export async function GET() {
  const { context, response } = await getStaffContext()
  if (response) return response

  const [applications, services, clients] = await Promise.all([
    supabaseAdmin
      .from('notarytrack_applications')
      .select('id, reference, status, fee, currency, created_at, client:notarytrack_clients(full_name), service:notarytrack_services(name)')
      .eq('tenant_id', context.tenantId)
      .order('created_at', { ascending: false }),
    supabaseAdmin.from('notarytrack_services').select('id, name, fee, currency').eq('tenant_id', context.tenantId).eq('is_active', true).order('name'),
    supabaseAdmin.from('notarytrack_clients').select('id, full_name, email').eq('tenant_id', context.tenantId).order('full_name'),
  ])
  const failed = applications.error || services.error || clients.error
  if (failed) return NextResponse.json({ error: failed.message }, { status: 500 })

  return NextResponse.json({ applications: applications.data, services: services.data, clients: clients.data })
}

export async function POST(request: Request) {
  const { context, response } = await getStaffContext()
  if (response) return response
  const body = await request.json()

  const { data: service } = await supabaseAdmin
    .from('notarytrack_services')
    .select('id, fee, currency')
    .eq('id', text(body.service_id))
    .eq('tenant_id', context.tenantId)
    .eq('is_active', true)
    .maybeSingle()
  if (!service) return NextResponse.json({ error: 'Choose a service you currently offer' }, { status: 400 })

  let clientId: string
  if (body.client_id) {
    const { data: existing } = await supabaseAdmin
      .from('notarytrack_clients')
      .select('id')
      .eq('id', text(body.client_id))
      .eq('tenant_id', context.tenantId)
      .maybeSingle()
    if (!existing) return NextResponse.json({ error: 'Client not found' }, { status: 400 })
    clientId = existing.id
  } else {
    const client = body.client || {}
    const fullName = text(client.full_name)
    const email = text(client.email).toLowerCase()
    const clientType = text(client.client_type) || 'individual'
    if (!fullName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ error: 'The client needs a name and a valid email' }, { status: 400 })
    }
    if (!CLIENT_TYPES.includes(clientType)) return NextResponse.json({ error: 'Unknown client type' }, { status: 400 })

    const { data: created, error } = await supabaseAdmin
      .from('notarytrack_clients')
      .insert({
        tenant_id: context.tenantId, full_name: fullName, email, client_type: clientType,
        phone: text(client.phone) || null, company_name: text(client.company_name) || null,
      })
      .select('id')
      .single()
    if (error?.code === '23505') {
      return NextResponse.json({ error: 'A client with that email already exists. Pick them from the list' }, { status: 409 })
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    clientId = created.id
  }

  const result = await insertApplication(context.tenantId, {
    client_id: clientId,
    service_id: service.id,
    fee: service.fee,
    currency: service.currency,
    notes: text(body.notes) || null,
    created_by: context.userId,
  })
  if (!result.application) return NextResponse.json({ error: result.error }, { status: result.status })
  const { id } = result.application
  await logStaffEvent(context, { entityType: 'application', entityId: id, applicationId: id, eventType: 'created' })
  return NextResponse.json({ application: result.application }, { status: 201 })
}
