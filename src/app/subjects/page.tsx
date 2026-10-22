import React from 'react';
import Link from 'next/link';
import { ACADEMIC_YEARS, BRANCHES, SUBJECTS } from '@/data/academicData';
import { Page, PageHeader } from '@/components/ui/Layout';
import { Notice } from '@/components/ui/Feedback';
import { cn } from '@/lib/utils';

export const metadata = {
  title: 'Subjects by branch',
  description: 'Every catalogued B.Tech subject at MNNIT Allahabad, organised by branch and semester.',
};

const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function SubjectsPage() {
  const rows = BRANCHES.map((branch) => {
    const subjects = SUBJECTS.filter((s) => s.branchId === branch.id);
    const counts = new Map<number, number>();
    subjects.forEach((s) => counts.set(s.semester, (counts.get(s.semester) ?? 0) + 1));
    return { branch, total: subjects.length, counts };
  });
  const incomplete = rows.filter((r) => SEMESTERS.some((n) => !r.counts.has(n)));

  return (
    <Page>
      <PageHeader
        eyebrow="Subjects"
        title="Find your subjects"
        description={`Pick a branch and semester. ${SUBJECTS.length} subjects across ${BRANCHES.length} branches are catalogued.`}
        breadcrumbs={[{ label: 'Subjects' }]}
      />

      {incomplete.length > 0 && (
        <Notice title="Some semesters are not in the catalog yet">
          {incomplete.map((r) => `${r.branch.code} (semesters ${SEMESTERS.filter((n) => !r.counts.has(n)).join(', ')})`).join(' · ')}. These
          show as unavailable below rather than being guessed.
        </Notice>
      )}

      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
        {rows.map(({ branch, total, counts }) => (
          <li key={branch.id} id={branch.id} className="scroll-mt-24 px-4 py-5 sm:px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-base font-semibold text-ink">
                <span className="mr-2 font-mono text-xs font-semibold text-indigo-700">{branch.code}</span>
                {branch.name}
              </h2>
              <Link href={`/resources?branch=${branch.id}`} className="text-xs font-medium text-indigo-700 hover:underline">
                {total} subjects · search this branch
              </Link>
            </div>

            <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8" aria-label={`${branch.name} semesters`}>
              {SEMESTERS.map((n) => {
                const count = counts.get(n);
                const year = ACADEMIC_YEARS.find((y) => y.semesters.includes(n))!;
                const base = 'flex h-14 flex-col items-center justify-center rounded-control border text-center';
                return (
                  <li key={n}>
                    {count ? (
                      <Link
                        href={`/resources/${year.id}/${branch.id}/${n}`}
                        className={cn(base, 'border-line bg-surface transition-colors hover:border-indigo-300 hover:bg-indigo-50/60')}
                      >
                        <span className="text-sm font-semibold text-ink">Sem {n}</span>
                        <span className="text-[11px] text-ink-muted">
                          {count} {count === 1 ? 'subject' : 'subjects'}
                        </span>
                      </Link>
                    ) : (
                      <span
                        className={cn(base, 'border-dashed border-line bg-surface-muted text-ink-muted')}
                        title="No subjects are listed for this semester yet"
                        aria-label={`Semester ${n}: not in the catalog yet`}
                      >
                        <span className="text-sm font-medium">Sem {n}</span>
                        <span className="text-[11px]">not listed</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </Page>
  );
}
