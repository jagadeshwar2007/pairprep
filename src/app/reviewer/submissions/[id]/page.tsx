import React, { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { gateAccount } from '@/components/account/gate';
import { DocumentPreview } from '@/components/resources/DocumentPreview';
import { ReviewForm } from '@/components/workflow/ReviewForm';
import { ReviewHistory, StatusPanel, SubmissionDetails } from '@/components/workflow/SubmissionViews';
import { DetailSkeleton } from '@/components/workflow/Skeletons';
import { Breadcrumbs } from '@/components/academic/Breadcrumbs';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Feedback';
import { getSubmission, listReviews } from '@/lib/data/submissions';
import { reviewerScope } from '@/lib/data/reviewer';
import { SUBMISSION_STATUS, friendlyDatabaseError, isReviewable } from '@/lib/workflow';

export const metadata = { title: 'Review' };

async function ReviewSubmission({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await gateAccount(`/reviewer/submissions/${id}`, 'reviewer');
  if ('fallback' in gate) return gate.fallback;
  const { account } = gate;

  const { data: row, error } = await getSubmission(id);
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;
  if (!row) notFound();

  // RLS already hides what a reviewer may not see; administrators can see everything, so check the grant here too.
  const scope = reviewerScope(account);
  const covered = scope.branchIds.includes(row.branch_id) || (row.subject_id !== null && scope.subjectIds.includes(row.subject_id));
  const own = row.submitter_id === account.id;
  if (!covered && !own) notFound();

  const { data: reviews } = await listReviews({ submissionId: row.id });

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'Reviewer', href: '/reviewer' }, { label: 'Queue', href: '/reviewer/queue' }, { label: row.title }]} />
      <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{row.title}</h2>

      {row.auto_check_status === 'flagged' && (
        <Notice tone="warning" title="Flagged by automated checks">
          {row.auto_check_notes || 'An automated check flagged this submission. It cannot be published while flagged.'}
        </Notice>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <SubmissionDetails row={row} />
          </Card>
          <section className="space-y-3">
            <h3 className="font-display text-xl font-semibold text-ink">Document</h3>
            <DocumentPreview url={row.source_url} title={row.title} />
          </section>
          <section className="space-y-3">
            <h3 className="font-display text-xl font-semibold text-ink">Review history</h3>
            <ReviewHistory reviews={reviews} nameFor={(r) => (r.reviewer_id === account.id ? 'You' : 'Another reviewer')} />
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="p-5">
            <StatusPanel row={row}>
              <p className="text-sm text-ink-muted">{SUBMISSION_STATUS[row.status].description}</p>
            </StatusPanel>
          </Card>
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-semibold text-ink">Your review</h3>
            {own ? (
              <Notice>You cannot review your own submission. Another reviewer for this area has to.</Notice>
            ) : isReviewable(row.status) ? (
              <ReviewForm submissionId={row.id} />
            ) : (
              <Notice>
                {row.status === 'changes_requested'
                  ? 'Waiting for the contributor to make changes and send it back.'
                  : 'This submission is closed, so it cannot be reviewed.'}
              </Notice>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

export default function ReviewSubmissionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ReviewSubmission params={props.params} />
    </Suspense>
  );
}
