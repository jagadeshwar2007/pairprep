import React, { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ACADEMIC_YEARS, BRANCHES, SUBJECTS } from '@/data/academicData';
import { getPublishedLibrary } from '@/lib/data/library';
import { LibraryStatusNotice } from '@/components/resources/LibraryStatusNotice';
import { CardGridSkeleton } from '@/components/ui/Feedback';
import type { Subject } from '@/types';
import { SubjectResourceView } from '@/components/resources/SubjectResourceView';
import { Badge } from '@/components/ui/Badge';
import { Notice } from '@/components/ui/Feedback';
import { Page, PageHeader } from '@/components/ui/Layout';
import { ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react';
import Link from 'next/link';

interface SubjectDetailsPageProps {
  params: Promise<{
    year: string;
    branch: string;
    semester: string;
    subjectId: string;
  }>;
}

export function generateStaticParams() {
  return SUBJECTS.map((sub) => ({
    year: sub.yearId,
    branch: sub.branchId,
    semester: sub.semester.toString(),
    subjectId: sub.id,
  }));
}

export async function generateMetadata({ params }: SubjectDetailsPageProps) {
  const { subjectId } = await params;
  const subject = SUBJECTS.find((s) => s.id === subjectId);

  if (!subject) {
    return { title: 'Subject not found' };
  }

  const code = subject.courseCode || subject.code;
  const title = subject.title || subject.name;
  return {
    title: code ? `${title} (${code})` : title,
    description: `Resources and course details for ${title}${code ? ` (${code})` : ''} at MNNIT Allahabad.`,
  };
}

export default async function SubjectDetailsPage({ params }: SubjectDetailsPageProps) {
  const { year, branch, semester, subjectId } = await params;
  const semNumber = parseInt(semester, 10);

  const yearData = ACADEMIC_YEARS.find((y) => y.id === year);
  const branchData = BRANCHES.find((b) => b.id === branch);
  const subject = SUBJECTS.find((s) => s.id === subjectId);

  if (!yearData || !branchData || !subject || isNaN(semNumber)) {
    notFound();
  }

  const displayCode = subject.courseCode || subject.code;
  const displayTitle = subject.title || subject.name;
  const ltp = subject.ltp || (subject.L && subject.T && subject.P ? `${subject.L}-${subject.T}-${subject.P}` : null);

  // Neighbouring subjects in the same branch and semester, in catalog order.
  const siblings = SUBJECTS.filter((s) => s.branchId === subject.branchId && s.semester === subject.semester).sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );
  const at = siblings.findIndex((s) => s.id === subject.id);
  const prev = at > 0 ? siblings[at - 1] : null;
  const next = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : null;
  const subjectHref = (s: (typeof SUBJECTS)[number]) => `/resources/${s.yearId}/${s.branchId}/${s.semester}/${s.id}`;

  const facts: Array<[string, string]> = [
    ['Credits', String(subject.credits)],
    ['Type', subject.type ? subject.type.charAt(0).toUpperCase() + subject.type.slice(1) : 'Core'],
  ];
  if (ltp) facts.push(['L-T-P', ltp]);
  if (subject.effectiveFrom) facts.push(['Curriculum from', subject.effectiveFrom]);

  return (
    <Page>
      <PageHeader
        eyebrow={`${branchData.code} · Semester ${semNumber}`}
        title={displayTitle}
        breadcrumbs={[
          { label: 'Resources', href: '/resources' },
          { label: yearData.title, href: `/resources/${yearData.id}` },
          { label: branchData.code, href: `/resources/${yearData.id}/${branchData.id}` },
          { label: `Semester ${semNumber}`, href: `/resources/${yearData.id}/${branchData.id}/${semNumber}` },
          { label: displayCode || displayTitle },
        ]}
        meta={
          <>
            {displayCode ? (
              <Badge variant="neutral" className="font-mono">
                {displayCode}
              </Badge>
            ) : (
              <Badge variant="warning">Course code not listed</Badge>
            )}
            <Badge variant="outline">{branchData.name}</Badge>
          </>
        }
      />

      <section aria-label="Course details" className="space-y-3">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-4">
          {facts.map(([k, v]) => (
            <div key={k} className="bg-white px-4 py-3">
              <dt className="text-xs text-slate-500">{k}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-slate-900">{v}</dd>
            </div>
          ))}
        </dl>

        {subject.sourceUrl && (
          <a
            href={subject.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
          >
            Curriculum source document <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}

        {subject.isQuestionableCode && (
          <Notice tone="warning" title="Course code needs checking">
            The code <code className="rounded bg-amber-100 px-1 font-mono">{displayCode}</code> is recorded as printed in
            the source{subject.note ? ` (${subject.note})` : ''} and may contain a typo. Confirm it with your department.
          </Notice>
        )}

        {subject.note && !subject.isQuestionableCode && <Notice>Source note: {subject.note}</Notice>}
      </section>

      <Suspense fallback={<CardGridSkeleton count={2} />}>
        <SubjectResources subject={subject} />
      </Suspense>

      <nav aria-label="Subjects in this semester" className="grid grid-cols-1 gap-3 border-t border-line pt-6 sm:grid-cols-2">
        {prev ? (
          <Link href={subjectHref(prev)} className="group flex min-w-0 items-center gap-3 rounded-card border border-line bg-surface p-4 transition-colors hover:border-indigo-300">
            <ArrowLeft className="h-4 w-4 shrink-0 text-line-strong group-hover:text-indigo-600" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-xs text-ink-muted">Previous subject</span>
              <span className="block truncate text-sm font-medium text-ink">{prev.title || prev.name}</span>
            </span>
          </Link>
        ) : (
          <span className="hidden sm:block" />
        )}
        {next && (
          <Link href={subjectHref(next)} className="group flex min-w-0 items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 text-right transition-colors hover:border-indigo-300">
            <span className="min-w-0">
              <span className="block text-xs text-ink-muted">Next subject</span>
              <span className="block truncate text-sm font-medium text-ink">{next.title || next.name}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-line-strong group-hover:text-indigo-600" aria-hidden="true" />
          </Link>
        )}
      </nav>
    </Page>
  );
}

/** Published resources for one subject. The library read is cached, so this can be part of the static page. */
async function SubjectResources({ subject }: { subject: Subject }) {
  const library = await getPublishedLibrary();
  const resources = library.resources.filter((r) => r.subjectId === subject.id);
  return (
    <div className="space-y-4">
      <LibraryStatusNotice status={library.status} />
      <SubjectResourceView subject={subject} resources={resources} />
    </div>
  );
}
