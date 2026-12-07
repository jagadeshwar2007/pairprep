import React from 'react';
import { Skeleton } from '@/components/ui/Feedback';

/** Loading placeholders for the signed-in screens, shaped like what replaces them. */

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-5" role="status" aria-label="Loading">
      <Skeleton className="h-10 w-full max-w-lg" />
      <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="space-y-2 px-5 py-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-8" role="status" aria-label="Loading">
      <div className="space-y-3">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-9 w-2/3" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-4 rounded-card border border-line bg-surface p-6">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="space-y-3 rounded-card border border-line bg-surface p-5">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-8" role="status" aria-label="Loading">
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2 bg-surface px-4 py-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-10" />
          </div>
        ))}
      </div>
      <ListSkeleton rows={3} />
    </div>
  );
}
