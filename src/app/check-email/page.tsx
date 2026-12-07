import React from 'react';
import Link from 'next/link';
import { MailCheck } from 'lucide-react';
import { AuthShell } from '@/components/auth/AuthShell';
import { ResendConfirmationForm } from '@/components/auth/AuthForms';

export const metadata = {
  title: 'Confirm your email',
  robots: { index: false, follow: false },
};

export default function CheckEmailPage() {
  return (
    <AuthShell
      title="Check your email"
      description="We sent a confirmation link to the address you signed up with. Open it in this browser to activate your account."
      footer={
        <>
          Confirmed already?{' '}
          <Link href="/login" className="font-medium text-indigo-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        <div className="flex gap-3 rounded-control border border-line bg-surface-muted p-4 text-sm leading-relaxed text-ink-muted">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" aria-hidden="true" />
          <p>
            The email can take a few minutes to arrive. Check your spam folder too. The link expires, so use the newest one if you ask for
            another.
          </p>
        </div>
        <div>
          <h2 className="mb-3 text-sm font-semibold text-ink">Did not get it?</h2>
          <ResendConfirmationForm />
        </div>
      </div>
    </AuthShell>
  );
}
