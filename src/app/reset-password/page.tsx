import React, { Suspense } from 'react';
import Link from 'next/link';
import { AuthFormSkeleton, AuthShell } from '@/components/auth/AuthShell';
import { NewPasswordForm } from '@/components/auth/AuthForms';
import { NotConfigured } from '@/components/account/gate';
import { Notice } from '@/components/ui/Feedback';
import { buttonClass } from '@/components/ui/Button';
import { getAccountState } from '@/lib/supabase/account';

export const metadata = {
  title: 'Choose a new password',
  robots: { index: false, follow: false },
};

/** The reset email signs the visitor in (auth/callback), so a session must exist here. */
async function ResetPasswordContent() {
  const state = await getAccountState();
  if (state.kind === 'not-configured') return <NotConfigured />;
  if (state.kind === 'signed-out') {
    return (
      <div className="space-y-4">
        <Notice tone="warning" title="This reset link has expired">
          Reset links work once and only for a short time. Ask for a new one and open it in this browser.
        </Notice>
        <Link href="/forgot-password" className={buttonClass('primary', 'lg', 'w-full')}>
          Send a new link
        </Link>
      </div>
    );
  }
  return <NewPasswordForm successHref="/dashboard" />;
}

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" description="Pick a password you do not use anywhere else.">
      <Suspense fallback={<AuthFormSkeleton />}>
        <ResetPasswordContent />
      </Suspense>
    </AuthShell>
  );
}
