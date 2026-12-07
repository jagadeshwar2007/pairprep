import React, { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { gateAccount } from '@/components/account/gate';
import { SubmissionForm } from '@/components/submit/SubmissionForm';
import { DetailSkeleton } from '@/components/workflow/Skeletons';
import { Notice } from '@/components/ui/Feedback';
import { Page, PageHeader } from '@/components/ui/Layout';
import { getSubmission } from '@/lib/data/submissions';
import { yearForSemester } from '@/lib/catalog';
import { canEditSubmission, friendlyDatabaseError } from '@/lib/workflow';

export const metadata = {
  title: 'Edit submission',
  robots: { index: false, follow: false },
};

async function EditSubmission({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await gateAccount(`/my-submissions/${id}/edit`);
  if ('fallback' in gate) return gate.fallback;

  const { data: row, error } = await getSubmission(id);
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;
  if (!row || row.submitter_id !== gate.account.id) notFound();
  if (!canEditSubmission(row.status)) redirect(`/my-submissions/${row.id}`);

  return (
    <>
      <PageHeader
        eyebrow="Edit submission"
        title={row.title}
        description={
          row.status === 'changes_requested'
            ? 'Make the changes the reviewer asked for and save. Then send it back for review from the submission page.'
            : 'You can edit a submission until a reviewer starts on it.'
        }
        breadcrumbs={[
          { label: 'My submissions', href: '/my-submissions' },
          { label: row.title, href: `/my-submissions/${row.id}` },
          { label: 'Edit' },
        ]}
      />
      <div className="max-w-3xl">
        <SubmissionForm
          mode="edit"
          submissionId={row.id}
          initial={{
            title: row.title,
            year: yearForSemester(row.semester) ?? '',
            branch: row.branch_id,
            semester: String(row.semester),
            subject: row.subject_id ?? (row.custom_subject ? 'other' : ''),
            customSubject: row.custom_subject ?? '',
            category: row.category,
            sourceUrl: row.source_url,
            description: row.description,
            contributor: row.contributor_name ?? '',
          }}
        />
      </div>
    </>
  );
}

export default function EditSubmissionPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Page>
      <Suspense fallback={<DetailSkeleton />}>
        <EditSubmission params={props.params} />
      </Suspense>
    </Page>
  );
}
