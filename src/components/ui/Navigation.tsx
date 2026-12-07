import React from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------- TabNav */

export interface TabNavItem {
  href: string;
  label: string;
  active?: boolean;
  /** Small secondary text, e.g. a count. */
  hint?: string;
}

/**
 * Link-based segmented navigation (a real page per tab, so back/forward and sharing work).
 * Scrolls horizontally on narrow screens instead of wrapping into a tall block.
 */
export function TabNav({ items, label }: { items: TabNavItem[]; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-1 border-b border-line sm:w-auto">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={cn(
                '-mb-px inline-flex h-10 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors',
                item.active
                  ? 'border-indigo-600 text-indigo-800'
                  : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink'
              )}
            >
              {item.label}
              {item.hint && <span className="text-xs font-normal text-ink-muted">{item.hint}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* -------------------------------------------------------------- ProcessList */

export interface ProcessStep {
  title: string;
  description: string;
}

/**
 * A numbered, read-only description of a process. Used for workflows that are planned but not yet
 * available, so it deliberately has no state, buttons or checkmarks.
 */
export function ProcessList({ steps }: { steps: ProcessStep[] }) {
  return (
    <ol className="space-y-0">
      {steps.map((step, i) => (
        <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
          {i < steps.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px bg-line" aria-hidden="true" />}
          <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface text-sm font-semibold text-indigo-700">
            {i + 1}
          </span>
          <div className="pt-0.5">
            <p className="text-sm font-semibold text-ink">{step.title}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-muted">{step.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------------------------------------------------------------- CheckList */

export function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 text-sm text-ink-muted">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
