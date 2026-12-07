import 'server-only';
import { cache } from 'react';
import { readSupabaseConfig } from './config';
import { createServerSupabaseClient } from './server';
import type { ReviewerPermissionRow } from './types';

/**
 * The signed-in account, read once per request (React `cache`). This is for deciding what to SHOW. It is not the
 * security boundary: every read is still filtered by Row Level Security and every change is re-checked by the
 * database (column grants and the workflow functions).
 */
export interface Account {
  id: string;
  email: string | null;
  displayName: string | null;
  isAdmin: boolean;
  /** Active (not revoked) reviewer grants. A reviewer is anyone with at least one. */
  reviewerScopes: ReviewerPermissionRow[];
  isReviewer: boolean;
  unreadNotifications: number;
  /** False when the PairPrep tables are missing (migrations not applied to this project). */
  databaseReady: boolean;
}

export type AccountState =
  | { kind: 'not-configured' }
  | { kind: 'signed-out' }
  | { kind: 'signed-in'; account: Account };

export const getAccountState = cache(async (): Promise<AccountState> => {
  if (!readSupabaseConfig().ok) return { kind: 'not-configured' };

  const supabase = await createServerSupabaseClient();
  // getClaims verifies the token; the session cookie's contents are never trusted on their own.
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return { kind: 'signed-out' };

  const id = claims.sub;
  const email = typeof claims.email === 'string' ? claims.email : null;
  const metaName =
    claims.user_metadata && typeof (claims.user_metadata as Record<string, unknown>).full_name === 'string'
      ? ((claims.user_metadata as Record<string, unknown>).full_name as string)
      : null;

  const [profile, scopes, unread] = await Promise.all([
    supabase.from('profiles').select('id, display_name, role').eq('id', id).maybeSingle(),
    supabase
      .from('reviewer_permissions')
      .select('id, reviewer_id, branch_id, subject_id, granted_by, granted_at, revoked_by, revoked_at')
      .eq('reviewer_id', id)
      .is('revoked_at', null),
    supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', id).is('read_at', null),
  ]);

  const databaseReady = !profile.error;
  const row = profile.data as { display_name: string | null; role: string } | null;
  const reviewerScopes = (scopes.data ?? []) as ReviewerPermissionRow[];

  return {
    kind: 'signed-in',
    account: {
      id,
      email,
      displayName: row?.display_name?.trim() || metaName?.trim() || null,
      isAdmin: row?.role === 'admin',
      reviewerScopes,
      isReviewer: reviewerScopes.length > 0,
      unreadNotifications: unread.count ?? 0,
      databaseReady,
    },
  };
});

/** First name-ish label for greetings and the account button. */
export function accountLabel(account: Pick<Account, 'displayName' | 'email'>): string {
  return account.displayName || account.email?.split('@')[0] || 'Your account';
}
