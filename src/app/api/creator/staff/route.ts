import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { canAccessCreatorPage } from '@/lib/creator-permissions'
import { sendStaffAddedEmail } from '@/lib/creator/notify-staff'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const CADRES = ['admin', 'accounts', 'developer', 'sales']

async function requireStaffAccess() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'Not authenticated' }, { status: 401 }) }

  const { data: admin } = await supabaseAdmin
    .from('platform_admins')
    .select('*')
    .eq('user_id', user.id)
    .single()

  if (!admin || admin.status === 'inactive' || !canAccessCreatorPage(admin.role, 'staff')) {
    return { error: NextResponse.json({ error: 'Not authorized' }, { status: 403 }) }
  }
  return { user, admin }
}

export async function GET(request: Request) {
  const { error } = await requireStaffAccess()
  if (error) return error

  // ?tenantAdmins=1[&q=text]: firm owners and admins who could be made
  // Platform staff, with their firm's name. People who already have
  // Creator Console access are left out.
  const params = new URL(request.url).searchParams
  if (params.get('tenantAdmins')) {
    const q = (params.get('q') || '').trim().toLowerCase()
    const [{ data: users, error: usersError }, { data: orgs }, { data: existing }] = await Promise.all([
      supabaseAdmin.from('users').select('id, email, role, tenant_id').in('role', ['owner', 'admin']).limit(5000),
      supabaseAdmin.from('organizations').select('id, name').limit(5000),
      supabaseAdmin.from('platform_admins').select('user_id'),
    ])
    if (usersError) return NextResponse.json({ error: usersError.message }, { status: 500 })
    const orgName = new Map((orgs || []).map((o: { id: string; name: string }) => [o.id, o.name]))
    const taken = new Set((existing || []).map((e: { user_id: string }) => e.user_id))
    const people = (users || [])
      .filter((u: { id: string }) => !taken.has(u.id))
      .map((u: { id: string; email: string; role: string; tenant_id: string }) => ({
        id: u.id,
        email: u.email,
        role: u.role,
        firm: orgName.get(u.tenant_id) || '',
      }))
      .filter((p: { email: string; firm: string }) => !q || p.email.toLowerCase().includes(q) || p.firm.toLowerCase().includes(q))
      .sort((a: { firm: string; email: string }, b: { firm: string; email: string }) => a.firm.localeCompare(b.firm) || a.email.localeCompare(b.email))
      .slice(0, 50)
    return NextResponse.json({ people })
  }

  const { data: staff, error: fetchError } = await supabaseAdmin
    .from('platform_admins')
    .select('id, user_id, email, role, full_name, nickname, status, created_at, last_seen_at')
    .order('created_at', { ascending: false })

  if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 })

  // Tag anyone who is also a firm user ("Also admin at <Firm>").
  const ids = (staff || []).map((s: { user_id: string }) => s.user_id)
  const { data: firmUsers } = ids.length
    ? await supabaseAdmin.from('users').select('id, role, tenant_id').in('id', ids)
    : { data: [] as { id: string; role: string; tenant_id: string }[] }
  const tenantIds = [...new Set((firmUsers || []).map((u: { tenant_id: string }) => u.tenant_id).filter(Boolean))]
  const { data: orgs } = tenantIds.length
    ? await supabaseAdmin.from('organizations').select('id, name').in('id', tenantIds)
    : { data: [] as { id: string; name: string }[] }
  const orgName = new Map((orgs || []).map((o: { id: string; name: string }) => [o.id, o.name]))
  const firmOf = new Map((firmUsers || []).map((u: { id: string; role: string; tenant_id: string }) => [u.id, { role: u.role, firm: orgName.get(u.tenant_id) || '' }]))
  const tagged = (staff || []).map((s: { user_id: string }) => ({ ...s, also: firmOf.get(s.user_id) || null }))

  return NextResponse.json({ staff: tagged })
}

