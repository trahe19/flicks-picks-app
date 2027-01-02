import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PROTECTED_PATHS = ['/dashboard', '/guilds', '/profile', '/admin']
const AUTH_PATHS = ['/login', '/signup']

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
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

  // Checked from the signed token (no trip to the auth server on every request); this also
  // refreshes an expired session, same as before.
  const { data: claimsData } = await supabase.auth.getClaims()
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub as string } : null

  const pathname = request.nextUrl.pathname

  const isProtected = PROTECTED_PATHS.some((p) => pathname.startsWith(p))
  const isAuthPath = AUTH_PATHS.some((p) => pathname.startsWith(p))

  // "My profile" shortcut: send it to the real profile address here, before the page renders.
  // (Redirecting from inside the page made React throw mid-render, so it errored, then loaded.)
  if (pathname === '/u/me') {
    const url = request.nextUrl.clone()
    if (user) url.pathname = `/u/${user.id}`
    else {
      url.pathname = '/login'
      url.search = ''
      url.searchParams.set('next', '/u/me' + request.nextUrl.search)
    }
    return NextResponse.redirect(url)
  }

  // Signed-out invite links go to the public invite page (shows the guild, then sign up).
  if (pathname === '/guilds/join' && !user) {
    const inviteUrl = request.nextUrl.clone()
    inviteUrl.pathname = '/join'
    return NextResponse.redirect(inviteUrl)
  }

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = '/login'
    // keep the query string so invite links (?code=…) survive the sign-in round trip
    loginUrl.search = ''
    loginUrl.searchParams.set('next', pathname + request.nextUrl.search)
    return NextResponse.redirect(loginUrl)
  }

  // Personal invite links (?ref=<member id>): remember who invited this visitor, so that when they
  // sign up the two of them follow each other.
  const ref = request.nextUrl.searchParams.get('ref')
  if (!user && ref && /^[0-9a-f-]{36}$/.test(ref)) {
    supabaseResponse.cookies.set('fp_ref', ref, { maxAge: 60 * 60 * 24 * 30, path: '/', sameSite: 'lax', httpOnly: true })
  }

  if (isAuthPath && user) {
    const dashboardUrl = request.nextUrl.clone()
    dashboardUrl.pathname = '/dashboard'
    return NextResponse.redirect(dashboardUrl)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
