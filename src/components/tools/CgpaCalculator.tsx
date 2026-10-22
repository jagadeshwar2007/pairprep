'use client';

import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Feedback';
import { computeCgpa } from '@/lib/academicMath';

const SEMESTER_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

interface Row {
  semester: number;
  /** Raw text so the field can be empty or half-typed. */
  sgpa: string;
  credits: string;
}

const emptyRows = (): Row[] => SEMESTER_NUMBERS.map((n) => ({ semester: n, sgpa: '', credits: '' }));

const inputClass =
  'h-10 w-full rounded-control border bg-surface px-3 text-sm text-ink placeholder:text-slate-400 focus:outline-none focus:ring-2';

export function CgpaCalculator() {
  const [rows, setRows] = useState<Row[]>(emptyRows);

  const update = (semester: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.semester === semester ? { ...r, ...patch } : r)));

  const parsed = rows.map((r) => {
    const sgpa = r.sgpa === '' ? null : Number(r.sgpa);
    const credits = r.credits === '' ? null : Number(r.credits);
    const sgpaInvalid = sgpa !== null && (Number.isNaN(sgpa) || sgpa < 0 || sgpa > 10);
    const creditsInvalid = credits !== null && (Number.isNaN(credits) || credits < 0);
    return { ...r, sgpaValue: sgpa, creditsValue: credits, sgpaInvalid, creditsInvalid };
  });

  // A semester counts only when both numbers are present and valid.
  const counted = parsed.filter(
    (r) => r.sgpaValue !== null && r.creditsValue !== null && !r.sgpaInvalid && !r.creditsInvalid && r.creditsValue > 0
  );
  const { totalCredits, cgpa } = computeCgpa(counted.map((r) => ({ credits: r.creditsValue as number, sgpa: r.sgpaValue as number })));
  const hasResult = counted.length > 0 && totalCredits > 0;

  return (
    <div className="space-y-6">
      <Notice title="How it is calculated">
        CGPA = sum of (semester SGPA x semester credits) / sum of semester credits. Enter the SGPA and credits your own grade sheet shows for each
        semester you have completed; leave the rest empty.
      </Notice>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="p-4 sm:p-6">
          <h2 className="text-base font-semibold text-ink">Completed semesters</h2>

          <ul className="mt-4 space-y-3">
            {parsed.map((r) => (
              <li key={r.semester} className="rounded-control border border-line bg-surface-muted/60 p-3">
                <div className="grid grid-cols-[4.5rem_1fr_1fr] items-start gap-2 sm:gap-3">
                  <span className="pt-2.5 text-sm font-semibold text-ink">Sem {r.semester}</span>
                  <label className="block">
                    <span className="sr-only">Semester {r.semester} SGPA</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min={0}
                      max={10}
                      value={r.sgpa}
                      onChange={(e) => update(r.semester, { sgpa: e.target.value })}
                      placeholder="SGPA"
                      aria-invalid={r.sgpaInvalid || undefined}
                      className={`${inputClass} ${r.sgpaInvalid ? 'border-rose-400 focus:ring-rose-300' : 'border-line-strong focus:border-indigo-500 focus:ring-indigo-500/20'}`}
                    />
                    {r.sgpaInvalid && <span className="mt-1 block text-xs text-rose-600">Between 0 and 10</span>}
                  </label>
                  <label className="block">
                    <span className="sr-only">Semester {r.semester} credits</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      value={r.credits}
                      onChange={(e) => update(r.semester, { credits: e.target.value })}
                      placeholder="Credits"
                      aria-invalid={r.creditsInvalid || undefined}
                      className={`${inputClass} ${r.creditsInvalid ? 'border-rose-400 focus:ring-rose-300' : 'border-line-strong focus:border-indigo-500 focus:ring-indigo-500/20'}`}
                    />
                    {r.creditsInvalid && <span className="mt-1 block text-xs text-rose-600">Cannot be negative</span>}
                  </label>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-muted">
            <span>{counted.length} of 8 semesters counted</span>
            <button
              type="button"
              onClick={() => setRows(emptyRows())}
              className="flex items-center gap-1 transition-colors hover:text-indigo-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" /> Clear all
            </button>
          </div>
        </Card>

        {/* Phones: keep the result in view while typing. Hidden from assistive tech; the card below is the live region. */}
        <div className="sticky bottom-3 z-10 lg:hidden" aria-hidden="true">
          <div className="flex items-center justify-between rounded-card border border-line bg-surface/95 px-4 py-3 shadow-raised backdrop-blur">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Estimated CGPA</span>
            <span className="font-display text-2xl font-semibold text-indigo-700">{hasResult ? cgpa.toFixed(2) : '–'}</span>
          </div>
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card className="p-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Estimated CGPA</p>
            <div className="my-4" aria-live="polite">
              {hasResult ? (
                <>
                  <span className="font-display text-6xl font-semibold text-indigo-700">{cgpa.toFixed(2)}</span>
                  <span className="ml-1 text-sm font-medium text-ink-muted">/ 10.0</span>
                </>
              ) : (
                <p className="py-3 text-sm text-ink-muted">Enter an SGPA and its credits for at least one semester.</p>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-2 border-t border-line pt-3 text-left">
              <div className="rounded-control border border-line p-2.5">
                <dt className="text-[11px] font-semibold uppercase text-ink-muted">Credits</dt>
                <dd className="text-base font-semibold text-ink">{hasResult ? totalCredits : '–'}</dd>
              </div>
              <div className="rounded-control border border-line p-2.5">
                <dt className="text-[11px] font-semibold uppercase text-ink-muted">Rough %</dt>
                <dd className="text-base font-semibold text-ink">{hasResult ? `${(cgpa * 9.5).toFixed(1)}%` : '–'}</dd>
              </div>
            </dl>
            <p className="mt-3 text-left text-[11px] leading-relaxed text-ink-muted">
              The percentage uses a x 9.5 factor, which is only a common convention. It is not an official conversion; ask the relevant office or
              recruiter how they convert.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
