import React from 'react';
import Link from 'next/link';
import { accountLabel, getAccountState } from '@/lib/supabase/account';
import { buttonClass } from '@/components/ui/Button';
import { AccountMenu } from './AccountMenu';

/**
 * The account area of the header. It reads the session, so the layout renders it behind a Suspense boundary and
 * the rest of the header stays in the static shell.
 */
export async function AccountNav() {
  const state = await getAccountState();
  if (state.kind === 'not-configured') return null;

  if (state.kind === 'signed-out') {
    return (
      <div className="flex items-center gap-1.5">
        <Link href="/login" className={buttonClass('ghost', 'sm', 'h-9')}>
          Sign in
        </Link>
        <Link href="/register" className={buttonClass('primary', 'sm', 'hidden h-9 lg:inline-flex')}>
          Create account
        </Link>
      </div>
    );
  }

  const { account } = state;
  return (
    <AccountMenu
      label={accountLabel(account)}
      email={account.email}
      isAdmin={account.isAdmin}
      isReviewer={account.isReviewer}
      unread={account.unreadNotifications}
    />
  );
}

export function AccountNavFallback() {
  return <div className="h-9 w-9 animate-pulse rounded-full bg-surface-muted" aria-hidden="true" />;
}
