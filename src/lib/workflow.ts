import type { ReportReason, ReviewDecision, SubmissionStatus } from '@/lib/supabase/types';

/**
 * Pure rules and labels for the submission workflow. The database (RLS and the workflow functions in
 * supabase/migrations/20261022000003_security.sql) is what enforces these; this module mirrors them so the UI only
 * offers actions that can succeed and explains why others are unavailable.
 */

export type BadgeTone = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

export const SUBMISSION_STATUS: Record<SubmissionStatus, { label: string; tone: BadgeTone; description: string }> = {
  submitted: { label: 'Submitted', tone: 'primary', description: 'Waiting for a reviewer to pick it up.' },
  in_review: { label: 'In review', tone: 'primary', description: 'A reviewer is checking it.' },
  changes_requested: {
    label: 'Changes requested',
    tone: 'warning',
    description: 'A reviewer asked for changes. Edit it, then send it back for review.',
  },
  recommended: {
    label: 'Recommended',
    tone: 'success',
    description: 'A reviewer recommended it. It is waiting for an administrator’s final approval.',
  },
  published: { label: 'Published', tone: 'success', description: 'Approved and listed in the library.' },
  rejected: { label: 'Not accepted', tone: 'danger', description: 'An administrator decided not to publish it.' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral', description: 'You withdrew it. It will not be reviewed.' },
};

export const ALL_SUBMISSION_STATUSES = Object.keys(SUBMISSION_STATUS) as SubmissionStatus[];

/** Statuses that are still moving through review. */
export const OPEN_STATUSES: SubmissionStatus[] = ['submitted', 'in_review', 'changes_requested', 'recommended'];
export const CLOSED_STATUSES: SubmissionStatus[] = ['published', 'rejected', 'withdrawn'];

export function isSubmissionStatus(value: string): value is SubmissionStatus {
  return value in SUBMISSION_STATUS;
}

/** Counts per status, from rows already loaded (one query instead of seven). */
export function countByStatus(rows: Array<{ status: SubmissionStatus }>): Record<SubmissionStatus, number> {
  const counts: Record<SubmissionStatus, number> = {
    submitted: 0,
    in_review: 0,
    changes_requested: 0,
    recommended: 0,
    published: 0,
    rejected: 0,
    withdrawn: 0,
  };
  for (const r of rows) counts[r.status] += 1;
  return counts;
}

/* ---------------------------------------------------------------- Submitter */

/** RLS `submissions_update_own_content`: content can change only while submitted or awaiting changes. */
export function canEditSubmission(status: SubmissionStatus): boolean {
  return status === 'submitted' || status === 'changes_requested';
}

/** `withdraw_submission` accepts any status that has not been decided. */
export function canWithdrawSubmission(status: SubmissionStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/** `resubmit_submission` only applies after a reviewer asked for changes. */
export function canResubmitSubmission(status: SubmissionStatus): boolean {
  return status === 'changes_requested';
}

/* ----------------------------------------------------------------- Reviewer */

/** `submit_review` refuses anything outside these statuses. */
export const REVIEWABLE_STATUSES: SubmissionStatus[] = ['submitted', 'in_review', 'recommended'];

export function isReviewable(status: SubmissionStatus): boolean {
  return REVIEWABLE_STATUSES.includes(status);
}

export const REVIEW_DECISIONS: Record<ReviewDecision, { label: string; description: string; needsComment: boolean; tone: BadgeTone }> = {
  comment: {
    label: 'Comment only',
    description: 'Leave a note for the contributor without changing the decision.',
    needsComment: true,
    tone: 'neutral',
  },
  request_changes: {
    label: 'Request changes',
    description: 'Send it back to the contributor with what needs fixing.',
    needsComment: true,
    tone: 'warning',
  },
  recommend_approval: {
    label: 'Recommend approval',
    description: 'Passes your review. An administrator still has to approve it before it is published.',
    needsComment: false,
    tone: 'success',
  },
  recommend_rejection: {
    label: 'Recommend rejection',
    description: 'Tell administrators it should not be published, and why.',
    needsComment: true,
    tone: 'danger',
  },
};

export const REVIEW_DECISION_ORDER: ReviewDecision[] = ['recommend_approval', 'request_changes', 'comment', 'recommend_rejection'];

export function isReviewDecision(value: string): value is ReviewDecision {
  return value in REVIEW_DECISIONS;
}

/** Decisions whose comment is written to the contributor. Recommendations are notes for administrators. */
export function isContributorFeedback(decision: ReviewDecision): boolean {
  return decision === 'comment' || decision === 'request_changes';
}

export const REVIEW_COMMENT_MAX = 2000;

/** Mirrors the `review_needs_comment` constraint. Returns an error message or null. */
export function validateReview(decision: string, comment: string): string | null {
  if (!isReviewDecision(decision)) return 'Choose a decision.';
  const text = comment.trim();
  if (REVIEW_DECISIONS[decision].needsComment && text.length === 0) return 'Add a comment explaining this decision.';
  if (text.length > REVIEW_COMMENT_MAX) return `Keep the comment under ${REVIEW_COMMENT_MAX} characters.`;
  return null;
}

/* ------------------------------------------------------------ Administrator */

export interface PublishCheckInput {
  status: SubmissionStatus;
  submitterId: string;
  adminId: string;
  subjectId: string | null;
  autoCheckStatus: 'pending' | 'passed' | 'flagged';
  /** Reviewer ids that recommended approval. */
  approvingReviewerIds: string[];
}

/** Everything `publish_submission` checks, in the same order. Empty array = publishable. */
export function publishBlockers(input: PublishCheckInput): string[] {
  const blockers: string[] = [];
  if (input.submitterId === input.adminId) blockers.push('You cannot approve your own submission.');
  if (input.status !== 'recommended') blockers.push('A reviewer must recommend approval first.');
  else if (!input.approvingReviewerIds.some((id) => id !== input.adminId)) {
    blockers.push('The recommendation must come from a reviewer other than you.');
  }
  if (input.autoCheckStatus === 'flagged') blockers.push('Automated checks flagged this submission.');
  if (!input.subjectId) blockers.push('Assign a catalog subject before publishing.');
  return blockers;
}

export function canRejectSubmission(status: SubmissionStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/* ------------------------------------------------------------------ Reports */

export const REPORT_REASONS: Record<ReportReason, string> = {
  broken_link: 'The link is broken or the file will not open',
  wrong_subject: 'Listed under the wrong subject or semester',
  incorrect_content: 'The content is wrong or outdated',
  copyright: 'Copyright concern',
  inappropriate: 'Inappropriate content',
  other: 'Something else',
};

export function isReportReason(value: string): value is ReportReason {
  return value in REPORT_REASONS;
}

/* ------------------------------------------------------------------ Helpers */

/** Postgres error text from the workflow functions is lower-case; present it as a sentence. */
export function friendlyDatabaseError(message: string | undefined | null): string {
  const text = (message ?? '').trim();
  if (!text) return 'Something went wrong. Try again.';
  if (/permission denied|not permitted|row-level security/i.test(text)) return 'You do not have permission to do that.';
  if (/does not exist|schema cache|relation .* not found/i.test(text)) {
    return 'The database is not set up yet. An administrator needs to apply the PairPrep migrations.';
  }
  if (/fetch failed|network|ECONNREFUSED|ENOTFOUND/i.test(text)) return 'Could not reach the server. Check your connection and try again.';
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

/** Short, stable label for an account id when no display name exists. */
export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function formatDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
    timeZone: 'Asia/Kolkata',
  });
}
