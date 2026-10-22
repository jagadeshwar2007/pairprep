'use client';

import React, { useState } from 'react';
import { Plus, Trash2, RotateCcw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Notice } from '@/components/ui/Feedback';
import { GRADE_POINTS, computeSgpa } from '@/lib/academicMath';

type Grade = keyof typeof GRADE_POINTS;
interface Row {
  id: string;
  name: string;
  /** 0 means "not entered yet". */
  credits: number;
  /** '' means "not chosen yet". */
  grade: Grade | '';
}

let nextId = 1;
const blankRow = (): Row => ({ id: `row-${nextId++}`, name: '', credits: 0, grade: '' });
const initialRows = () => [blankRow(), blankRow(), blankRow()];

export function GpaCalculator() {
  const [rows, setRows] = useState<Row[]>(initialRows);

  const update = (id: string, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const remove = (id: string) => setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));

  // Only rows with both credits and a grade count. Nothing is assumed for half-filled rows.
  const complete = rows.filter((r) => r.credits > 0 && r.grade !== '');
  const { totalCredits, totalPoints, sgpa } = computeSgpa(complete.map((r) => ({ credits: r.credits, grade: r.grade })));
  const hasResult = complete.length > 0 && totalCredits > 0;

  return (
    <div className="space-y-6">
      <Notice title="Assumed grading scale">
        Grade points are A+ 10, A 9, B+ 8, B 7, C 6, D 4, F 0. This scale has not been verified against the official ordinance, so treat the
        result as an estimate. SGPA = sum of (credits x grade points) / sum of credits.
      </Notice>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">Your courses</h2>
            <Button variant="outline" size="sm" onClick={() => setRows((prev) => [...prev, blankRow()])}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add course
            </Button>
          </div>

          <ul className="mt-4 space-y-3">
            {rows.map((row, i) => (
              <li key={row.id} className="rounded-control border border-line bg-surface-muted/60 p-3">
                <div className="grid gap-2 sm:grid-cols-[1fr_6.5rem_8.5rem_auto] sm:items-center">
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => update(row.id, { name: e.target.value })}
                    placeholder={`Course ${i + 1} (optional name)`}
                    aria-label={`Course ${i + 1} name`}
                    className="h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <div className="grid grid-cols-2 gap-2 sm:contents">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={12}
                      step="any"
                      value={row.credits === 0 ? '' : row.credits}
                      onChange={(e) => update(row.id, { credits: Math.max(0, Number(e.target.value) || 0) })}
                      placeholder="Credits"
                      aria-label={`Course ${i + 1} credits`}
                      className="h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    <Select
                      aria-label={`Course ${i + 1} grade`}
                      value={row.grade}
                      onChange={(e) => update(row.id, { grade: e.target.value as Grade | '' })}
                    >
                      <option value="">Grade</option>
                      {Object.entries(GRADE_POINTS).map(([letter, pts]) => (
                        <option key={letter} value={letter}>
                          {letter} ({pts})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(row.id)}
                    disabled={rows.length <= 1}
                    className="ml-auto flex h-10 w-10 items-center justify-center rounded-control text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
                    aria-label={`Remove course ${i + 1}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-muted">
            <span>
              {complete.length} of {rows.length} {rows.length === 1 ? 'course' : 'courses'} counted
            </span>
            <button
              type="button"
              onClick={() => setRows(initialRows())}
              className="flex items-center gap-1 transition-colors hover:text-indigo-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" /> Clear all
            </button>
          </div>
        </Card>

        {/* Phones: keep the result in view while typing. Hidden from assistive tech; the card below is the live region. */}
        <div className="sticky bottom-3 z-10 lg:hidden" aria-hidden="true">
          <div className="flex items-center justify-between rounded-card border border-line bg-surface/95 px-4 py-3 shadow-raised backdrop-blur">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Estimated SGPA</span>
            <span className="font-display text-2xl font-semibold text-indigo-700">{hasResult ? sgpa.toFixed(2) : '–'}</span>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Estimated SGPA</p>
            <div className="my-4" aria-live="polite">
              {hasResult ? (
                <>
                  <span className="font-display text-6xl font-semibold text-indigo-700">{sgpa.toFixed(2)}</span>
                  <span className="ml-1 text-sm font-medium text-ink-muted">/ 10.0</span>
                </>
              ) : (
                <p className="py-3 text-sm text-ink-muted">Enter credits and choose a grade for at least one course.</p>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-2 border-t border-line pt-3 text-left">
              <div className="rounded-control border border-line p-2.5">
                <dt className="text-[11px] font-semibold uppercase text-ink-muted">Credits</dt>
                <dd className="text-base font-semibold text-ink">{hasResult ? totalCredits : '–'}</dd>
              </div>
              <div className="rounded-control border border-line p-2.5">
                <dt className="text-[11px] font-semibold uppercase text-ink-muted">Points</dt>
                <dd className="text-base font-semibold text-ink">{hasResult ? totalPoints : '–'}</dd>
              </div>
            </dl>
          </Card>

          <Card className="p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">Assumed scale</h3>
            <dl className="grid grid-cols-2 gap-1.5 text-xs">
              {Object.entries(GRADE_POINTS).map(([letter, pts]) => (
                <div key={letter} className="flex justify-between rounded-control bg-surface-muted px-2 py-1.5">
                  <dt className="font-semibold text-ink">{letter}</dt>
                  <dd className="text-ink-muted">{pts}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
