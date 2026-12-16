import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'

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

  // References run FTN-<year>-0001 per firm. Two people creating at once would
  // pick the same number; the unique index rejects one, which retries.
  const prefix = `FTN-${new Date().getFullYear()}-`
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: last } = await supabaseAdmin
      .from('notarytrack_applications')
      .select('reference')
      .eq('tenant_id', context.tenantId)
      .like('reference', `${prefix}%`)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    const next = (last ? Number(last.reference.slice(prefix.length)) : 0) + 1 + attempt

    const { data, error } = await supabaseAdmin
      .from('notarytrack_applications')
      .insert({
        tenant_id: context.tenantId,
        reference: `${prefix}${String(next).padStart(4, '0')}`,
        client_id: clientId,
        service_id: service.id,
        fee: service.fee,
        currency: service.currency,
        notes: text(body.notes) || null,
        created_by: context.userId,
      })
      .select('id, reference')
      .single()
    if (error?.code === '23505') continue
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })

    await logStaffEvent(context, { entityType: 'application', entityId: data.id, applicationId: data.id, eventType: 'created' })
    return NextResponse.json({ application: data }, { status: 201 })
  }
  return NextResponse.json({ error: 'Could not allocate a reference. Try again' }, { status: 409 })
}
