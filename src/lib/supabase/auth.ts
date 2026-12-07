import 'server-only';
import { createServerSupabaseClient } from './server';

export interface SessionUser {
  id: string;
  email: string | null;
}

/**
 * The signed-in user, or null. Uses getClaims(), which verifies the token's signature, rather than getSession(),
 * whose cookie contents must not be trusted on the server.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub, email: typeof data.claims.email === 'string' ? data.claims.email : null };
}

/** Throws unless a user is signed in. For Server Functions and Route Handlers. */
export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new Error('Sign in required.');
  return user;
}

/**
 * Convenience check for server code that wants to fail early or hide an admin-only screen.
 * It is NOT the security boundary: the database independently refuses every administrator-only change
 * (publish_submission, grant_reviewer_permission, ... all check is_admin() themselves).
 */
export async function isAdminUser(): Promise<boolean> {
  const user = await getSessionUser();
  if (!user) return false;
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc('is_admin');
  return !error && data === true;
}
