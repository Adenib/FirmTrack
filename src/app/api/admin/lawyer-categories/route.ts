import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Sets the default hourly rate (Rate A, in naira) for a category: { id, default_rate_ngn },
// or null to have none. It only pre-fills the rate when a lawyer is added, so
// lawyers already set up are not affected.
export async function PATCH(request: Request) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  const { data: profile } = await supabase
    .from('users').select('tenant_id, role').eq('id', user.id).single()
  if (!profile || !['owner', 'admin'].includes(profile.role)) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  }

  const { id, default_rate_ngn } = await request.json()
  if (typeof id !== 'string') return NextResponse.json({ error: 'id is required' }, { status: 400 })
  const rate = default_rate_ngn === null || default_rate_ngn === '' ? null : Number(default_rate_ngn)
  if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 1_000_000_000)) {
    return NextResponse.json({ error: 'The rate must be zero or more' }, { status: 400 })
  }

  const { data, error } = await supabaseAdmin
    .from('lawyer_categories')
    .update({ default_rate_ngn: rate })
    .eq('id', id)
    .eq('tenant_id', profile.tenant_id)
    .select()
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Category not found' }, { status: 404 })
  return NextResponse.json({ category: data })
}
