'use client';

import React, { useActionState, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import {
  requestPasswordResetAction,
  resendConfirmationAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
} from '@/lib/actions/auth';
import { IDLE } from '@/lib/actions/state';
import { PASSWORD_MIN } from '@/lib/authValidation';
import { safeNextPath } from '@/lib/links';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Feedback';
import { FormField, FormResult, describedBy, echoed, fieldError } from '@/components/ui/FormField';

function PasswordInput({
  id,
  name,
  autoComplete,
  error,
  hint,
}: {
  id: string;
  name: string;
  autoComplete: 'current-password' | 'new-password';
  error?: string;
  hint?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        autoComplete={autoComplete}
        required
        className="pr-11"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, hint)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:text-ink cursor-pointer"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

const LINK_ERRORS: Record<string, string> = {
  'link-expired': 'That link has expired or was already used. Sign in, or ask for a new link.',
  'link-other-browser': 'Open the link in the same browser you used to request it, or ask for a new one.',
  'not-configured': 'Accounts are not connected on this copy of PairPrep yet.',
};

/* ------------------------------------------------------------------ Sign in */

export function SignInForm() {
  const params = useSearchParams();
  const next = safeNextPath(params.get('next'));
  const linkError = LINK_ERRORS[params.get('error') ?? ''];
  const [state, action, pending] = useActionState(signInAction, IDLE);

  return (
    <form action={action} className="space-y-4" noValidate>
      {linkError && state.status === 'idle' && <Notice tone="warning">{linkError}</Notice>}
      <FormResult state={state} />
      <input type="hidden" name="next" value={next} />
      <FormField label="Email" htmlFor="email" error={fieldError(state, 'email')}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={echoed(state, 'email')}
          required
          aria-invalid={fieldError(state, 'email') ? true : undefined}
          aria-describedby={describedBy('email', fieldError(state, 'email'))}
        />
      </FormField>
      <FormField label="Password" htmlFor="password" error={fieldError(state, 'password')}>
        <PasswordInput id="password" name="password" autoComplete="current-password" error={fieldError(state, 'password')} />
      </FormField>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-medium text-indigo-700 hover:underline">
          Forgot your password?
        </Link>
      </div>
      <Button type="submit" size="lg" className="w-full" isLoading={pending}>
        Sign in
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------------ Sign up */

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpAction, IDLE);
  const err = (n: string) => fieldError(state, n);
  const passwordHint = `At least ${PASSWORD_MIN} characters, with a letter and a number.`;

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormResult state={state} />
      <FormField label="Name" htmlFor="displayName" error={err('displayName')} hint="Shown on your account. It is never published with your resources.">
        <Input
          id="displayName"
          name="displayName"
          autoComplete="name"
          defaultValue={echoed(state, 'displayName')}
          maxLength={80}
          required
          aria-invalid={err('displayName') ? true : undefined}
          aria-describedby={describedBy('displayName', err('displayName'), true)}
        />
      </FormField>
      <FormField label="Email" htmlFor="email" error={err('email')}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={echoed(state, 'email')}
          required
          aria-invalid={err('email') ? true : undefined}
          aria-describedby={describedBy('email', err('email'))}
        />
      </FormField>
      <FormField label="Password" htmlFor="password" error={err('password')} hint={passwordHint}>
        <PasswordInput id="password" name="password" autoComplete="new-password" error={err('password')} hint={passwordHint} />
      </FormField>
      <FormField label="Confirm password" htmlFor="confirmPassword" error={err('confirmPassword')}>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" error={err('confirmPassword')} />
      </FormField>
      <Button type="submit" size="lg" className="w-full" isLoading={pending}>
        Create account
      </Button>
    </form>
  );
}

/* --------------------------------------------------------- Forgot password */

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, IDLE);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormResult state={state} />
      <FormField label="Email" htmlFor="email" error={fieldError(state, 'email')}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={echoed(state, 'email')}
          required
          aria-invalid={fieldError(state, 'email') ? true : undefined}
          aria-describedby={describedBy('email', fieldError(state, 'email'))}
        />
      </FormField>
      <Button type="submit" size="lg" className="w-full" isLoading={pending}>
        Send reset link
      </Button>
    </form>
  );
}

/* ----------------------------------------------------- Resend confirmation */

export function ResendConfirmationForm() {
  const [state, action, pending] = useActionState(resendConfirmationAction, IDLE);
  return (
    <form action={action} className="space-y-3" noValidate>
      <FormResult state={state} />
      <FormField label="Email" htmlFor="email" error={fieldError(state, 'email')}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={echoed(state, 'email')}
          required
          aria-invalid={fieldError(state, 'email') ? true : undefined}
          aria-describedby={describedBy('email', fieldError(state, 'email'))}
        />
      </FormField>
      <Button type="submit" variant="outline" className="w-full" isLoading={pending}>
        Send the confirmation email again
      </Button>
    </form>
  );
}

/* ------------------------------------------------------------ New password */

export function NewPasswordForm({ submitLabel = 'Save new password', successHref }: { submitLabel?: string; successHref?: string }) {
  const [state, action, pending] = useActionState(updatePasswordAction, IDLE);
  const err = (n: string) => fieldError(state, n);
  const hint = `At least ${PASSWORD_MIN} characters, with a letter and a number.`;

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormResult state={state} />
      {state.status === 'success' && successHref && (
        <Link href={successHref} className="block text-sm font-medium text-indigo-700 hover:underline">
          Continue to your dashboard
        </Link>
      )}
      <FormField label="New password" htmlFor="password" error={err('password')} hint={hint}>
        <PasswordInput id="password" name="password" autoComplete="new-password" error={err('password')} hint={hint} />
      </FormField>
      <FormField label="Confirm new password" htmlFor="confirmPassword" error={err('confirmPassword')}>
        <PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" error={err('confirmPassword')} />
      </FormField>
      <Button type="submit" isLoading={pending} className="w-full sm:w-auto">
        {submitLabel}
      </Button>
    </form>
  );
}