// Platform staff aren't tied to any tenant, so there's usually no
// existing user to pick from -- but Supabase Auth emails are unique
// platform-wide, and an org owner/staff member already has a login. If
// this email belongs to an existing tenant user (public.users), reuse
// that same auth identity instead of trying (and failing) to create a
// second one -- they'll use their existing password for both. Only a
// genuinely new email gets a brand-new login created inline, mirroring
// the /api/admin/users pattern.
export async function POST(request: Request) {
  const { error, user } = await requireStaffAccess()
  if (error) return error

  const { email, password, full_name, nickname, cadre } = await request.json()
  if (!email || !cadre) {
    return NextResponse.json({ error: 'email and cadre are required' }, { status: 400 })
  }
  if (!CADRES.includes(cadre)) {
    return NextResponse.json({ error: `cadre must be one of: ${CADRES.join(', ')}` }, { status: 400 })
  }

  const { data: existingUser } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('email', email)
    .maybeSingle()

  let userId: string
  if (existingUser) {
    userId = existingUser.id
  } else {
    if (!password) {
      return NextResponse.json({ error: 'password is required to create a new login' }, { status: 400 })
    }
    const { data: newAuthUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
    if (createError || !newAuthUser.user) {
      return NextResponse.json({ error: createError?.message || 'Could not create user' }, { status: 500 })
    }
    userId = newAuthUser.user.id
  }

  const { data: existingAdmin } = await supabaseAdmin
    .from('platform_admins')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  if (existingAdmin) {
    return NextResponse.json({ error: 'This person already has Creator Console access' }, { status: 400 })
  }

  const { data: staffRow, error: insertError } = await supabaseAdmin
    .from('platform_admins')
    .insert({
      user_id: userId,
      email,
      role: cadre,
      full_name: full_name || null,
      nickname: nickname || null,
      added_by: user!.id,
    })
    .select()
    .single()

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  const emailStatus = await sendStaffAddedEmail({
    to: email,
    name: full_name || nickname || null,
    cadre,
    hasFirmLogin: !!existingUser,
  })
  return NextResponse.json({ staff: staffRow, emailStatus })
}

// Sends the "you've been added" email again.
export async function PUT(request: Request) {
  const { error } = await requireStaffAccess()
  if (error) return error

  const { id } = await request.json()
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

  const { data: member } = await supabaseAdmin
    .from('platform_admins')
    .select('user_id, email, role, full_name, nickname, status')
    .eq('id', id)
    .maybeSingle()
  if (!member) return NextResponse.json({ error: 'Staff member not found' }, { status: 404 })
  if (member.status === 'inactive') {
    return NextResponse.json({ error: 'This person is deactivated' }, { status: 400 })
  }

  const { data: firmUser } = await supabaseAdmin.from('users').select('id').eq('id', member.user_id).maybeSingle()
  const emailStatus = await sendStaffAddedEmail({
    to: member.email,
    name: member.full_name || member.nickname,
    cadre: member.role,
    hasFirmLogin: !!firmUser,
  })
  return NextResponse.json({ emailStatus })
}

// Toggles active/inactive. Deactivating blocks that person's Creator
// Console access on their next request (getCreatorContext checks status).
// A staff member can't deactivate their own row here, to avoid an
// accidental self-lockout with no one else around to undo it.
export async function PATCH(request: Request) {
  const { error, admin } = await requireStaffAccess()
  if (error) return error

  const { id, status } = await request.json()
  if (!id || !['active', 'inactive'].includes(status)) {
    return NextResponse.json({ error: 'id and a valid status are required' }, { status: 400 })
  }

  if (id === admin!.id && status === 'inactive') {
    return NextResponse.json({ error: 'You cannot deactivate your own access' }, { status: 400 })
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('platform_admins')
    .update({ status })
    .eq('id', id)
    .select()
    .single()

  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 })
  return NextResponse.json({ staff: updated })
}
