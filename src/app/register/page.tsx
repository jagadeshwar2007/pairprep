import React from 'react';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/AuthShell';
import { SignUpForm } from '@/components/auth/AuthForms';

export const metadata = {
  title: 'Create an account',
  description: 'Create a PairPrep account to contribute study resources.',
};

export default function RegisterPage() {
  return (
    <AuthShell
      title="Create your account"
      description="You need an account to contribute resources. Browsing the library and the study tools stays open to everyone."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-indigo-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthShell>
  );
}
