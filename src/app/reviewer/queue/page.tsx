import React, { Suspense } from 'react';
import { Inbox } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { SubmissionList } from '@/components/workflow/SubmissionViews';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { TabNav } from '@/components/ui/Navigation';
import { listQueue } from '@/lib/data/reviewer';
import { countByStatus, friendlyDatabaseError } from '@/lib/workflow';
import type { SubmissionStatus } from '@/lib/supabase/types';

export const metadata = { title: 'Review queue' };

const FILTERS: Array<{ status: SubmissionStatus; label: string; empty: string }> = [
  { status: 'submitted', label: 'Needs review', empty: 'No new submissions in your areas.' },
  { status: 'in_review', label: 'In review', empty: 'Nothing is partly reviewed right now.' },
  { status: 'changes_requested', label: 'Waiting on contributor', empty: 'No submissions are waiting for changes.' },
  { status: 'recommended', label: 'Recommended', empty: 'Nothing is waiting for an administrator.' },
];

async function Queue({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const gate = await gateAccount('/reviewer/queue', 'reviewer');
  if ('fallback' in gate) return gate.fallback;

  const { status } = await searchParams;
  const active = FILTERS.find((f) => f.status === status) ?? FILTERS[0];
  const { data, error } = await listQueue(gate.account, FILTERS.map((f) => f.status));
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;

  const counts = countByStatus(data);
  const rows = data.filter((r) => r.status === active.status);

  return (
    <div className="space-y-5">
      <TabNav
        label="Queue status"
        items={FILTERS.map((f, i) => ({
          href: i === 0 ? '/reviewer/queue' : `/reviewer/queue?status=${f.status}`,
          label: f.label,
          hint: String(counts[f.status]),
          active: f.status === active.status,
        }))}
      />
      <p className="text-sm text-ink-muted">Oldest first. Open a submission to read it, check the link and record your review.</p>
      {rows.length > 0 ? (
        <SubmissionList rows={rows} hrefFor={(r) => `/reviewer/submissions/${r.id}`} />
      ) : (
        <EmptyState icon={Inbox} title="Nothing here" description={active.empty} />
      )}
    </div>
  );
}

export default function ReviewQueuePage(props: { searchParams: Promise<{ status?: string }> }) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Queue searchParams={props.searchParams} />
    </Suspense>
  );
}
