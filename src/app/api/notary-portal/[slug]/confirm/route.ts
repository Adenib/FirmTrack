import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { findFirm, isOtherKindOfUser } from '@/lib/notarytrack/portal'

type Params = { params: Promise<{ slug: string }> }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status })

// Swaps the emailed token for a session. A POST from a button, so that mail
// scanners opening the link do not use it up.
export async function POST(request: Request, { params }: Params) {
  if (!(await findFirm((await params).slug))) return bad('This portal is not available', 404)
  const { token_hash, type } = await request.json()
  if (typeof token_hash !== 'string' || !['magiclink', 'signup', 'email'].includes(type)) {
    return bad('That link is not valid')
  }
  const supabase = await createServerClient()
  const { data, error } = await supabase.auth.verifyOtp({ token_hash, type: type as 'magiclink' | 'signup' | 'email' })
  if (error || !data.user) return bad('That link has expired or was already used. Ask for a new one')
  if (await isOtherKindOfUser(data.user.id)) {
    await supabase.auth.signOut({ scope: 'local' })
    return bad('That address belongs to another kind of account', 403)
  }
  return NextResponse.json({ ok: true })
}
