'use client';

import React, { useActionState, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { updateDisplayNameAction } from '@/lib/actions/account';
import { IDLE } from '@/lib/actions/state';
import { DISPLAY_NAME_MAX } from '@/lib/authValidation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { FormField, FormResult, describedBy, echoed, fieldError } from '@/components/ui/FormField';

export function DisplayNameForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState(updateDisplayNameAction, IDLE);
  const error = fieldError(state, 'displayName');
  const hint = 'Shown in the header and to administrators. Published resources use the credit name you choose per submission instead.';
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormResult state={state} />
      <FormField label="Name" htmlFor="displayName" error={error} hint={hint}>
        <Input
          id="displayName"
          name="displayName"
          autoComplete="name"
          maxLength={DISPLAY_NAME_MAX}
          defaultValue={echoed(state, 'displayName') ?? current}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy('displayName', error, hint)}
        />
      </FormField>
      <Button type="submit" isLoading={pending}>
        Save name
      </Button>
    </form>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Clipboard blocked: the value is still selectable on screen.
        }
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-indigo-300 cursor-pointer"
      aria-label={copied ? 'Copied' : label}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}
