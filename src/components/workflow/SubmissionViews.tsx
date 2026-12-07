import React from 'react';
import Link from 'next/link';
import { ChevronRight, ExternalLink, MessageSquare } from 'lucide-react';
import { CATEGORY_LABELS } from '@/data/resourcesData';
import { findSubject, placeLabel, subjectHref, submissionSubjectLabel } from '@/lib/catalog';
import { parseDocumentLink, openLinkLabel } from '@/lib/links';
import { formatDate, REVIEW_DECISIONS } from '@/lib/workflow';
import type { ReviewRow, SubmissionRow } from '@/lib/supabase/types';
import { Badge } from '@/components/ui/Badge';
import { buttonClass } from '@/components/ui/Button';
import { ReviewDecisionBadge, SubmissionStatusBadge } from './StatusBadge';

/* ------------------------------------------------------------- List */

/** A compact list of submissions that reads well from phone width up. */
export function SubmissionList({
  rows,
  hrefFor,
  showSubmitter,
}: {
  rows: SubmissionRow[];
  hrefFor: (row: SubmissionRow) => string;
  /** Administrators see who sent it. */
  showSubmitter?: (row: SubmissionRow) => string;
}) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {rows.map((row) => (
        <li key={row.id}>
          <Link href={hrefFor(row)} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-indigo-50/40 sm:px-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <SubmissionStatusBadge status={row.status} />
                <Badge variant="neutral" size="sm">
                  {CATEGORY_LABELS[row.category]?.label ?? row.category}
                </Badge>
              </div>
              <p className="mt-1.5 truncate text-[15px] font-semibold text-ink group-hover:text-indigo-800">{row.title}</p>
              <p className="mt-0.5 truncate text-xs text-ink-muted">
                {submissionSubjectLabel(row)} · {placeLabel(row.branch_id, row.semester)}
                {showSubmitter ? ` · ${showSubmitter(row)}` : ''}
              </p>
            </div>
            <div className="hidden shrink-0 text-right text-xs text-ink-muted sm:block">
              <p>Updated</p>
              <p className="font-medium text-ink">{formatDate(row.updated_at)}</p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-line-strong group-hover:text-indigo-600" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------- Details */

export function SubmissionDetails({ row }: { row: SubmissionRow }) {
  const subject = findSubject(row.subject_id);
  const href = subjectHref(subject);
  const link = parseDocumentLink(row.source_url);

  const items: Array<[string, React.ReactNode]> = [
    ['Type', CATEGORY_LABELS[row.category]?.label ?? row.category],
    [
      'Subject',
      href ? (
        <Link href={href} className="text-indigo-700 hover:underline">
          {submissionSubjectLabel(row)}
        </Link>
      ) : (
        submissionSubjectLabel(row)
      ),
    ],
    ['Branch and semester', placeLabel(row.branch_id, row.semester)],
    ['Credit shown as', row.contributor_name?.trim() || 'Anonymous'],
    ['Submitted', formatDate(row.created_at, true)],
    ['Last updated', formatDate(row.updated_at, true)],
  ];

  return (
    <div className="space-y-5">
      {row.description && <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{row.description}</p>}
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        {items.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-ink-muted">{k}</dt>
            <dd className="mt-0.5 break-words font-medium text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="rounded-control border border-line bg-surface-muted/60 p-3">
        <p className="text-xs text-ink-muted">Document link</p>
        <p className="mt-0.5 break-all font-mono text-xs text-ink">{row.source_url}</p>
        {link.kind !== 'invalid' && (
          <a href={link.openUrl} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass('outline', 'sm', 'mt-2.5')}>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            {openLinkLabel(link)}
          </a>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------- Review history */

export function ReviewHistory({
  reviews,
  nameFor,
  emptyText = 'No reviews yet.',
}: {
  reviews: ReviewRow[];
  /** Who wrote the review, as the viewer may see it. */
  nameFor: (review: ReviewRow) => string;
  emptyText?: string;
}) {
  if (reviews.length === 0) {
    return (
      <p className="flex items-center gap-2 rounded-control border border-dashed border-line-strong px-4 py-5 text-sm text-ink-muted">
        <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
        {emptyText}
      </p>
    );
  }
  return (
    <ol className="space-y-3">
      {reviews.map((r) => (
        <li key={r.id} className="rounded-control border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <ReviewDecisionBadge decision={r.decision} />
            <span className="font-medium text-ink">{nameFor(r)}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={r.created_at}>{formatDate(r.created_at, true)}</time>
          </div>
          {r.comment.trim() ? (
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">{r.comment}</p>
          ) : (
            <p className="mt-2 text-sm text-ink-muted">{REVIEW_DECISIONS[r.decision].label} with no comment.</p>
          )}
        </li>
      ))}
    </ol>
  );
}

/* ---------------------------------------------------- Status explainer */

export function StatusPanel({ row, children }: { row: SubmissionRow; children?: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Status</h2>
        <SubmissionStatusBadge status={row.status} size="md" />
      </div>
      {children}
      {row.decision_note && (
        <div className="rounded-control border border-line bg-surface-muted p-3 text-sm">
          <p className="text-xs font-semibold text-ink-muted">Note from the administrator</p>
          <p className="mt-1 whitespace-pre-line text-ink">{row.decision_note}</p>
        </div>
      )}
      {row.decided_at && <p className="text-xs text-ink-muted">Decided {formatDate(row.decided_at, true)}</p>}
    </div>
  );
}
