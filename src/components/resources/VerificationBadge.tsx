import React from 'react';
import { ShieldCheck, CircleDashed } from 'lucide-react';
import type { ResourceItem } from '@/types';
import { getResourceStatus } from '@/lib/resourceStatus';
import { cn } from '@/lib/utils';
import { DemoBadge } from './DemoBadge';

/**
 * Shows the resource's real status (see getResourceStatus). It renders "Verified" only when the data
 * supports it; demo resources always render the Demo badge.
 */
export function VerificationBadge({
  resource,
  className,
}: {
  resource: Pick<ResourceItem, 'isDemo' | 'verified' | 'subjectMapping'>;
  className?: string;
}) {
  const status = getResourceStatus(resource);

  if (status.kind === 'demo') return <DemoBadge className={className} />;

  const verified = status.kind === 'verified';
  const Icon = verified ? ShieldCheck : CircleDashed;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold',
        verified ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-line bg-surface-muted text-ink-muted',
        className
      )}
      title={status.description}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {status.label}
    </span>
  );
}
