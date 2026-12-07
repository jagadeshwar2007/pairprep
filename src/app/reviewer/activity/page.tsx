import React, { Suspense } from 'react';
import Link from 'next/link';
import { History } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { ReviewDecisionBadge } from '@/components/workflow/StatusBadge';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { StatGrid } from '@/components/ui/Stats';
import { listMyReviewedSubmissions } from '@/lib/data/reviewer';
import { formatDate, friendlyDatabaseError } from '@/lib/workflow';

export const metadata = { title: 'Activity' };

async function Activity() {
  const gate = await gateAccount('/reviewer/activity', 'reviewer');
  if ('fallback' in gate) return gate.fallback;

  const { reviews, submissions, error } = await listMyReviewedSubmissions(gate.account);
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;
  if (reviews.length === 0) {
    return <EmptyState icon={History} title="No activity yet" description="Every review you record is listed here, newest first." />;
  }

  const titles = new Map(submissions.map((s) => [s.id, s.title]));
  const count = (d: string) => reviews.filter((r) => r.decision === d).length;

  return (
    <div className="space-y-6">
      <StatGrid
        items={[
          { label: 'Reviews recorded', value: reviews.length },
          { label: 'Recommended approval', value: count('recommend_approval') },
          { label: 'Changes requested', value: count('request_changes') },
          { label: 'Recommended rejection', value: count('recommend_rejection') },
        ]}
      />
      <ol className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
        {reviews.map((r) => (
          <li key={r.id} className="px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <ReviewDecisionBadge decision={r.decision} />
              <time dateTime={r.created_at}>{formatDate(r.created_at, true)}</time>
            </div>
            {titles.has(r.submission_id) ? (
              <Link href={`/reviewer/submissions/${r.submission_id}`} className="mt-1 block text-sm font-semibold text-ink hover:text-indigo-700">
                {titles.get(r.submission_id)}
              </Link>
            ) : (
              <p className="mt-1 text-sm text-ink-muted">A submission outside your current areas</p>
            )}
            {r.comment.trim() && <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{r.comment}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function ReviewerActivityPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Activity />
    </Suspense>
  );
}
