import { createBrowserClient } from '@supabase/ssr';
import { requireSupabaseConfig } from './config';
import type { Database } from './types';

/**
 * Supabase client for Client Components. It uses the publishable key, so everything it can do is limited by
 * Row Level Security. Never import a server-only module from here.
 */
export function createBrowserSupabaseClient() {
  const { url, publishableKey } = requireSupabaseConfig();
  return createBrowserClient<Database>(url, publishableKey);
}
