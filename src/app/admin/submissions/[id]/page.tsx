import React, { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { gateAccount } from '@/components/account/gate';
import { AssignSubjectForm, RejectForm } from '@/components/admin/AdminForms';
import { DocumentPreview } from '@/components/resources/DocumentPreview';
import { ReviewHistory, StatusPanel, SubmissionDetails } from '@/components/workflow/SubmissionViews';
import { DetailSkeleton } from '@/components/workflow/Skeletons';
import { Breadcrumbs } from '@/components/academic/Breadcrumbs';
import { ActionButton } from '@/components/ui/ActionButton';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Feedback';
import { getSubmission, listReviews } from '@/lib/data/submissions';
import { listProfiles, profileNamer } from '@/lib/data/admin';
import { publishSubmissionAction } from '@/lib/actions/admin';
import { subjectTitle, subjectsFor } from '@/lib/catalog';
import { SUBMISSION_STATUS, canRejectSubmission, friendlyDatabaseError, publishBlockers } from '@/lib/workflow';

export const metadata = { title: 'Submission' };

async function AdminSubmission({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await gateAccount(`/admin/submissions/${id}`, 'admin');
  if ('fallback' in gate) return gate.fallback;
  const { account } = gate;

  const { data: row, error } = await getSubmission(id);
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;
  if (!row) notFound();

  const [{ data: reviews }, { data: profiles }] = await Promise.all([listReviews({ submissionId: row.id }), listProfiles()]);
  const nameOf = profileNamer(profiles);
  const blockers = publishBlockers({
    status: row.status,
    submitterId: row.submitter_id,
    adminId: account.id,
    subjectId: row.subject_id,
    autoCheckStatus: row.auto_check_status,
    approvingReviewerIds: reviews.filter((r) => r.decision === 'recommend_approval').map((r) => r.reviewer_id),
  });
  const open = canRejectSubmission(row.status);
  const own = row.submitter_id === account.id;
  const subjectOptions = subjectsFor(row.branch_id, row.semester).map((s) => ({ id: s.id, label: subjectTitle(s) }));

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: 'Admin', href: '/admin' }, { label: 'Submissions', href: '/admin/submissions' }, { label: row.title }]} />
      <div>
        <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">{row.title}</h2>
        <p className="mt-1 text-sm text-ink-muted">Submitted by {nameOf(row.submitter_id)}</p>
      </div>

      {own && (
        <Notice tone="warning" title="This is your own submission">
          Another administrator has to approve or reject it.
        </Notice>
      )}
      {row.auto_check_status === 'flagged' && (
        <Notice tone="warning" title="Flagged by automated checks">
          {row.auto_check_notes || 'It cannot be published while flagged.'}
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
            <h3 className="font-display text-xl font-semibold text-ink">Reviews</h3>
            <ReviewHistory reviews={reviews} nameFor={(r) => nameOf(r.reviewer_id)} />
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="p-5">
            <StatusPanel row={row}>
              <p className="text-sm text-ink-muted">{SUBMISSION_STATUS[row.status].description}</p>
            </StatusPanel>
          </Card>

          {open && !own && (
            <>
              <Card className="space-y-4 p-5">
                <h3 className="text-sm font-semibold text-ink">Publish</h3>
                {blockers.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-sm text-ink-muted">It cannot be published yet:</p>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
                      {blockers.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-sm text-ink-muted">A reviewer recommended it and every check passes. Publishing adds it to the public library.</p>
                )}
                <ActionButton
                  action={publishSubmissionAction.bind(null, row.id)}
                  disabled={blockers.length > 0}
                  className="w-full"
                  confirmText="Publish this resource to the library? Students will be able to see it immediately."
                >
                  Approve and publish
                </ActionButton>
              </Card>

              <Card className="p-5">
                <h3 className="mb-3 text-sm font-semibold text-ink">Catalog subject</h3>
                {!row.subject_id && row.custom_subject && (
                  <p className="mb-3 text-sm text-ink-muted">
                    The contributor typed &ldquo;{row.custom_subject}&rdquo;. Match it to a catalog subject before publishing.
                  </p>
                )}
                <AssignSubjectForm submissionId={row.id} options={subjectOptions} current={row.subject_id} />
              </Card>

              <Card className="p-5">
                <h3 className="mb-3 text-sm font-semibold text-ink">Reject</h3>
                <RejectForm submissionId={row.id} />
              </Card>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function AdminSubmissionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <AdminSubmission params={props.params} />
    </Suspense>
  );
}
