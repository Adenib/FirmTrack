import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'

export async function GET() {
  const { context, response } = await getStaffContext()
  if (response) return response
  const [firm, settings] = await Promise.all([
    supabaseAdmin.from('organizations').select('slug').eq('id', context.tenantId).single(),
    supabaseAdmin.from('notarytrack_settings')
      .select('payment_instructions, retention_years, directory_enabled, directory_intro').eq('tenant_id', context.tenantId).maybeSingle(),
  ])
  if (firm.error) return NextResponse.json({ error: firm.error.message }, { status: 500 })
  return NextResponse.json({
    portalPath: `/notary-portal/${firm.data.slug}`,
    directoryPath: `/notary-directory/${firm.data.slug}`,
    paymentInstructions: settings.data?.payment_instructions || '',
    retentionYears: settings.data?.retention_years ?? null,
    directoryEnabled: settings.data?.directory_enabled === true,
    directoryIntro: settings.data?.directory_intro || '',
    canManage: context.canManage,
  })
}

// Owner/admin only. Send only what is changing: { payment_instructions },
// { retention_years } (null to keep records for ever), { directory_enabled,
// directory_intro }.
export async function PUT(request: Request) {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response
  const body = await request.json()

  const values: Record<string, unknown> = {}
  if (body.payment_instructions !== undefined) {
    // These are the bank details clients are told to pay into.
    values.payment_instructions = String(body.payment_instructions || '').trim().slice(0, 2000) || null
  }
  if (body.retention_years !== undefined) {
    if (body.retention_years === null || body.retention_years === '') values.retention_years = null
    else {
      const years = Number(body.retention_years)
      if (!Number.isInteger(years) || years < 1 || years > 100) {
        return NextResponse.json({ error: 'Retention must be a whole number of years from 1 to 100' }, { status: 400 })
      }
      values.retention_years = years
    }
  }
  if (body.directory_enabled !== undefined) values.directory_enabled = body.directory_enabled === true
  if (body.directory_intro !== undefined) values.directory_intro = String(body.directory_intro || '').trim().slice(0, 1000) || null
  if (Object.keys(values).length === 0) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 })

  const { data, error } = await supabaseAdmin
    .from('notarytrack_settings')
    .upsert({ tenant_id: context.tenantId, ...values, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' })
    .select('id')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const { payment_instructions, ...others } = values
  await logStaffEvent(context, {
    entityType: 'settings', entityId: data.id,
    eventType: payment_instructions !== undefined ? 'payment_instructions_changed' : 'settings_changed',
    metadata: payment_instructions !== undefined ? { instructions: payment_instructions, ...others } : others,
  })
  return NextResponse.json({ ok: true })
}
