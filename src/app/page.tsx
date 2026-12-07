import React, { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, FileText, Search } from 'lucide-react';
import { BRANCHES, SUBJECTS } from '@/data/academicData';
import { CATEGORY_LABELS } from '@/data/resourcesData';
import { STUDY_TOOLS, STUDY_TOOL_GROUPS } from '@/data/studyTools';
import { getPublishedLibrary } from '@/lib/data/library';
import { LibraryStatusNotice } from '@/components/resources/LibraryStatusNotice';
import { ResourceCard } from '@/components/resources/ResourceCard';
import { SubjectFinder, type FinderBranch, type FinderSubject } from '@/components/resources/SubjectFinder';
import { buttonClass } from '@/components/ui/Button';
import { CardGridSkeleton, EmptyState } from '@/components/ui/Feedback';
import { Page, Section } from '@/components/ui/Layout';
import type { ResourceCategory } from '@/types';

/** Search ideas taken from the real catalog so each one returns results. */
const SEARCH_EXAMPLES = ['Operating System', 'Data Structures', 'Thermodynamics', 'MAN11101'];

export default function HomePage() {
  const categories = Object.keys(CATEGORY_LABELS) as ResourceCategory[];

  // Lean copies for the client-side finder (title, code, credits and placement only).
  const finderBranches: FinderBranch[] = BRANCHES.map((b) => ({ id: b.id, code: b.code, name: b.name }));
  const finderSubjects: FinderSubject[] = SUBJECTS.map((s) => ({
    id: s.id,
    title: s.title ?? s.name,
    code: s.courseCode || s.code || '',
    credits: s.credits,
    branchId: s.branchId,
    semester: s.semester,
    yearId: s.yearId,
  }));

  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:px-8 lg:py-20">
          <div className="animate-rise-in">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-700">For MNNIT Allahabad B.Tech students</p>
            <h1 className="font-display mt-4 text-4xl font-semibold leading-[1.08] text-ink text-balance sm:text-5xl">
              Prepare smarter, from the right material.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
              Find notes, papers and course details by branch, semester and subject, with a clear label on what has and has not been reviewed.
            </p>

            <form action="/resources" method="get" role="search" className="mt-8 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  name="q"
                  autoComplete="off"
                  placeholder="Search a subject or course code"
                  aria-label="Search the library"
                  className="h-12 w-full rounded-control border border-line-strong bg-surface pl-12 pr-4 text-base text-ink placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <button type="submit" className={buttonClass('primary', 'lg')}>
                Search
              </button>
            </form>

            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 text-sm text-ink-muted">
              <span>Try</span>
              {SEARCH_EXAMPLES.map((term) => (
                <Link
                  key={term}
                  href={`/resources?q=${encodeURIComponent(term)}`}
                  className="inline-flex h-8 items-center rounded-full border border-line-strong bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-indigo-300 hover:bg-indigo-50/60"
                >
                  {term}
                </Link>
              ))}
            </p>
            <p className="mt-6 max-w-xl text-sm text-ink-muted">
              {SUBJECTS.length} subjects across {BRANCHES.length} branches are catalogued. Every resource in the library is checked by a reviewer and
              approved by an administrator before it is published.
            </p>
          </div>

          <div className="animate-rise-in [animation-delay:80ms] [animation-fill-mode:backwards]">
            <SubjectFinder branches={finderBranches} subjects={finderSubjects} />
          </div>
        </div>
      </section>

      <Page className="!pt-12">
        <Section
          title="Browse by resource type"
          description="Jump straight to a kind of material."
          action={
            <Link href="/subjects" className="hidden text-sm font-medium text-indigo-700 hover:underline sm:inline">
              Subjects by branch
            </Link>
          }
        >
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {categories.map((c) => (
              <li key={c}>
                <Link
                  href={`/resources?type=${c}`}
                  className="group flex h-full items-center justify-between gap-2 rounded-control border border-line bg-surface px-4 py-3 text-sm font-medium text-ink transition-colors hover:border-indigo-300"
                >
                  {CATEGORY_LABELS[c].label}
                  <ArrowRight className="h-4 w-4 shrink-0 text-line-strong transition-colors group-hover:text-indigo-600" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Recently added">
          <Suspense fallback={<CardGridSkeleton count={2} />}>
            <RecentlyAdded />
          </Suspense>
        </Section>

        <Section
          title="Study tools"
          description="Calculators, planners and practice that work on their own, with no account."
          action={
            <Link href="/tools" className="hidden text-sm font-medium text-indigo-700 hover:underline sm:inline">
              All tools
            </Link>
          }
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {STUDY_TOOL_GROUPS.map((group) => (
              <div key={group.id} className="min-w-0">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">{group.title}</h3>
                <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
                  {STUDY_TOOLS.filter((t) => t.group === group.id).map((t) => {
                    const Icon = t.icon;
                    return (
                      <li key={t.href}>
                        <Link href={t.href} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-indigo-50/50">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-indigo-50 text-indigo-700">
                            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-ink">{t.title}</span>
                            <span className="block truncate text-xs text-ink-muted">{t.description}</span>
                          </span>
                          <ArrowRight className="h-4 w-4 shrink-0 text-line-strong transition-colors group-hover:text-indigo-600" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      </Page>
    </>
  );
}

/** The newest published resources (cached library read). */
async function RecentlyAdded() {
  const library = await getPublishedLibrary();
  const recent = library.resources.slice(0, 4);
  if (recent.length > 0) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {recent.map((r) => (
          <ResourceCard key={r.id} resource={r} showSubject />
        ))}
      </div>
    );
  }
  if (library.status !== 'ok') return <LibraryStatusNotice status={library.status} />;
  return (
    <EmptyState
      icon={FileText}
      title="No resources have been published yet"
      description="Resources appear here once a reviewer has checked them and an administrator has approved them."
      action={
        <>
          <Link href="/submit" className={buttonClass('primary')}>
            Contribute a resource
          </Link>
          <Link href="/subjects" className={buttonClass('outline')}>
            Browse subjects
          </Link>
        </>
      }
    />
  );
}
