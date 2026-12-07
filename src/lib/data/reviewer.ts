import 'server-only';
import type { Account } from '@/lib/supabase/account';
import type { SubmissionStatus } from '@/lib/supabase/types';
import { listReviews, listSubmissions } from './submissions';

/**
 * Reviewer reads, narrowed to the reviewer's active grants and never including their own submissions. RLS applies the
 * same rule (reviewer_covers_submission); the explicit filters matter for administrators, whom RLS lets see everything.
 */

export function reviewerScope(account: Account) {
  return {
    branchIds: account.reviewerScopes.map((s) => s.branch_id).filter((id): id is string => Boolean(id)),
    subjectIds: account.reviewerScopes.map((s) => s.subject_id).filter((id): id is string => Boolean(id)),
  };
}

export function listQueue(account: Account, statuses: SubmissionStatus[], limit = 200) {
  return listSubmissions({
    scope: reviewerScope(account),
    excludeSubmitterId: account.id,
    statuses,
    oldestFirst: true,
    limit,
  });
}

/** Submissions this reviewer has already reviewed, newest review first. */
export async function listMyReviewedSubmissions(account: Account, statuses?: SubmissionStatus[]) {
  const reviews = await listReviews({ reviewerId: account.id, limit: 500 });
  if (reviews.error) return { reviews: reviews.data, submissions: [], error: reviews.error };
  const ids = [...new Set(reviews.data.map((r) => r.submission_id))];
  const submissions = await listSubmissions({ ids, statuses, excludeSubmitterId: account.id });
  return { reviews: reviews.data, submissions: submissions.data, error: submissions.error };
}
