import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { getCanonicalPageUrl } from "@/lib/site-origin"

const PUBLIC_PATHS = new Set(['/inicio', '/login', '/actualizar-contrasena', '/terminos', '/privacidad', '/seguridad', '/soporte', '/cuenta-eliminada', '/telegram/connect'])
const PUBLIC_WELL_KNOWN_PATHS = new Set(['/.well-known/oauth-client.json'])
const PUBLIC_ASSET_PATHS = new Set(['/manifest.webmanifest', '/sw.js', '/offline.html', '/robots.txt', '/sitemap.xml'])

export async function updateSession(request: NextRequest) {
  const canonicalPage = getCanonicalPageUrl(request.url, request.method)
  if (canonicalPage) return NextResponse.redirect(canonicalPage, 307)

  // Public installation assets must remain available without a session or database access.
  if (PUBLIC_ASSET_PATHS.has(request.nextUrl.pathname)) {
    return NextResponse.next({ request })
  }
  if (PUBLIC_WELL_KNOWN_PATHS.has(request.nextUrl.pathname)) {
    return NextResponse.next({ request })
  }

  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) => {
          items.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          items.forEach(({ name, value, options }) => response.cookies.set(name, value, options as never))
        },
      },
    },
  )

  const { data: { user } } = await supabase.auth.getUser()
  function redirectWithCookies(path: string) {
    const redirectResponse = NextResponse.redirect(new URL(path, request.url))
    response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie))
    redirectResponse.headers.set('Cache-Control', 'private, no-store')
    return redirectResponse
  }

  const isPublicPath = PUBLIC_PATHS.has(request.nextUrl.pathname)
  const isSignedInSupportPage = user !== null && request.nextUrl.pathname === '/soporte'

  if (user) {
    const { data: deletionJob, error: deletionCheckError } = await supabase
      .from('account_deletion_jobs')
      .select('status')
      .eq('user_id', user.id)
      .maybeSingle()

    if (deletionCheckError) {
      if (request.nextUrl.pathname === '/eliminar-cuenta') {
        response.headers.set('Cache-Control', 'private, no-store')
        return response
      }
      return redirectWithCookies('/eliminar-cuenta?error=No+pudimos+verificar+el+estado+de+la+eliminaci%C3%B3n')
    }

    if (deletionJob?.status === 'data_removed' && request.nextUrl.pathname !== '/eliminar-cuenta') {
      if (request.nextUrl.pathname.startsWith('/api/')) {
        return new NextResponse(JSON.stringify({ error: 'Account closure is pending.' }), {
          status: 410,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' },
        })
      }
      return redirectWithCookies('/eliminar-cuenta')
    }
  }

  if (!user && !isPublicPath && !request.nextUrl.pathname.startsWith('/api/')) {
    if (request.nextUrl.pathname === '/') return redirectWithCookies('/inicio')
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`)
    return redirectWithCookies(`${loginUrl.pathname}${loginUrl.search}`)
  }

  if (user && request.nextUrl.pathname === '/login') {
    const requestedPath = request.nextUrl.searchParams.get('next')
    if (requestedPath && requestedPath.startsWith('/') && !requestedPath.startsWith('//')) {
      try {
        const target = new URL(requestedPath, request.url)
        if (target.origin === request.nextUrl.origin) return redirectWithCookies(`${target.pathname}${target.search}${target.hash}`)
      } catch {
        // Invalid return paths fall back to the authenticated home route.
      }
    }
    return redirectWithCookies('/')
  }

  // Terms and privacy acceptance is versioned in the database. Existing users
  // are guided through renewal before entering protected product routes.
  if (user && !isPublicPath && !request.nextUrl.pathname.startsWith('/api/') && request.nextUrl.pathname !== '/consentimiento') {
    const [{ data: activeDocuments, error: documentsError }, { data: acceptances, error: acceptancesError }] = await Promise.all([
      supabase.from('document_versions').select('id, document_key').eq('is_active', true),
      supabase.from('user_document_acceptances').select('document_version_id').eq('user_id', user.id),
    ])
    const documentKeys = new Set((activeDocuments ?? []).map((document) => document.document_key))
    if (documentsError || acceptancesError || !documentKeys.has('terms') || !documentKeys.has('privacy')) {
      return redirectWithCookies('/consentimiento?error=' + encodeURIComponent('No pudimos verificar los documentos vigentes. Inténtalo de nuevo más tarde.'))
    }
    const acceptedDocumentIds = new Set((acceptances ?? []).map((acceptance) => acceptance.document_version_id))
    const isMissingAcceptance = (activeDocuments ?? []).some((document) => !acceptedDocumentIds.has(document.id))

    if (isMissingAcceptance) {
      const consentUrl = new URL('/consentimiento', request.url)
      consentUrl.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`)
      return redirectWithCookies(`${consentUrl.pathname}${consentUrl.search}`)
    }
  }

  if (!isPublicPath || isSignedInSupportPage) {
    response.headers.set('Cache-Control', 'private, no-store')
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
  }
  return response
}
