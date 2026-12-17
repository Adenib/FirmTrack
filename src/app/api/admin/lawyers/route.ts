import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(request: Request) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  const { data: profile } = await supabase
    .from('users').select('tenant_id').eq('id', user.id).single()
  if (!profile) return NextResponse.json({ error: 'No profile' }, { status: 403 })

  const { data: lawyers } = await supabaseAdmin
    .from('lawyers')
    .select(`
      *,
      lawyer_categories(name),
      users(email),
      lawyer_rates(rate_type, amount, effective_from)
    `)
    .eq('tenant_id', profile.tenant_id)
    .order('full_name')

  const { data: categories } = await supabaseAdmin
    .from('lawyer_categories')
    .select('*')
    .eq('tenant_id', profile.tenant_id)
    .order('sort_order')

  const { data: users } = await supabaseAdmin
    .from('users')
    .select('id, email, role')
    .eq('tenant_id', profile.tenant_id)

  const { data: exchangeRate } = await supabaseAdmin
    .from('exchange_rates')
    .select('rate')
    .eq('is_platform', true)
    .single()

  return NextResponse.json({ lawyers, categories, users, exchangeRate })
}

export async function POST(request: Request) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  const { data: profile } = await supabase
    .from('users').select('tenant_id, role').eq('id', user.id).single()
  if (!profile || !['owner', 'admin'].includes(profile.role)) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  }

  const { user_id, full_name, nickname, initials, category_id, status, rates } = await request.json()

  if (!user_id || !full_name || !nickname || !initials) {
    return NextResponse.json({ error: 'user_id, full_name, nickname and initials are required' }, { status: 400 })
  }

  const { data: lawyer, error: lawyerError } = await supabaseAdmin
    .from('lawyers')
    .insert({
      tenant_id: profile.tenant_id,
      user_id,
      full_name,
      nickname: nickname.toUpperCase(),
      initials: initials.toUpperCase(),
      category_id: category_id || null,
      status: status || 'active',
    })
    .select()
    .single()

  if (lawyerError || !lawyer) {
    return NextResponse.json({ error: lawyerError?.message || 'Failed to create lawyer' }, { status: 500 })
  }

  // Insert rates A-E
  if (rates && Array.isArray(rates)) {
    const rateRows = rates
      .filter(r => r.amount > 0)
      .map(r => ({
        tenant_id: profile.tenant_id,
        lawyer_id: lawyer.id,
        rate_type: r.rate_type,
        amount: r.amount,
        effective_from: new Date().toISOString().split('T')[0],
      }))
    if (rateRows.length > 0) {
      await supabaseAdmin.from('lawyer_rates').insert(rateRows)
    }
  }

  return NextResponse.json({ lawyer })
}

export async function PATCH(request: Request) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })

  const { data: profile } = await supabase
    .from('users').select('tenant_id, role').eq('id', user.id).single()
  if (!profile || !['owner', 'admin'].includes(profile.role)) {
    return NextResponse.json({ error: 'Not authorized' }, { status: 403 })
  }

  // Only what is sent is changed, so the Activate/Deactivate button can send
  // just { id, status }. The linked FirmTrack user is never changed here.
  const { id, full_name, nickname, initials, category_id, status, rates } = await request.json()
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

  const { data: existing } = await supabaseAdmin
    .from('lawyers').select('id').eq('id', id).eq('tenant_id', profile.tenant_id).maybeSingle()
  if (!existing) return NextResponse.json({ error: 'Lawyer not found' }, { status: 404 })

  const changes: Record<string, unknown> = {}
  for (const [field, value] of Object.entries({ full_name, nickname, initials })) {
    if (value === undefined) continue
    if (typeof value !== 'string' || !value.trim()) {
      return NextResponse.json({ error: `${field.replace('_', ' ')} cannot be empty` }, { status: 400 })
    }
    changes[field] = field === 'full_name' ? value.trim() : value.trim().toUpperCase()
  }
  if (status !== undefined) {
    if (!['active', 'inactive'].includes(status)) return NextResponse.json({ error: 'Unknown status' }, { status: 400 })
    changes.status = status
  }
  if (category_id !== undefined) {
    if (category_id) {
      const { data: category } = await supabaseAdmin
        .from('lawyer_categories').select('id').eq('id', category_id).eq('tenant_id', profile.tenant_id).maybeSingle()
      if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 400 })
    }
    changes.category_id = category_id || null
  }
  if (rates !== undefined && (!Array.isArray(rates) || rates.some((r) => !['A', 'B', 'C', 'D', 'E'].includes(r.rate_type) || !(Number(r.amount) > 0)))) {
    return NextResponse.json({ error: 'Rates must be A to E with an amount above zero' }, { status: 400 })
  }

  let lawyer = null
  if (Object.keys(changes).length > 0) {
    const { data, error } = await supabaseAdmin
      .from('lawyers')
      .update({ ...changes, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('tenant_id', profile.tenant_id)
      .select()
      .single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    lawyer = data
  }

  // The rates sent are the full set. Each type is looked up by type alone
  // elsewhere, so a changed rate is updated in place, not added as a new row.
  if (rates !== undefined) {
    const { data: current } = await supabaseAdmin
      .from('lawyer_rates').select('id, rate_type').eq('lawyer_id', id).eq('tenant_id', profile.tenant_id)
    const wanted = new Set(rates.map((r: { rate_type: string }) => r.rate_type))
    const dropped = (current || []).filter((r) => !wanted.has(r.rate_type)).map((r) => r.id)
    if (dropped.length) await supabaseAdmin.from('lawyer_rates').delete().in('id', dropped)
    for (const r of rates) {
      const have = (current || []).filter((c) => c.rate_type === r.rate_type)
      const { error } = have.length
        ? await supabaseAdmin.from('lawyer_rates').update({ amount: r.amount }).in('id', have.map((c) => c.id))
        : await supabaseAdmin.from('lawyer_rates').insert({
            tenant_id: profile.tenant_id, lawyer_id: id, rate_type: r.rate_type, amount: r.amount,
            effective_from: new Date().toISOString().split('T')[0],
          })
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }
  }

  return NextResponse.json({ lawyer })
}