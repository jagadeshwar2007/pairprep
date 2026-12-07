'use server';

import { refresh } from 'next/cache';
import { getSessionUser } from '@/lib/supabase/auth';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/ids';
import { REVIEW_DECISIONS, friendlyDatabaseError, validateReview } from '@/lib/workflow';
import type { ReviewDecision } from '@/lib/supabase/types';
import { done, fail, field, type ActionState } from './state';

/**
 * Records a review through `submit_review`, which checks the reviewer's grant, refuses their own submission and only
 * ever RECOMMENDS: publishing stays with an administrator.
 */
export async function submitReviewAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const submissionId = field(formData, 'submissionId');
  const decision = field(formData, 'decision');
  const comment = field(formData, 'comment');
  if (!isUuid(submissionId)) return fail('Submission not found.');

  const problem = validateReview(decision, comment);
  if (problem) {
    return fail(problem, decision ? { comment: problem } : { decision: problem }, { decision, comment });
  }
  const user = await getSessionUser();
  if (!user) return fail('Your session has ended. Sign in again.', undefined, { decision, comment });

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('submit_review', {
    p_submission_id: submissionId,
    p_decision: decision as ReviewDecision,
    p_comment: comment.trim(),
  });
  if (error) return fail(friendlyDatabaseError(error.message), undefined, { decision, comment });

  refresh();
  return done(`Review saved: ${REVIEW_DECISIONS[decision as ReviewDecision].label.toLowerCase()}.`);
}
