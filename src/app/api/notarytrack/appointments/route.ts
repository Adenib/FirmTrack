import { NextResponse } from 'next/server'
import { getStaffContext, supabaseAdmin } from '@/lib/notarytrack/context'

export async function GET() {
  const { context, response } = await getStaffContext()
  if (response) return response

  const [appointments, users, notaries] = await Promise.all([
    supabaseAdmin
      .from('notarytrack_appointments')
      .select('id, application_id, notary_id, office, confirmed_at, requested_at, status, application:notarytrack_applications(reference, client:notarytrack_clients(full_name))')
      .eq('tenant_id', context.tenantId)
      .order('confirmed_at', { ascending: false })
      .limit(200),
    supabaseAdmin.from('users').select('id, full_name, email').eq('tenant_id', context.tenantId),
    supabaseAdmin.from('notarytrack_notary_profiles').select('id, user_id').eq('tenant_id', context.tenantId),
  ])
  if (appointments.error) return NextResponse.json({ error: appointments.error.message }, { status: 500 })

  const nameOfUser = new Map((users.data || []).map((u) => [u.id, u.full_name || u.email]))
  const nameOfNotary = new Map((notaries.data || []).map((n) => [n.id, nameOfUser.get(n.user_id)]))
  return NextResponse.json({
    appointments: appointments.data.map((a) => ({ ...a, notary_name: nameOfNotary.get(a.notary_id) || null })),
  })
}
