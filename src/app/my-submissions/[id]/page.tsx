import React, { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { ReviewHistory, StatusPanel, SubmissionDetails } from '@/components/workflow/SubmissionViews';
import { DetailSkeleton } from '@/components/workflow/Skeletons';
import { ActionButton } from '@/components/ui/ActionButton';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Feedback';
import { Page, PageHeader } from '@/components/ui/Layout';
import { ProcessList } from '@/components/ui/Navigation';
import { buttonClass } from '@/components/ui/Button';
import { getSubmission, listReviews } from '@/lib/data/submissions';
import { resubmitSubmissionAction, withdrawSubmissionAction } from '@/lib/actions/submissions';
import {
  SUBMISSION_STATUS,
  canEditSubmission,
  canResubmitSubmission,
  canWithdrawSubmission,
  friendlyDatabaseError,
  isContributorFeedback,
} from '@/lib/workflow';

export const metadata = {
  title: 'Submission',
  robots: { index: false, follow: false },
};

async function SubmissionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await gateAccount(`/my-submissions/${id}`);
  if ('fallback' in gate) return gate.fallback;

  const { data: row, error } = await getSubmission(id);
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;
  // Reviewers and administrators can read other people's submissions; this page is only the contributor's view.
  if (!row || row.submitter_id !== gate.account.id) notFound();

  const { data: reviews } = await listReviews({ submissionId: row.id });
  // Recommendations are notes for administrators; contributors see comments and change requests.
  const feedback = reviews.filter((r) => isContributorFeedback(r.decision));
  const latestChangeRequest = [...feedback].reverse().find((r) => r.decision === 'request_changes');

  return (
    <>
      <PageHeader
        eyebrow="My submission"
        title={row.title}
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'My submissions', href: '/my-submissions' },
          { label: row.title },
        ]}
        actions={
          canEditSubmission(row.status) ? (
            <Link href={`/my-submissions/${row.id}/edit`} className={buttonClass('outline')}>
              <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
            </Link>
          ) : undefined
        }
      />

      {row.status === 'changes_requested' && latestChangeRequest && (
        <Notice tone="warning" title="Changes requested">
          <p className="whitespace-pre-line">{latestChangeRequest.comment}</p>
          <p className="mt-2">Edit the submission, then choose &ldquo;Send back for review&rdquo;.</p>
        </Notice>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <SubmissionDetails row={row} />
          </Card>
          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-ink">Reviewer feedback</h2>
            <ReviewHistory
              reviews={feedback}
              nameFor={() => 'Reviewer'}
              emptyText="No feedback yet. You will get a notification when a reviewer comments."
            />
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="p-5">
            <StatusPanel row={row}>
              <p className="text-sm text-ink-muted">{SUBMISSION_STATUS[row.status].description}</p>
            </StatusPanel>
            {(canResubmitSubmission(row.status) || canWithdrawSubmission(row.status)) && (
              <div className="mt-5 flex flex-col gap-2 border-t border-line pt-4 [&>div]:w-full">
                {canResubmitSubmission(row.status) && (
                  <ActionButton action={resubmitSubmissionAction.bind(null, row.id)} className="w-full">
                    Send back for review
                  </ActionButton>
                )}
                {canWithdrawSubmission(row.status) && (
                  <ActionButton
                    action={withdrawSubmissionAction.bind(null, row.id)}
                    variant="outline"
                    className="w-full"
                    confirmText="Withdraw this submission? It will not be reviewed, and this cannot be undone."
                  >
                    Withdraw
                  </ActionButton>
                )}
              </div>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold text-ink">What happens next</h2>
            <ProcessList
              steps={[
                { title: 'Review', description: 'A reviewer for this branch or subject checks it and may ask for changes.' },
                { title: 'Recommendation', description: 'When it passes, the reviewer recommends it to the administrators.' },
                { title: 'Approval', description: 'An administrator approves it and it appears in the library.' },
              ]}
            />
          </Card>
        </aside>
      </div>
    </>
  );
}

export default function SubmissionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Page>
      <Suspense fallback={<DetailSkeleton />}>
        <SubmissionDetail params={props.params} />
      </Suspense>
    </Page>
  );
}
