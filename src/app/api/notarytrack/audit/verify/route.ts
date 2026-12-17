import { NextResponse } from 'next/server'
import { getStaffContext, logStaffEvent, supabaseAdmin } from '@/lib/notarytrack/context'

// Checks the firm's whole history against its hash chain.
export async function POST() {
  const { context, response } = await getStaffContext({ manage: true })
  if (response) return response

  const { data, error } = await supabaseAdmin.rpc('notarytrack_verify_audit', { p_tenant: context.tenantId })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Recorded after the check, so the check does not count its own entry.
  await logStaffEvent(context, {
    entityType: 'audit_log', entityId: context.tenantId, eventType: 'audit_verified',
    metadata: { ok: data?.ok === true, checked: data?.checked },
  })
  return NextResponse.json(data)
}
