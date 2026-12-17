import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { DEFAULT_ACCOUNTS } from '@/lib/accounttrack/default-accounts'
import { DEFAULT_LEAVE_TYPES } from '@/lib/hrtrack/default-leave-types'
import { DEFAULT_LAWYER_CATEGORIES } from '@/lib/default-lawyer-categories'
import { logSecurityEvent } from '@/lib/audit-log'
import { currencyForPhone } from '@/lib/currency/calling-codes'
import { notifyNewSignup } from '@/lib/creator/notify-signup'
import { isSignupGatePaused } from '@/lib/signup-gate'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const slugify = (text: string) =>
  text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '')

export async function POST(request: Request) {
  try {
    const { userId, email, orgName, phone, agreementAccepted } = await request.json()

    if (!userId || !email || !orgName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    // The real enforcement point -- a checkbox on the signup page is only
    // a UI nicety, this is what actually gates account creation on
    // accepting the User Agreement (Security Roadmap Stage 6).
    if (agreementAccepted !== true) {
      return NextResponse.json({ error: 'You must accept the User Agreement to create an account' }, { status: 400 })
    }

    const slug = slugify(orgName) + '-' + Math.random().toString(36).slice(2, 7)

    // The calling-code prefix (e.g. +234) picks a sensible default
    // base_currency (e.g. NGN) -- just a starting point, editable from
    // settings until the tenant's first posted transaction locks it in.
    //
    // is_active starts false -- every new signup is created pending until
    // a FirmTrack team member approves it via the Creator Console
    // (src/app/creator/signups/). Enforced at login (src/app/api/auth/login/route.ts)
    // and on every request (proxy.ts). Creator Console staff can pause
    // this gate (src/lib/signup-gate.ts) -- while paused, new orgs are
    // activated immediately instead of joining the pending queue; orgs
    // already pending from before a pause are unaffected.
    const gatePaused = await isSignupGatePaused()
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .insert({ name: orgName, slug, plan: 'free', phone: phone || null, base_currency: currencyForPhone(phone), is_active: gatePaused })
      .select()
      .single()

    if (orgError || !org) {
      return NextResponse.json({ error: 'Could not create organization: ' + orgError?.message }, { status: 500 })
    }

    const { error: userError } = await supabaseAdmin
      .from('users')
      .insert({
        id: userId,
        tenant_id: org.id,
        email,
        role: 'owner',
      })

    if (userError) {
      return NextResponse.json({ error: 'Could not create user profile: ' + userError.message }, { status: 500 })
    }

    const freeModules = ['timetrack', 'movementtrack', 'tasktrack', 'billtrack', 'admin']
    const subscriptionRows = freeModules.map((module) => ({
      tenant_id: org.id,
      module,
      tier: 'free',
      is_active: true,
      price_per_user: 0,
    }))

    await supabaseAdmin.from('subscriptions').insert(subscriptionRows)

    const accountRows = DEFAULT_ACCOUNTS.map((a) => ({ tenant_id: org.id, ...a }))
    await supabaseAdmin.from('chart_of_accounts').insert(accountRows)

    const leaveTypeRows = DEFAULT_LEAVE_TYPES.map((lt) => ({ tenant_id: org.id, ...lt }))
    await supabaseAdmin.from('leave_types').insert(leaveTypeRows)

    const categoryRows = DEFAULT_LAWYER_CATEGORIES.map((c, i) => ({ tenant_id: org.id, name: c.name, sort_order: i + 1, is_default: true, default_rate_ngn: c.rate }))
    await supabaseAdmin.from('lawyer_categories').insert(categoryRows)

    await logSecurityEvent({
      eventType: 'terms_accepted',
      email,
      userId,
      tenantId: org.id,
      request,
      metadata: { version: 'v1' },
    })

    await notifyNewSignup({ orgName, email, orgId: org.id })

    return NextResponse.json({ success: true, organizationId: org.id })
  } catch (err) {
    return NextResponse.json({ error: 'Unexpected error: ' + (err as Error).message }, { status: 500 })
  }
}