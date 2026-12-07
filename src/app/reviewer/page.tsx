import React, { Suspense } from 'react';
import Link from 'next/link';
import { Inbox } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { SubmissionList } from '@/components/workflow/SubmissionViews';
import { ReviewDecisionBadge } from '@/components/workflow/StatusBadge';
import { DashboardSkeleton } from '@/components/workflow/Skeletons';
import { Card } from '@/components/ui/Card';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { Section } from '@/components/ui/Layout';
import { StatGrid } from '@/components/ui/Stats';
import { listQueue, listMyReviewedSubmissions } from '@/lib/data/reviewer';
import { findBranch, findSubject, subjectTitle } from '@/lib/catalog';
import { countByStatus, formatDate, friendlyDatabaseError } from '@/lib/workflow';

export const metadata = { title: 'Overview' };

async function ReviewerOverview() {
  const gate = await gateAccount('/reviewer', 'reviewer');
  if ('fallback' in gate) return gate.fallback;
  const { account } = gate;

  const [queue, mine] = await Promise.all([
    listQueue(account, ['submitted', 'in_review', 'changes_requested', 'recommended']),
    listMyReviewedSubmissions(account),
  ]);
  if (queue.error) return <Notice tone="error">{friendlyDatabaseError(queue.error)}</Notice>;

  const counts = countByStatus(queue.data);
  const waiting = queue.data.filter((s) => s.status === 'submitted').slice(0, 5);
  const titles = new Map(mine.submissions.map((s) => [s.id, s.title]));

  return (
    <div className="space-y-8">
      <StatGrid
        items={[
          { label: 'Needs a first review', value: counts.submitted, href: '/reviewer/queue' },
          { label: 'In review', value: counts.in_review, href: '/reviewer/queue?status=in_review' },
          { label: 'Waiting on contributor', value: counts.changes_requested, href: '/reviewer/queue?status=changes_requested' },
          { label: 'Recommended', value: counts.recommended, href: '/reviewer/queue?status=recommended' },
        ]}
      />

      <div className="grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]">
        <Section
          title="Waiting longest"
          description="Oldest submissions nobody has reviewed yet."
          action={
            <Link href="/reviewer/queue" className="text-sm font-medium text-indigo-700 hover:underline">
              Open the queue
            </Link>
          }
        >
          {waiting.length > 0 ? (
            <SubmissionList rows={waiting} hrefFor={(r) => `/reviewer/submissions/${r.id}`} />
          ) : (
            <EmptyState icon={Inbox} title="Nothing waiting" description="Every submission in your areas has had a first review." />
          )}
        </Section>

        <div className="space-y-8">
          <Section title="Your areas">
            <Card className="p-5">
              <ul className="space-y-2 text-sm">
                {account.reviewerScopes.map((scope) => {
                  const subject = findSubject(scope.subject_id);
                  const branch = findBranch(scope.branch_id);
                  return (
                    <li key={scope.id} className="flex items-start justify-between gap-3">
                      <span className="font-medium text-ink">
                        {subject ? subjectTitle(subject) : branch ? `${branch.code}: all subjects` : 'Unknown area'}
                      </span>
                      <span className="shrink-0 text-xs text-ink-muted">{subject ? 'Subject' : 'Branch'}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
                Administrators set these. You never see your own submissions here.
              </p>
            </Card>
          </Section>

          <Section
            title="Your recent reviews"
            action={
              <Link href="/reviewer/activity" className="text-sm font-medium text-indigo-700 hover:underline">
                All activity
              </Link>
            }
          >
            {mine.reviews.length > 0 ? (
              <ul className="divide-y divide-line rounded-card border border-line bg-surface shadow-card">
                {mine.reviews.slice(0, 5).map((r) => (
                  <li key={r.id} className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ReviewDecisionBadge decision={r.decision} />
                      <span className="text-xs text-ink-muted">{formatDate(r.created_at, true)}</span>
                    </div>
                    <Link
                      href={`/reviewer/submissions/${r.submission_id}`}
                      className="mt-1 block truncate text-sm font-medium text-ink hover:text-indigo-700"
                    >
                      {titles.get(r.submission_id) ?? 'Submission no longer in your areas'}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">You have not reviewed anything yet.</p>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

export default function ReviewerOverviewPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ReviewerOverview />
    </Suspense>
  );
}
