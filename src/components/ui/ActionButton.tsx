'use client';

import React, { useState, useTransition } from 'react';
import { Button, type ButtonProps } from './Button';
import { useToast } from './Toast';
import type { ActionState } from '@/lib/actions/state';

interface ActionButtonProps extends Omit<ButtonProps, 'onClick' | 'isLoading'> {
  /** A Server Action with its arguments already bound. */
  action: () => Promise<ActionState>;
  /** Asked with the browser's confirm dialog before running. Use for anything that cannot be undone. */
  confirmText?: string;
}

/**
 * Runs a one-click Server Action (withdraw, publish, revoke, ...) and reports the result. The action itself refreshes
 * the page, so this only shows the message.
 */
export function ActionButton({ action, confirmText, children, ...props }: ActionButtonProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { notify } = useToast();

  const run = () => {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.status === 'error') setError(result.message);
        else if (result.status === 'success') notify(result.message, 'success');
      } catch {
        setError('Something went wrong. Try again.');
      }
    });
  };

  return (
    <div className="inline-flex flex-col items-stretch gap-1">
      <Button type="button" onClick={run} isLoading={pending} {...props}>
        {children}
      </Button>
      {error && (
        <p role="alert" className="max-w-xs text-xs text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
