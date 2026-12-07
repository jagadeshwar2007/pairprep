import React, { Suspense } from 'react';
import Link from 'next/link';
import { FileStack, Plus } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { SubmissionList } from '@/components/workflow/SubmissionViews';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { TabNav } from '@/components/ui/Navigation';
import { Page, PageHeader } from '@/components/ui/Layout';
import { buttonClass } from '@/components/ui/Button';
import { listSubmissions } from '@/lib/data/submissions';
import { CLOSED_STATUSES, OPEN_STATUSES, countByStatus, friendlyDatabaseError } from '@/lib/workflow';
import type { SubmissionStatus } from '@/lib/supabase/types';

export const metadata = {
  title: 'My submissions',
  robots: { index: false, follow: false },
};

const FILTERS: Record<string, { label: string; statuses: SubmissionStatus[] | null }> = {
  all: { label: 'All', statuses: null },
  open: { label: 'In progress', statuses: OPEN_STATUSES },
  changes: { label: 'Needs changes', statuses: ['changes_requested'] },
  published: { label: 'Published', statuses: ['published'] },
  closed: { label: 'Closed', statuses: CLOSED_STATUSES.filter((s) => s !== 'published') },
};

async function MySubmissions({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const gate = await gateAccount('/my-submissions');
  if ('fallback' in gate) return gate.fallback;

  const { show } = await searchParams;
  const key = show && show in FILTERS ? show : 'all';
  const { data: rows, error } = await listSubmissions({ submitterId: gate.account.id });
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={FileStack}
        title="You have not submitted anything yet"
        description="Share notes, papers or lab material for a subject. You can follow its review here."
        action={
          <Link href="/submit" className={buttonClass('primary')}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Contribute a resource
          </Link>
        }
      />
    );
  }

  const counts = countByStatus(rows);
  const countFor = (statuses: SubmissionStatus[] | null) => (statuses ? statuses.reduce((n, s) => n + counts[s], 0) : rows.length);
  const filter = FILTERS[key];
  const visible = filter.statuses ? rows.filter((r) => filter.statuses!.includes(r.status)) : rows;

  return (
    <div className="space-y-5">
      {counts.changes_requested > 0 && (
        <Notice tone="warning" title="A reviewer asked for changes">
          {counts.changes_requested === 1 ? 'One submission needs' : `${counts.changes_requested} submissions need`} your attention. Open it, read
          the feedback, edit it and send it back for review.
        </Notice>
      )}
      <TabNav
        label="Filter submissions"
        items={Object.entries(FILTERS).map(([k, f]) => ({
          href: k === 'all' ? '/my-submissions' : `/my-submissions?show=${k}`,
          label: f.label,
          hint: String(countFor(f.statuses)),
          active: k === key,
        }))}
      />
      {visible.length > 0 ? (
        <SubmissionList rows={visible} hrefFor={(r) => `/my-submissions/${r.id}`} />
      ) : (
        <EmptyState title="Nothing here" description="No submissions match this filter." />
      )}
    </div>
  );
}

export default function MySubmissionsPage(props: { searchParams: Promise<{ show?: string }> }) {
  return (
    <Page>
      <PageHeader
        eyebrow="Your account"
        title="My submissions"
        description="Everything you have contributed and where it is in review. Only you, the reviewers covering it and administrators can see these."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'My submissions' }]}
        actions={
          <Link href="/submit" className={buttonClass('primary')}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New submission
          </Link>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <MySubmissions searchParams={props.searchParams} />
      </Suspense>
    </Page>
  );
}
