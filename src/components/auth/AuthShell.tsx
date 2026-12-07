import React from 'react';
import { BookOpenCheck, ShieldCheck, Users } from 'lucide-react';
import { Brand } from '@/components/layout/Navbar';
import { Skeleton } from '@/components/ui/Feedback';

const POINTS = [
  { icon: BookOpenCheck, text: 'Browsing the library and study tools never needs an account.' },
  { icon: Users, text: 'An account lets you contribute resources and follow their review.' },
  { icon: ShieldCheck, text: 'Every contribution is checked by a reviewer and approved by an administrator before it is published.' },
];

/** Centred card for the sign-in, sign-up and recovery screens, with the brand panel beside it on wide screens. */
export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 items-start gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1fr_22rem] lg:gap-14 lg:px-8">
      <div className="mx-auto w-full max-w-md animate-rise-in lg:mx-0">
        <div className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">
          <h1 className="font-display text-3xl font-semibold text-ink">{title}</h1>
          {description && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{description}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-5 text-center text-sm text-ink-muted">{footer}</div>}
      </div>

      <aside className="hidden rounded-card border border-line bg-surface-muted p-6 lg:block">
        <Brand />
        <p className="font-display mt-4 text-2xl font-semibold italic text-indigo-800">Built for Better Learning.</p>
        <ul className="mt-6 space-y-4">
          {POINTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3 text-sm leading-relaxed text-ink-muted">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-indigo-50 text-indigo-700">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="pt-1">{text}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

export function AuthFormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div className="space-y-4" role="status" aria-label="Loading the form">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-1.5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      <Skeleton className="h-12 w-full" />
    </div>
  );
}
