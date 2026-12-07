import React, { Suspense } from 'react';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { SubmissionList } from '@/components/workflow/SubmissionViews';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { buttonClass } from '@/components/ui/Button';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { listMyReviewedSubmissions } from '@/lib/data/reviewer';
import { OPEN_STATUSES, friendlyDatabaseError } from '@/lib/workflow';

export const metadata = { title: 'My open reviews' };

/** Submissions you have already reviewed that are still moving: follow-ups after changes, or awaiting approval. */
async function Assigned() {
  const gate = await gateAccount('/reviewer/assigned', 'reviewer');
  if ('fallback' in gate) return gate.fallback;

  const { submissions, error } = await listMyReviewedSubmissions(gate.account, OPEN_STATUSES);
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;

  const needsYou = submissions.filter((s) => s.status === 'submitted' || s.status === 'in_review');
  const waiting = submissions.filter((s) => s.status === 'changes_requested' || s.status === 'recommended');

  if (submissions.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="No open reviews"
        description="Submissions you review show up here until they are published, rejected or withdrawn."
        action={
          <Link href="/reviewer/queue" className={buttonClass('primary')}>
            Pick one from the queue
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-ink">Back with you</h2>
        <p className="text-sm text-ink-muted">You reviewed these before and they are open for review again, for example after the contributor made changes.</p>
        {needsYou.length > 0 ? (
          <SubmissionList rows={needsYou} hrefFor={(r) => `/reviewer/submissions/${r.id}`} />
        ) : (
          <p className="rounded-control border border-dashed border-line-strong px-4 py-5 text-sm text-ink-muted">Nothing needs you right now.</p>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-ink">Waiting on someone else</h2>
        <p className="text-sm text-ink-muted">With the contributor for changes, or with an administrator for approval.</p>
        {waiting.length > 0 ? (
          <SubmissionList rows={waiting} hrefFor={(r) => `/reviewer/submissions/${r.id}`} />
        ) : (
          <p className="rounded-control border border-dashed border-line-strong px-4 py-5 text-sm text-ink-muted">Nothing is waiting.</p>
        )}
      </section>
    </div>
  );
}

export default function AssignedReviewsPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Assigned />
    </Suspense>
  );
}
