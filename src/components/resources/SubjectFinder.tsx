'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Select } from '@/components/ui/Select';

/** The few fields the finder needs. Built on the server so the client does not download the full dataset. */
export interface FinderSubject {
  id: string;
  title: string;
  code: string;
  credits: number;
  branchId: string;
  semester: number;
  yearId: string;
}

export interface FinderBranch {
  id: string;
  code: string;
  name: string;
}

/**
 * Branch -> semester -> subject picker for the home page. Only semesters that exist for the chosen branch
 * can be selected, so gaps in the catalog are visible instead of leading to empty pages.
 */
export function SubjectFinder({ branches, subjects }: { branches: FinderBranch[]; subjects: FinderSubject[] }) {
  const [branchId, setBranchId] = useState('');
  const [semester, setSemester] = useState('');

  const semesters = useMemo(() => {
    const set = new Set(subjects.filter((s) => s.branchId === branchId).map((s) => s.semester));
    return [...set].sort((a, b) => a - b);
  }, [subjects, branchId]);

  const matches = useMemo(
    () => (branchId && semester ? subjects.filter((s) => s.branchId === branchId && String(s.semester) === semester) : []),
    [subjects, branchId, semester]
  );
  const missing = branchId ? [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => !semesters.includes(n)) : [];
  const shown = matches.slice(0, 6);

  return (
    <section aria-labelledby="finder-title" className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
      <h2 id="finder-title" className="font-display text-xl font-semibold text-ink">
        Find your semester
      </h2>
      <p className="mt-1 text-sm text-ink-muted">Choose your branch and semester to see exactly what you are studying.</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="block text-xs font-semibold text-ink-muted">Branch</span>
          <Select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setSemester('');
            }}
          >
            <option value="">Select a branch</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-semibold text-ink-muted">Semester</span>
          <Select value={semester} onChange={(e) => setSemester(e.target.value)} disabled={!branchId}>
            <option value="">{branchId ? 'Select a semester' : 'Choose a branch first'}</option>
            {semesters.map((n) => (
              <option key={n} value={String(n)}>
                Semester {n}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {missing.length > 0 && (
        <p className="mt-2 text-xs text-ink-muted">
          Semester{missing.length > 1 ? 's' : ''} {missing.join(', ')} {missing.length > 1 ? 'are' : 'is'} not in the catalog for this branch yet.
        </p>
      )}

      <div className="mt-4 min-h-[7.5rem]" aria-live="polite">
        {shown.length > 0 ? (
          <>
            <ul className="divide-y divide-line rounded-control border border-line">
              {shown.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/resources/${s.yearId}/${s.branchId}/${s.semester}/${s.id}`}
                    className="group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-indigo-50/60"
                  >
                    <span className="w-20 shrink-0 truncate font-mono text-[11px] text-ink-muted">{s.code || 'no code'}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{s.title}</span>
                    <span className="shrink-0 text-xs text-ink-muted">{s.credits} cr</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-line-strong transition-colors group-hover:text-indigo-600" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-ink-muted">
              {matches.length > shown.length ? `Showing ${shown.length} of ${matches.length}. ` : `${matches.length} subjects. `}
              <Link href={`/resources?branch=${branchId}&semester=${semester}`} className="font-medium text-indigo-700 hover:underline">
                Open all in the library
              </Link>
            </p>
          </>
        ) : (
          <p className="flex min-h-[7.5rem] items-center justify-center rounded-control border border-dashed border-line px-4 py-6 text-center text-sm text-ink-muted">
            {branchId ? 'Pick a semester to list its subjects.' : 'Your subjects will appear here.'}
          </p>
        )}
      </div>
    </section>
  );
}
