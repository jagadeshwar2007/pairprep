import 'server-only';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/ids';
import type { NotificationRow, ReviewRow, SubmissionRow, SubmissionStatus } from '@/lib/supabase/types';

/**
 * Reads for signed-in screens. Every query runs as the signed-in user, so Row Level Security decides what comes back:
 * students get their own submissions, reviewers the ones their grants cover (never their own), administrators all.
 * Filters here narrow the list for the screen; they are not what keeps other people's data out.
 */

export const SUBMISSION_COLUMNS =
  'id, submitter_id, branch_id, semester, subject_id, custom_subject, title, description, category, source_url, contributor_name, status, decision_note, auto_check_status, auto_check_notes, decided_by, decided_at, created_at, updated_at';

export const REVIEW_COLUMNS = 'id, submission_id, reviewer_id, decision, comment, created_at';

export interface ReadResult<T> {
  data: T;
  error: string | null;
}

export async function listSubmissions(options: {
  submitterId?: string;
  excludeSubmitterId?: string;
  statuses?: SubmissionStatus[];
  ids?: string[];
  scope?: { branchIds: string[]; subjectIds: string[] };
  limit?: number;
  oldestFirst?: boolean;
}): Promise<ReadResult<SubmissionRow[]>> {
  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from('resource_submissions')
    .select(SUBMISSION_COLUMNS)
    .order('created_at', { ascending: options.oldestFirst ?? false })
    .limit(options.limit ?? 200);
  if (options.submitterId) query = query.eq('submitter_id', options.submitterId);
  if (options.excludeSubmitterId) query = query.neq('submitter_id', options.excludeSubmitterId);
  if (options.statuses?.length) query = query.in('status', options.statuses);
  if (options.ids) {
    if (options.ids.length === 0) return { data: [], error: null };
    query = query.in('id', options.ids.filter(isUuid));
  }
  if (options.scope) {
    // Ids are catalog ids (lower-case letters, digits, underscore), so they are safe inside the filter string.
    const safe = (ids: string[]) => ids.filter((id) => /^[a-z0-9_]+$/.test(id));
    const parts = [
      safe(options.scope.branchIds).length ? `branch_id.in.(${safe(options.scope.branchIds).join(',')})` : '',
      safe(options.scope.subjectIds).length ? `subject_id.in.(${safe(options.scope.subjectIds).join(',')})` : '',
    ].filter(Boolean);
    if (parts.length === 0) return { data: [], error: null };
    query = query.or(parts.join(','));
  }
  const { data, error } = await query;
  return { data: (data ?? []) as unknown as SubmissionRow[], error: error?.message ?? null };
}

export async function getSubmission(id: string): Promise<ReadResult<SubmissionRow | null>> {
  if (!isUuid(id)) return { data: null, error: null };
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.from('resource_submissions').select(SUBMISSION_COLUMNS).eq('id', id).maybeSingle();
  return { data: (data as unknown as SubmissionRow | null) ?? null, error: error?.message ?? null };
}

export async function listReviews(options: { submissionId?: string; reviewerId?: string; limit?: number }): Promise<ReadResult<ReviewRow[]>> {
  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from('resource_reviews')
    .select(REVIEW_COLUMNS)
    .order('created_at', { ascending: Boolean(options.submissionId) })
    .limit(options.limit ?? 200);
  if (options.submissionId) query = query.eq('submission_id', options.submissionId);
  if (options.reviewerId) query = query.eq('reviewer_id', options.reviewerId);
  const { data, error } = await query;
  return { data: (data ?? []) as unknown as ReviewRow[], error: error?.message ?? null };
}

export async function listNotifications(userId: string, limit = 50): Promise<ReadResult<NotificationRow[]>> {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('notifications')
    .select('id, user_id, kind, title, body, submission_id, read_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  return { data: (data ?? []) as unknown as NotificationRow[], error: error?.message ?? null };
}
