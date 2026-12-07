import React, { Suspense } from 'react';
import Link from 'next/link';
import { AuthFormSkeleton, AuthShell } from '@/components/auth/AuthShell';
import { SignInForm } from '@/components/auth/AuthForms';

export const metadata = {
  title: 'Sign in',
  description: 'Sign in to PairPrep to contribute resources and follow their review.',
};

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign in"
      description="Welcome back. Sign in to contribute resources and see how your submissions are doing."
      footer={
        <>
          New to PairPrep?{' '}
          <Link href="/register" className="font-medium text-indigo-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {/* The form reads ?next= and ?error= from the URL, which is only known at request time. */}
      <Suspense fallback={<AuthFormSkeleton />}>
        <SignInForm />
      </Suspense>
    </AuthShell>
  );
}
