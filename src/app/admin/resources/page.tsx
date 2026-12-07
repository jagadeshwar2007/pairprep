import React, { Suspense } from 'react';
import Link from 'next/link';
import { Library } from 'lucide-react';
import { CATEGORY_LABELS } from '@/data/resourcesData';
import { gateAccount } from '@/components/account/gate';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { ActionButton } from '@/components/ui/ActionButton';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { TabNav } from '@/components/ui/Navigation';
import { listAllResources } from '@/lib/data/admin';
import { setResourceStatusAction } from '@/lib/actions/admin';
import { findSubject, placeLabel, subjectTitle } from '@/lib/catalog';
import { formatDate, friendlyDatabaseError } from '@/lib/workflow';

export const metadata = { title: 'Published resources' };

async function Resources({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const gate = await gateAccount('/admin/resources', 'admin');
  if ('fallback' in gate) return gate.fallback;

  const { show } = await searchParams;
  const takenDown = show === 'taken_down';
  const { data, error } = await listAllResources();
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;

  const live = data.filter((r) => r.status === 'published');
  const hidden = data.filter((r) => r.status === 'taken_down');
  const rows = takenDown ? hidden : live;

  return (
    <div className="space-y-5">
      <TabNav
        label="Resource status"
        items={[
          { href: '/admin/resources', label: 'In the library', hint: String(live.length), active: !takenDown },
          { href: '/admin/resources?show=taken_down', label: 'Taken down', hint: String(hidden.length), active: takenDown },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={Library}
          title={takenDown ? 'Nothing taken down' : 'The library is empty'}
          description={takenDown ? 'Resources you take down are listed here and can be restored.' : 'Approved submissions appear here once published.'}
        />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {rows.map((r) => {
            const subject = findSubject(r.subject_id);
            return (
              <li key={r.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral" size="sm">
                      {CATEGORY_LABELS[r.category]?.label ?? r.category}
                    </Badge>
                    <span className="text-xs text-ink-muted">Published {formatDate(r.published_at)}</span>
                  </div>
                  {takenDown ? (
                    <p className="mt-1 text-[15px] font-semibold text-ink">{r.title}</p>
                  ) : (
                    <Link href={`/resource/${r.id}`} className="mt-1 block text-[15px] font-semibold text-ink hover:text-indigo-700">
                      {r.title}
                    </Link>
                  )}
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {subject ? `${subjectTitle(subject)} · ${placeLabel(subject.branchId, subject.semester)}` : r.subject_id}
                    {r.contributor_name ? ` · credited to ${r.contributor_name}` : ''}
                  </p>
                </div>
                {takenDown ? (
                  <ActionButton action={setResourceStatusAction.bind(null, r.id, 'published')} variant="outline" size="sm">
                    Restore
                  </ActionButton>
                ) : (
                  <ActionButton
                    action={setResourceStatusAction.bind(null, r.id, 'taken_down')}
                    variant="outline"
                    size="sm"
                    confirmText="Take this resource down? It disappears from the library until restored."
                  >
                    Take down
                  </ActionButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function AdminResourcesPage(props: { searchParams: Promise<{ show?: string }> }) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Resources searchParams={props.searchParams} />
    </Suspense>
  );
}
