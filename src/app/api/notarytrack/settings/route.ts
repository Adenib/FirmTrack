import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'

export async function GET() {
  const { context, response } = await getStaffContext()
  if (response) return response
  const [firm, settings] = await Promise.all([
    supabaseAdmin.from('organizations').select('slug').eq('id', context.tenantId).single(),
    supabaseAdmin.from('notarytrack_settings').select('payment_instructions').eq('tenant_id', context.tenantId).maybeSingle(),
  ])
  if (firm.error) return NextResponse.json({ error: firm.error.message }, { status: 500 })
  return NextResponse.json({
    portalPath: `/notary-portal/${firm.data.slug}`,
    paymentInstructions: settings.data?.payment_instructions || '',
    canManage: context.canManage,
  })
}

// Owner/admin only: these are the bank details clients are told to pay into.
export async function PUT(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const body = await request.json()
  const instructions = String(body.payment_instructions || '').trim().slice(0, 2000)
  const { data, error } = await supabaseAdmin
    .from('notarytrack_settings')
    .upsert(
      { tenant_id: context.tenantId, payment_instructions: instructions || null, updated_at: new Date().toISOString() },
      { onConflict: 'tenant_id' }
    )
    .select('id')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  await logStaffEvent(context, {
    entityType: 'settings', entityId: data.id, eventType: 'payment_instructions_changed', metadata: { instructions },
  })
  return NextResponse.json({ ok: true })
}
