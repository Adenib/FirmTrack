import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { chatAvailable, ONLINE_WINDOW_MS } from '@/lib/creator/presence'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Public: is a team member online for this chat? Only a yes or no comes
// back. Who is online is never revealed.
export async function GET(request: Request) {
  const kind = new URL(request.url).searchParams.get('kind')
  if (kind !== 'support' && kind !== 'sales') {
    return NextResponse.json({ error: 'kind must be support or sales' }, { status: 400 })
  }
  const since = new Date(Date.now() - ONLINE_WINDOW_MS).toISOString()
  const { data } = await supabaseAdmin
    .from('platform_admins')
    .select('role, status, last_seen_at')
    .gte('last_seen_at', since)
  return NextResponse.json(
    { available: chatAvailable(kind, data || []) },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
