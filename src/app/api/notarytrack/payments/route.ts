import { NextResponse } from 'next/server'
import { getStaffContext, supabaseAdmin } from '@/lib/notarytrack/context'

export async function GET() {
  const { context, response } = await getStaffContext()
  if (response) return response

  const { data, error } = await supabaseAdmin
    .from('notarytrack_payments')
    .select('id, application_id, amount, currency, method, reference, received_on, reverses_id, application:notarytrack_applications(reference, client:notarytrack_clients(full_name))')
    .eq('tenant_id', context.tenantId)
    .order('received_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ payments: data })
}
