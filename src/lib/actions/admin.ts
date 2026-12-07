'use server';

import { refresh, updateTag } from 'next/cache';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { LIBRARY_TAG } from '@/lib/data/library';
import { findBranch, findSubject } from '@/lib/catalog';
import { isUuid } from '@/lib/ids';
import { friendlyDatabaseError } from '@/lib/workflow';
import { done, fail, field, type ActionState } from './state';

/*
 * Administrator actions. Each one calls a database function that checks is_admin() itself and enforces the workflow
 * rules (no self-approval, a reviewer's recommendation first, no self-granted reviewer access). Nothing here relies on
 * the page having hidden a button.
 */

export async function publishSubmissionAction(id: string): Promise<ActionState> {
  if (!isUuid(id)) return fail('Submission not found.');
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('publish_submission', { p_submission_id: id });
  if (error) return fail(friendlyDatabaseError(error.message));
  updateTag(LIBRARY_TAG); // the public library is cached; show the new resource right away
  refresh();
  return done('Published. It is now in the library.');
}

export async function rejectSubmissionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = field(formData, 'submissionId');
  const note = field(formData, 'note').trim();
  if (!isUuid(id)) return fail('Submission not found.');
  if (note.length > 1000) return fail('Keep the note under 1000 characters.', { note: 'Too long.' }, { note });
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('reject_submission', { p_submission_id: id, p_note: note });
  if (error) return fail(friendlyDatabaseError(error.message), undefined, { note });
  refresh();
  return done('Submission rejected. The contributor can see your note.');
}

export async function assignSubjectAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = field(formData, 'submissionId');
  const subjectId = field(formData, 'subjectId');
  if (!isUuid(id)) return fail('Submission not found.');
  if (!findSubject(subjectId)) return fail('Choose a subject.', { subjectId: 'Choose a subject.' });
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('assign_submission_subject', { p_submission_id: id, p_subject_id: subjectId });
  if (error) return fail(friendlyDatabaseError(error.message));
  refresh();
  return done('Subject assigned.');
}

export async function grantReviewerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const reviewerId = field(formData, 'reviewerId').trim();
  const scopeType = field(formData, 'scopeType');
  const branchId = field(formData, 'branchId');
  const subjectId = field(formData, 'subjectId');
  const values = { reviewerId, scopeType, branchId, subjectId };

  const fieldErrors: Record<string, string> = {};
  if (!isUuid(reviewerId)) fieldErrors.reviewerId = 'Choose a person, or paste their account ID.';
  if (scopeType === 'branch' && !findBranch(branchId)) fieldErrors.branchId = 'Choose a branch.';
  if (scopeType === 'subject' && !findSubject(subjectId)) fieldErrors.subjectId = 'Choose a subject.';
  if (scopeType !== 'branch' && scopeType !== 'subject') fieldErrors.scopeType = 'Choose what they review.';
  if (Object.keys(fieldErrors).length) return fail('Check the highlighted fields.', fieldErrors, values);

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('grant_reviewer_permission', {
    p_reviewer_id: reviewerId,
    p_branch_id: scopeType === 'branch' ? branchId : null,
    p_subject_id: scopeType === 'subject' ? subjectId : null,
  });
  if (error) {
    if (/duplicate key|_uq/i.test(error.message)) return fail('They already review that area.', undefined, values);
    return fail(friendlyDatabaseError(error.message), undefined, values);
  }
  refresh();
  return done('Reviewer access granted. They have been notified.');
}

export async function revokeReviewerAction(permissionId: string): Promise<ActionState> {
  if (!isUuid(permissionId)) return fail('Permission not found.');
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('revoke_reviewer_permission', { p_permission_id: permissionId });
  if (error) return fail(friendlyDatabaseError(error.message));
  refresh();
  return done('Reviewer access revoked.');
}

export async function setResourceStatusAction(resourceId: string, status: 'published' | 'taken_down'): Promise<ActionState> {
  if (!isUuid(resourceId)) return fail('Resource not found.');
  if (status !== 'published' && status !== 'taken_down') return fail('Unknown status.');
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('set_resource_status', { p_resource_id: resourceId, p_status: status });
  if (error) return fail(friendlyDatabaseError(error.message));
  updateTag(LIBRARY_TAG);
  refresh();
  return done(status === 'taken_down' ? 'Taken down. It is hidden from the library.' : 'Restored to the library.');
}

export async function resolveReportAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const reportId = field(formData, 'reportId');
  const status = field(formData, 'status');
  const note = field(formData, 'note').trim();
  if (!isUuid(reportId)) return fail('Report not found.');
  if (status !== 'resolved' && status !== 'dismissed') return fail('Choose resolve or dismiss.');
  if (note.length > 1000) return fail('Keep the note under 1000 characters.', undefined, { note });
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('resolve_report', { p_report_id: reportId, p_status: status, p_note: note });
  if (error) return fail(friendlyDatabaseError(error.message), undefined, { note });
  refresh();
  return done(status === 'resolved' ? 'Report marked as resolved.' : 'Report dismissed.');
}
