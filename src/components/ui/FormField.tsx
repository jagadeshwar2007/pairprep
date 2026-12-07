import React from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Notice } from './Feedback';
import type { ActionState } from '@/lib/actions/state';

/**
 * Label + control + hint + error, with the ids wired for screen readers. Pass the control as a child and give it
 * `id={htmlFor}` and `aria-describedby={describedBy(htmlFor, error, hint)}`.
 */
export function FormField({
  label,
  htmlFor,
  error,
  hint,
  optional,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: React.ReactNode;
  optional?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
        {optional && <span className="font-normal text-ink-muted"> (optional)</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${htmlFor}-hint`} className="mt-1.5 text-xs text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${htmlFor}-error`} className="mt-1.5 flex items-center gap-1 text-xs text-rose-700">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
    </div>
  );
}

export function describedBy(id: string, error?: string, hint?: unknown): string | undefined {
  if (error) return `${id}-error`;
  return hint ? `${id}-hint` : undefined;
}

/** The overall result of a Server Action form, announced to screen readers. */
export function FormResult({ state, className }: { state: ActionState; className?: string }) {
  if (state.status === 'idle') return null;
  return (
    <Notice tone={state.status === 'success' ? 'success' : 'error'} live className={cn(className)}>
      {state.message}
    </Notice>
  );
}

export function fieldError(state: ActionState, name: string): string | undefined {
  return state.status === 'error' ? state.fieldErrors?.[name] : undefined;
}

/** A non-secret value the action echoed back after a failed submit (see `fail` in lib/actions/state). */
export function echoed(state: ActionState, name: string): string | undefined {
  return state.status === 'error' ? state.values?.[name] : undefined;
}
