'use client';

import React, { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { CATEGORY_LABELS } from '@/data/resourcesData';
import { createSubmissionAction, listMySubmittedLinksAction } from '@/lib/actions/submissions';
import { IMPORT_COLUMNS, IMPORT_MAX_ROWS, IMPORT_TEMPLATE, parseImportCsv, type ExistingLink, type ImportRow } from '@/lib/driveImport';
import { placeLabel } from '@/lib/catalog';
import type { ResourceCategory } from '@/types';
import { Badge, type BadgeProps } from '@/components/ui/Badge';
import { Button, buttonClass } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Feedback';
import { Textarea } from '@/components/ui/Input';
import { Table, TBody, TD, TH, THead } from '@/components/ui/Table';

type Outcome = { state: 'submitted'; id: string } | { state: 'failed'; message: string } | { state: 'stopped' };

const STATUS_BADGE: Record<string, { label: string; variant: NonNullable<BadgeProps['variant']> }> = {
  ready: { label: 'Ready', variant: 'primary' },
  invalid: { label: 'Needs fixing', variant: 'danger' },
  duplicate: { label: 'Skipped', variant: 'neutral' },
  submitted: { label: 'Submitted', variant: 'success' },
  failed: { label: 'Not saved', variant: 'danger' },
  stopped: { label: 'Not sent yet', variant: 'warning' },
};

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([IMPORT_TEMPLATE], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pairprep-import-template.csv';
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Bulk contribution: each "ready" row is sent through the same Server Action as the contribution form, one at a time,
 * as the signed-in user. Every row becomes an ordinary pending submission that a reviewer and an administrator must
 * approve. Rows are never published here.
 */
export function ImportTool() {
  const fileId = useId();
  const pasteId = useId();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [existing, setExisting] = useState<ExistingLink[] | null>(null);
  const [existingError, setExistingError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, Outcome>>({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [stopReason, setStopReason] = useState<string | null>(null);

  // Load what you have already submitted, so the same document is not sent twice.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await listMySubmittedLinksAction();
        if (cancelled) return;
        if (result.ok) setExisting(result.links);
        else setExistingError(result.message);
      } catch {
        if (!cancelled) setExistingError('Could not check your earlier submissions.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const parsed = useMemo(() => (text.trim() ? parseImportCsv(text, existing ?? []) : null), [text, existing]);
  const rows = parsed?.rows ?? [];
  const pending = rows.filter((r) => r.status === 'ready' && outcomes[r.line]?.state !== 'submitted');
  const submittedCount = Object.values(outcomes).filter((o) => o.state === 'submitted').length;

  const load = (value: string, name: string | null) => {
    setText(value);
    setFileName(name);
    setOutcomes({});
    setStopReason(null);
    setProgress(null);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      load('', null);
      setStopReason('That file is larger than 1 MB. Split it into smaller files.');
      return;
    }
    load(await file.text(), file.name);
  };

  const submitAll = async () => {
    if (pending.length === 0) return;
    if (!window.confirm(`Submit ${pending.length} ${pending.length === 1 ? 'resource' : 'resources'} for review under your account?`)) return;
    setRunning(true);
    setStopReason(null);
    const queue = [...pending];
    setProgress({ done: 0, total: queue.length });

    for (let i = 0; i < queue.length; i++) {
      const row = queue[i];
      let outcome: Outcome;
      try {
        const result = await createSubmissionAction(row.draft);
        if (result.ok) {
          outcome = { state: 'submitted', id: result.id };
          setExisting((prev) => [...(prev ?? []), { url: row.draft.sourceUrl, status: 'submitted' }]);
        } else {
          const message = result.errors ? Object.values(result.errors).filter(Boolean).join(' ') || result.message : result.message;
          outcome = { state: 'failed', message };
          // The database allows a limited number of submissions per account per day; stop and keep the rest.
          if (/limit reached|session has ended|not connected/i.test(result.message)) {
            setOutcomes((prev) => {
              const next = { ...prev, [row.line]: { state: 'stopped' } as Outcome };
              for (const rest of queue.slice(i + 1)) next[rest.line] = { state: 'stopped' };
              return next;
            });
            setStopReason(
              /limit reached/i.test(result.message)
                ? 'You reached the daily submission limit. The rows marked "Not sent yet" can be imported tomorrow: load the same file again and already-submitted rows are skipped.'
                : result.message
            );
            break;
          }
        }
      } catch {
        outcome = { state: 'failed', message: 'Could not reach the server.' };
      }
      setOutcomes((prev) => ({ ...prev, [row.line]: outcome }));
      setProgress({ done: i + 1, total: queue.length });
    }
    setRunning(false);
  };

  const statusOf = (row: ImportRow) => outcomes[row.line]?.state ?? row.status;

  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">1. Prepare a CSV file</h2>
            <p className="mt-1 text-sm text-ink-muted">
              One resource per row, with the columns <code className="font-mono text-xs">{IMPORT_COLUMNS.join(', ')}</code>. Up to{' '}
              {IMPORT_MAX_ROWS} rows per file. Export it from Google Sheets with File &gt; Download &gt; CSV.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Template
          </Button>
        </div>
        <ul className="grid gap-x-6 gap-y-1.5 text-sm text-ink-muted sm:grid-cols-2">
          <li>
            <span className="font-medium text-ink">link</span>: a Google Drive share link, set to &ldquo;Anyone with the link&rdquo;
          </li>
          <li>
            <span className="font-medium text-ink">title</span>: 5 to 150 characters
          </li>
          <li>
            <span className="font-medium text-ink">type</span>: {Object.keys(CATEGORY_LABELS).join(', ')}
          </li>
          <li>
            <span className="font-medium text-ink">branch</span>: CSE, ECE, EE, ME, CE, CHE, PIE, BT, ECM or MME
          </li>
          <li>
            <span className="font-medium text-ink">semester</span>: 1 to 8
          </li>
          <li>
            <span className="font-medium text-ink">subject</span>: the course code, e.g. CSN13400
          </li>
          <li>
            <span className="font-medium text-ink">description</span>, <span className="font-medium text-ink">credit</span>: optional
          </li>
        </ul>
      </Card>

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold text-ink">2. Load it</h2>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={fileId} className={buttonClass('primary', 'md', 'cursor-pointer')}>
            <Upload className="h-4 w-4" aria-hidden="true" /> Choose a CSV file
          </label>
          <input id={fileId} type="file" accept=".csv,text/csv" onChange={onFile} className="sr-only" disabled={running} />
          {fileName && (
            <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> {fileName}
            </span>
          )}
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-indigo-700">Or paste the CSV text</summary>
          <label htmlFor={pasteId} className="sr-only">
            CSV text
          </label>
          <Textarea
            id={pasteId}
            rows={6}
            className="mt-2 font-mono text-xs"
            placeholder={`${IMPORT_COLUMNS.join(',')}\nhttps://drive.google.com/file/d/…/view,OOP unit 1 notes,notes,CSE,3,CSN13401,,SMP CSE`}
            value={fileName ? '' : text}
            onChange={(e) => load(e.target.value, null)}
            disabled={running}
          />
        </details>
        {existingError && <Notice tone="warning">{existingError} Duplicates of your earlier submissions will not be detected.</Notice>}
        {stopReason && !parsed && <Notice tone="error">{stopReason}</Notice>}
        {parsed?.fileErrors.map((e) => (
          <Notice key={e} tone="error" live>
            {e}
          </Notice>
        ))}
      </Card>

      {rows.length > 0 && (
        <section className="space-y-4" aria-labelledby="import-review">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="import-review" className="font-display text-xl font-semibold text-ink">
                3. Check and submit
              </h2>
              <p className="mt-1 text-sm text-ink-muted" aria-live="polite">
                {rows.length} rows: {rows.filter((r) => r.status === 'ready').length} ready,{' '}
                {rows.filter((r) => r.status === 'invalid').length} need fixing, {rows.filter((r) => r.status === 'duplicate').length} skipped.
                {submittedCount > 0 && ` ${submittedCount} submitted.`}
              </p>
            </div>
            <Button onClick={submitAll} isLoading={running} disabled={pending.length === 0 || existing === null}>
              {running && progress
                ? `Submitting ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`
                : `Submit ${pending.length} for review`}
            </Button>
          </div>

          {stopReason && (
            <Notice tone="warning" live>
              {stopReason}
            </Notice>
          )}
          {!running && submittedCount > 0 && (
            <Notice tone="success" live>
              {submittedCount} {submittedCount === 1 ? 'resource was' : 'resources were'} submitted for review. Follow them in{' '}
              <Link href="/my-submissions" className="font-semibold underline">
                My submissions
              </Link>
              . Nothing is published until a reviewer recommends it and an administrator approves it.
            </Notice>
          )}

          <Table aria-label="Rows in the file">
            <THead>
              <tr>
                <TH className="w-14">Row</TH>
                <TH>Resource</TH>
                <TH>Where</TH>
                <TH className="w-36">Status</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((row) => {
                const state = statusOf(row);
                const badge = STATUS_BADGE[state];
                const outcome = outcomes[row.line];
                return (
                  <tr key={row.line} className="align-top">
                    <TD className="tabular-nums text-ink-muted">{row.line}</TD>
                    <TD className="min-w-[14rem]">
                      <p className="font-medium text-ink">{row.draft.title || <span className="text-ink-muted">No title</span>}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {CATEGORY_LABELS[row.draft.category as ResourceCategory]?.label ?? (row.draft.category || 'No type')}
                      </p>
                      {row.problems.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-xs text-rose-700">
                          {row.problems.map((p) => (
                            <li key={p}>{p}</li>
                          ))}
                        </ul>
                      )}
                      {row.notes.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5 text-xs text-ink-muted">
                          {row.notes.map((n) => (
                            <li key={n}>{n}</li>
                          ))}
                        </ul>
                      )}
                      {outcome?.state === 'failed' && <p className="mt-1.5 text-xs text-rose-700">{outcome.message}</p>}
                    </TD>
                    <TD className="min-w-[12rem] text-xs">
                      {row.draft.branch && row.draft.semester ? placeLabel(row.draft.branch, Number(row.draft.semester)) : '—'}
                      {row.subjectLabel && <span className="mt-0.5 block text-ink-muted">{row.subjectLabel}</span>}
                    </TD>
                    <TD>
                      <Badge variant={badge.variant} size="sm">
                        {badge.label}
                      </Badge>
                      {outcome?.state === 'submitted' && (
                        <Link href={`/my-submissions/${outcome.id}`} className="mt-1 block text-xs font-medium text-indigo-700 hover:underline">
                          View
                        </Link>
                      )}
                    </TD>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        </section>
      )}
    </div>
  );
}
