import React, { Suspense } from 'react';
import { Inbox } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { SubmissionList } from '@/components/workflow/SubmissionViews';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { TabNav } from '@/components/ui/Navigation';
import { listSubmissions } from '@/lib/data/submissions';
import { listProfiles, profileNamer } from '@/lib/data/admin';
import { ALL_SUBMISSION_STATUSES, SUBMISSION_STATUS, countByStatus, friendlyDatabaseError, isSubmissionStatus } from '@/lib/workflow';

export const metadata = { title: 'Submissions' };

/** Tab order: what needs an administrator first. */
const ORDER = ['recommended', 'submitted', 'in_review', 'changes_requested', 'published', 'rejected', 'withdrawn'] as const;

async function AdminSubmissions({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const gate = await gateAccount('/admin/submissions', 'admin');
  if ('fallback' in gate) return gate.fallback;

  const { status } = await searchParams;
  const active = status && isSubmissionStatus(status) ? status : 'recommended';
  const [submissions, profiles] = await Promise.all([listSubmissions({ limit: 1000 }), listProfiles()]);
  if (submissions.error) return <Notice tone="error">{friendlyDatabaseError(submissions.error)}</Notice>;

  const counts = countByStatus(submissions.data);
  const nameOf = profileNamer(profiles.data);
  const rows = submissions.data.filter((s) => s.status === active);
  if (active === 'recommended' || active === 'submitted') rows.reverse(); // oldest first for queues

  return (
    <div className="space-y-5">
      <TabNav
        label="Submission status"
        items={ORDER.filter((s) => ALL_SUBMISSION_STATUSES.includes(s)).map((s) => ({
          href: s === 'recommended' ? '/admin/submissions' : `/admin/submissions?status=${s}`,
          label: SUBMISSION_STATUS[s].label,
          hint: String(counts[s]),
          active: s === active,
        }))}
      />
      <p className="text-sm text-ink-muted">{SUBMISSION_STATUS[active].description}</p>
      {rows.length > 0 ? (
        <SubmissionList rows={rows} hrefFor={(r) => `/admin/submissions/${r.id}`} showSubmitter={(r) => `by ${nameOf(r.submitter_id)}`} />
      ) : (
        <EmptyState icon={Inbox} title="Nothing here" description={`No submissions are ${SUBMISSION_STATUS[active].label.toLowerCase()}.`} />
      )}
    </div>
  );
}

export default function AdminSubmissionsPage(props: { searchParams: Promise<{ status?: string }> }) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <AdminSubmissions searchParams={props.searchParams} />
    </Suspense>
  );
}
