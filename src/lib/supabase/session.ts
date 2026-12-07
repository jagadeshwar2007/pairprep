import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { readSupabaseConfig } from './config';

/** Supabase stores the session in cookies named `sb-<project>-auth-token` (possibly chunked as `.0`, `.1`). */
export function hasSupabaseAuthCookie(cookieNames: string[]): boolean {
  return cookieNames.some((name) => name.startsWith('sb-') && name.includes('-auth-token'));
}

/** Pages that only make sense signed in. Used for an early, cookie-only redirect to the login page. */
export const SIGNED_IN_PREFIXES = ['/dashboard', '/account', '/notifications', '/my-submissions', '/submit/import', '/reviewer', '/admin'];

export function isSignedInPath(pathname: string): boolean {
  return SIGNED_IN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Called from proxy.ts. Refreshes an expiring session and writes the new cookies to both the forwarded request
 * and the response. Does nothing (and costs nothing) for visitors without a session cookie or when Supabase is not
 * configured, so public pages are unaffected.
 *
 * Visitors with no session cookie at all are sent straight to the login page from signed-in pages. That is only a
 * convenience (an optimistic check on cookie presence). Authorization is enforced by the database (Row Level
 * Security and the workflow functions) and by server-side checks next to the data access.
 */
export async function refreshSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const config = readSupabaseConfig();
  if (!config.ok) return response;
  if (!hasSupabaseAuthCookie(request.cookies.getAll().map((c) => c.name))) {
    const { pathname, search } = request.nextUrl;
    if (!isSignedInPath(pathname)) return response;
    const login = request.nextUrl.clone();
    login.pathname = '/login';
    login.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(login);
  }

  const supabase = createServerClient(config.config.url, config.config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Validates the token (and refreshes it if needed). Do not put other logic between creating the client and this call.
  await supabase.auth.getClaims();
  return response;
}
