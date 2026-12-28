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

  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') || '').trim()

  let query = supabaseAdmin
    .from('matters')
    .select('id, matter_id, case_name, client_id, rate_type, status, clients(name)')
    .eq('tenant_id', profile.tenant_id)
    .order('case_name', { ascending: true })
    .limit(50)

  if (q) {
    // Wildcards are matched literally, and the value is quoted so commas and
    // brackets in a matter name cannot change the meaning of the filter.
    const like = q.replace(/[\\%_]/g, '\\$&')
    const quoted = like.replace(/[\\"]/g, '\\$&')
    query = query.or(`matter_id.ilike."%${quoted}%",case_name.ilike."%${quoted}%"`)
  }

  const { data: matters, error } = await query

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ matters })
}
