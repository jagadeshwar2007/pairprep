import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { requireSupabaseConfig } from './config';
import type { Database } from './types';

/**
 * Supabase client for Server Components, Server Functions and Route Handlers. It acts as the signed-in user
 * (session read from cookies) with the publishable key, so Row Level Security still applies to every query.
 *
 * `cookies()` is async in this version of Next.js. Setting cookies is not possible while rendering a Server
 * Component, so that failure is ignored there: proxy.ts refreshes the session cookie on each request instead.
 */
export async function createServerSupabaseClient() {
  const { url, publishableKey } = requireSupabaseConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component; the proxy keeps the session fresh.
        }
      },
    },
  });
}
