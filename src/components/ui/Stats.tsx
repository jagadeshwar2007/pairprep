import React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export interface StatItem {
  label: string;
  value: React.ReactNode;
  hint?: string;
  href?: string;
}

/**
 * A row of counts in one bordered strip (the pattern used for catalog health). Every value must come from real
 * data; pass a dash when a number is unknown rather than inventing one.
 */
export function StatGrid({ items, className }: { items: StatItem[]; className?: string }) {
  const cols = items.length >= 5 ? 'lg:grid-cols-5' : items.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3';
  return (
    <dl className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line shadow-card', cols, className)}>
      {items.map((item) => {
        const body = (
          <>
            <dt className="text-xs text-ink-muted">{item.label}</dt>
            <dd className="mt-0.5 text-2xl font-semibold tabular-nums text-ink">{item.value}</dd>
            {item.hint && <dd className="mt-0.5 text-xs text-ink-muted">{item.hint}</dd>}
          </>
        );
        return item.href ? (
          <Link key={item.label} href={item.href} className="block bg-surface px-4 py-3.5 transition-colors hover:bg-indigo-50/50">
            {body}
          </Link>
        ) : (
          <div key={item.label} className="bg-surface px-4 py-3.5">
            {body}
          </div>
        );
      })}
    </dl>
  );
}
