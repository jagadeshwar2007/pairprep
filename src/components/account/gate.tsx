import 'server-only';
import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DatabaseZap, ShieldAlert } from 'lucide-react';
import { getAccountState, type Account } from '@/lib/supabase/account';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState, Notice } from '@/components/ui/Feedback';

export type Gate = { account: Account } | { fallback: React.ReactNode };

/**
 * Decides whether a signed-in page can render. Signed-out visitors are sent to the login page and come back to
 * `next` afterwards. Reviewer and administrator screens check the role here so they can explain what is missing;
 * the database refuses the underlying reads and writes on its own regardless.
 */
export async function gateAccount(next: string, need: 'any' | 'reviewer' | 'admin' = 'any'): Promise<Gate> {
  const state = await getAccountState();

  if (state.kind === 'not-configured') return { fallback: <NotConfigured /> };
  if (state.kind === 'signed-out') redirect(`/login?next=${encodeURIComponent(next)}`);

  const { account } = state;
  if (!account.databaseReady) return { fallback: <DatabaseNotReady /> };

  if (need === 'reviewer' && !account.isReviewer) {
    return {
      fallback: (
        <EmptyState
          icon={ShieldAlert}
          title="Reviewer access is needed"
          description="Reviewers are authorised by an administrator for specific branches or subjects. If you have been asked to review, send an administrator the account ID shown on your account page."
          action={
            <Link href="/account" className={buttonClass('outline')}>
              Go to my account
            </Link>
          }
        />
      ),
    };
  }
  if (need === 'admin' && !account.isAdmin) {
    return {
      fallback: (
        <EmptyState
          icon={ShieldAlert}
          title="Administrators only"
          description="This area is for PairPrep administrators. Administrator access is set directly in the database and cannot be requested from here."
          action={
            <Link href="/dashboard" className={buttonClass('outline')}>
              Back to my dashboard
            </Link>
          }
        />
      ),
    };
  }

  return { account };
}

export function NotConfigured() {
  return (
    <Notice tone="warning" title="Accounts are not connected">
      This copy of PairPrep has no Supabase project configured, so signing in, submissions and reviews are unavailable. Set
      NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then restart the server.
    </Notice>
  );
}

export function DatabaseNotReady() {
  return (
    <EmptyState
      icon={DatabaseZap}
      title="The database is not set up yet"
      description="You are signed in, but the PairPrep tables do not exist in this Supabase project. An administrator needs to apply the migrations in supabase/migrations before this page can load."
    />
  );
}
