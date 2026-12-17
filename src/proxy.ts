import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { decodeJwtIssuedAt } from '@/lib/jwt'

// Tenant security settings are read with the service-role client because
// regular tenant members may not have an RLS policy to read organizations.
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Supabase's own admin ban API doesn't invalidate an already-issued
  // access token (confirmed empirically -- only token refresh gets
  // blocked), so "sign out everywhere" is enforced here instead: any
  // token issued before sessions_revoked_at is treated as logged out,
  // caught on this user's very next request through the proxy.
  let sessionRevoked = false
  if (user) {
    const { data: profile } = await supabase.from('users').select('sessions_revoked_at').eq('id', user.id).single()
    if (profile?.sessions_revoked_at) {
      const { data: { session } } = await supabase.auth.getSession()
      const iat = session ? decodeJwtIssuedAt(session.access_token) : null
      if (iat !== null && iat * 1000 < new Date(profile.sessions_revoked_at).getTime()) {
        sessionRevoked = true
        await supabase.auth.signOut()
      }
    }
  }

  const path = request.nextUrl.pathname
  const exemptFromAuthRedirect =
    path === '/' ||
    path === '/sw.js' ||
    path === '/manifest.webmanifest' ||
    path === '/offline.html' ||
    path === '/sitemap.xml' ||
    path === '/robots.txt' ||
    path.startsWith('/modules') ||
    path.startsWith('/blog') ||
    path.startsWith('/api') ||
    path.startsWith('/login') ||
    path.startsWith('/register') ||
    path.startsWith('/auth/callback') ||
    path.startsWith('/forgot-password') ||
    path.startsWith('/reset-password') ||
    path.startsWith('/complete-signup') ||
    path.startsWith('/terms') ||
    path.startsWith('/mfa/enroll') ||
    path.startsWith('/mfa/challenge') ||
    path.startsWith('/pending-approval') ||
    path === '/vendor-portal/login' ||
    // Public certificate check, for whoever is handed the document.
    path.startsWith('/verify/') ||
    // NotaryTrack clients have their own sign-in, checked by its API.
    path.startsWith('/notary-portal/') ||
    // The firm's public list of Notaries, when it has chosen to publish one.
    path.startsWith('/notary-directory/') ||
    path.startsWith('/auth/signout')

  if ((!user || sessionRevoked) && !exemptFromAuthRedirect) {
    const url = request.nextUrl.clone()
    // Vendors have their own sign-in page; the staff one is no use to them.
    url.pathname = path.startsWith('/vendor-portal/') ? '/vendor-portal/login' : '/login'
    const redirectResponse = NextResponse.redirect(url)
    // Carries forward the cookie-clearing from signOut() above (applied
    // to supabaseResponse via the ssr client's setAll callback) -- a bare
    // new NextResponse.redirect() wouldn't include it, leaving the
    // now-invalid cookie in the browser to keep tripping this same check
    // on every subsequent request instead of a clean logged-out state.
    for (const cookie of supabaseResponse.cookies.getAll()) {
      redirectResponse.cookies.set(cookie)
    }
    return redirectResponse
  }

  // Pending-approval gate: a brand-new signup's organization starts
  // is_active=false until a FirmTrack team member approves it via the
  // Creator Console. Registration itself already establishes a live
  // session, so this can't rely on the login route alone -- checked here
  // on every request, same enforcement pattern as session-revocation and
  // the MFA gate above/below. Runs before the MFA gate: no point making a
  // pending user enroll MFA before they even have access.
  if (user && !sessionRevoked && !exemptFromAuthRedirect) {
    const { data: profile } = await supabase.from('users').select('tenant_id').eq('id', user.id).single()
    if (profile?.tenant_id) {
      const { data: org } = await supabaseAdmin.from('organizations').select('is_active').eq('id', profile.tenant_id).single()
      if (org && org.is_active === false) {
        const url = request.nextUrl.clone()
        url.pathname = '/pending-approval'
        return NextResponse.redirect(url)
      }
    }
  }

  // MFA gate: a valid, non-revoked session that hasn't completed its
  // second factor yet (or hasn't enrolled one, where the tenant requires
  // it) is sent to /mfa/challenge or /mfa/enroll instead of the app --
  // this is what actually enforces MFA; the login route's own mfaStep
  // response only tells the browser where to go first.
  if (user && !sessionRevoked && !exemptFromAuthRedirect) {
    const { data: aal, error: aalError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aalError || !aal) {
      console.error('Unable to verify session MFA assurance level:', aalError ?? 'No assurance level returned')
      return NextResponse.json({ error: 'Unable to verify MFA status' }, { status: 503 })
    }

    let mfaRedirectPath: string | null = null
    if (aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
      mfaRedirectPath = '/mfa/challenge'
    } else if (aal.nextLevel === 'aal1') {
      const { data: profile, error: profileError } = await supabase
        .from('users')
        .select('tenant_id')
        .eq('id', user.id)
        .maybeSingle()
      if (profileError) {
        console.error('Unable to verify tenant MFA policy:', profileError)
        return NextResponse.json({ error: 'Unable to verify MFA policy' }, { status: 503 })
      }

      if (profile?.tenant_id) {
        const { data: org, error: orgError } = await supabaseAdmin
          .from('organizations')
          .select('mfa_required')
          .eq('id', profile.tenant_id)
          .maybeSingle()
        if (orgError || !org) {
          console.error('Unable to verify tenant MFA policy:', orgError ?? 'Organization not found')
          return NextResponse.json({ error: 'Unable to verify MFA policy' }, { status: 503 })
        }

        if (org.mfa_required) {
          mfaRedirectPath = '/mfa/enroll'
        }
      }
    }

    if (mfaRedirectPath) {
      const url = request.nextUrl.clone()
      url.pathname = mfaRedirectPath
      return NextResponse.redirect(url)
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
