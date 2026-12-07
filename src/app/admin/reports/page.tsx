import React, { Suspense } from 'react';
import Link from 'next/link';
import { Flag } from 'lucide-react';
import { gateAccount } from '@/components/account/gate';
import { ResolveReportForm } from '@/components/admin/AdminForms';
import { ListSkeleton } from '@/components/workflow/Skeletons';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState, Notice } from '@/components/ui/Feedback';
import { TabNav } from '@/components/ui/Navigation';
import { listAllResources, listProfiles, listReports, profileNamer } from '@/lib/data/admin';
import { REPORT_REASONS, formatDate, friendlyDatabaseError } from '@/lib/workflow';

export const metadata = { title: 'Reports' };

async function Reports({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const gate = await gateAccount('/admin/reports', 'admin');
  if ('fallback' in gate) return gate.fallback;

  const { show } = await searchParams;
  const handled = show === 'handled';
  const [reports, resources, profiles] = await Promise.all([listReports(), listAllResources(), listProfiles()]);
  const error = reports.error ?? resources.error;
  if (error) return <Notice tone="error">{friendlyDatabaseError(error)}</Notice>;

  const nameOf = profileNamer(profiles.data);
  const resourceById = new Map(resources.data.map((r) => [r.id, r]));
  const open = reports.data.filter((r) => r.status === 'open').reverse(); // oldest first
  const closed = reports.data.filter((r) => r.status !== 'open');
  const rows = handled ? closed : open;

  return (
    <div className="space-y-5">
      <TabNav
        label="Report status"
        items={[
          { href: '/admin/reports', label: 'Open', hint: String(open.length), active: !handled },
          { href: '/admin/reports?show=handled', label: 'Handled', hint: String(closed.length), active: handled },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState icon={Flag} title={handled ? 'No handled reports' : 'No open reports'} description="Signed-in students can report a problem with any published resource." />
      ) : (
        <ul className="space-y-3">
          {rows.map((report) => {
            const resource = resourceById.get(report.resource_id);
            return (
              <li key={report.id}>
                <Card className="grid gap-5 p-5 md:grid-cols-[1fr_18rem]">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <Badge variant={report.status === 'open' ? 'warning' : 'neutral'} size="sm">
                        {report.status === 'open' ? 'Open' : report.status === 'resolved' ? 'Resolved' : 'Dismissed'}
                      </Badge>
                      <span>
                        {formatDate(report.created_at, true)} · by {nameOf(report.reporter_id)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-ink">{REPORT_REASONS[report.reason]}</p>
                    {report.details && <p className="whitespace-pre-line text-sm text-ink-muted">{report.details}</p>}
                    <p className="text-sm">
                      Resource:{' '}
                      {resource ? (
                        resource.status === 'published' ? (
                          <Link href={`/resource/${resource.id}`} className="font-medium text-indigo-700 hover:underline">
                            {resource.title}
                          </Link>
                        ) : (
                          <span className="font-medium text-ink">{resource.title} (taken down)</span>
                        )
                      ) : (
                        <span className="text-ink-muted">not found</span>
                      )}
                    </p>
                    {report.status !== 'open' && (
                      <p className="text-xs text-ink-muted">
                        {report.status === 'resolved' ? 'Resolved' : 'Dismissed'} by {nameOf(report.handled_by)} on {formatDate(report.handled_at)}
                        {report.resolution_note ? `: ${report.resolution_note}` : ''}
                      </p>
                    )}
                  </div>
                  {report.status === 'open' && (
                    <div className="border-t border-line pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
                      <p className="mb-2 text-xs text-ink-muted">
                        To remove the resource, take it down from{' '}
                        <Link href="/admin/resources" className="text-indigo-700 hover:underline">
                          Published resources
                        </Link>
                        , then resolve this report.
                      </p>
                      <ResolveReportForm reportId={report.id} />
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function AdminReportsPage(props: { searchParams: Promise<{ show?: string }> }) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Reports searchParams={props.searchParams} />
    </Suspense>
  );
}
