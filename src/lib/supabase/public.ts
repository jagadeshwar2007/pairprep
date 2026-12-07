import { createClient } from '@supabase/supabase-js';
import { readSupabaseConfig } from './config';
import type { Database } from './types';

/**
 * A client with no session, for public reads (the published library and the catalog). It never touches cookies,
 * so it can be used inside `'use cache'` functions and its results can be shared between visitors.
 * Row Level Security limits it to what an anonymous visitor may see.
 *
 * Returns null when Supabase is not configured, so callers can render a "not connected" state instead of failing.
 */
export function createPublicSupabaseClient() {
  const config = readSupabaseConfig();
  if (!config.ok) return null;
  return createClient<Database>(config.config.url, config.config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // Public reads also run while prerendering; a stalled network must not hang the build.
    global: { fetch: fetchWithTimeout },
  });
}

const PUBLIC_READ_TIMEOUT_MS = 8000;

function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeout = AbortSignal.timeout(PUBLIC_READ_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(input, { ...init, signal });
}
