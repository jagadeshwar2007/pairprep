import React, { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { CATEGORY_LABELS } from '@/data/resourcesData';
import { DocumentPreview } from '@/components/resources/DocumentPreview';
import { LibraryStatusNotice } from '@/components/resources/LibraryStatusNotice';
import { ReportButton } from '@/components/resources/ReportButton';
import { DetailSkeleton } from '@/components/workflow/Skeletons';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Page, PageHeader } from '@/components/ui/Layout';
import { getPublishedResource } from '@/lib/data/library';
import { findBranch, findSubject, subjectHref, subjectTitle } from '@/lib/catalog';
import { ACADEMIC_YEARS } from '@/data/academicData';
import { formatDate } from '@/lib/workflow';

export const metadata = {
  title: 'Resource',
  description: 'A reviewed study resource from the PairPrep library.',
};

async function ResourceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { status, row } = await getPublishedResource(id);
  if (status !== 'ok') return <LibraryStatusNotice status={status} />;
  if (!row) notFound();

  const subject = findSubject(row.subject_id);
  const branch = findBranch(subject?.branchId);
  const year = ACADEMIC_YEARS.find((y) => y.id === subject?.yearId);
  const href = subjectHref(subject);

  return (
    <>
      <PageHeader
        eyebrow={CATEGORY_LABELS[row.category]?.label ?? 'Resource'}
        title={row.title}
        breadcrumbs={[
          { label: 'Resources', href: '/resources' },
          ...(subject && year && branch
            ? [
                { label: year.title, href: `/resources/${year.id}` },
                { label: branch.code, href: `/resources/${year.id}/${branch.id}` },
                { label: subject.courseCode || subject.code || subject.title || subject.name, href },
              ]
            : []),
          { label: row.title },
        ]}
        meta={
          <>
            <span
              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
              title="Recommended by a reviewer and approved by an administrator."
            >
              <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Reviewed
            </span>
            {branch && <Badge variant="outline">{branch.name}</Badge>}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-label="Document" className="min-w-0">
          <DocumentPreview url={row.source_url} title={row.title} />
        </section>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="space-y-4 p-5">
            {row.description && <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{row.description}</p>}
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-ink-muted">Subject</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {subject && href ? (
                    <Link href={href} className="text-indigo-700 hover:underline">
                      {subjectTitle(subject)}
                    </Link>
                  ) : (
                    'Not in this version of the catalog'
                  )}
                </dd>
              </div>
              {subject && (
                <div>
                  <dt className="text-xs text-ink-muted">Branch and semester</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {branch?.code} · Semester {subject.semester}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-ink-muted">Contributed by</dt>
                <dd className="mt-0.5 font-medium text-ink">{row.contributor_name?.trim() || 'Anonymous contributor'}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Published</dt>
                <dd className="mt-0.5 font-medium text-ink">{formatDate(row.published_at)}</dd>
              </div>
            </dl>
            <p className="border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">
              A reviewer checked this resource and an administrator approved it. Still compare it with your current syllabus.
            </p>
            <ReportButton resourceId={row.id} title={row.title} />
          </Card>
        </aside>
      </div>
    </>
  );
}

export default function ResourcePage(props: { params: Promise<{ id: string }> }) {
  return (
    <Page>
      <Suspense fallback={<DetailSkeleton />}>
        <ResourceDetail params={props.params} />
      </Suspense>
    </Page>
  );
}
