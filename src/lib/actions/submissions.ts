'use server';

import { refresh } from 'next/cache';
import { ACADEMIC_YEARS, SUBJECTS } from '@/data/academicData';
import { getSessionUser } from '@/lib/supabase/auth';
import { readSupabaseConfig } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { buildSubmissionInsert, createSubmission } from '@/lib/supabase/resources';
import { validateSubmission, type SubmissionDraft, type SubmissionField } from '@/lib/submissionValidation';
import { canEditSubmission, friendlyDatabaseError } from '@/lib/workflow';
import { isUuid } from '@/lib/ids';
import type { SubmissionStatus } from '@/lib/supabase/types';
import type { ExistingLink } from '@/lib/driveImport';
import { done, fail, type ActionState, type SubmissionActionResult } from './state';

const DRAFT_FIELDS: SubmissionField[] = [
  'title',
  'year',
  'branch',
  'semester',
  'subject',
  'customSubject',
  'category',
  'sourceUrl',
  'description',
  'contributor',
];

/** Arguments from the browser are untrusted: keep only the known fields, as strings. */
function cleanDraft(input: unknown): SubmissionDraft {
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const draft = {} as SubmissionDraft;
  for (const f of DRAFT_FIELDS) draft[f] = typeof source[f] === 'string' ? (source[f] as string).slice(0, 4000) : '';
  return draft;
}

export async function createSubmissionAction(input: unknown): Promise<SubmissionActionResult> {
  if (!readSupabaseConfig().ok) return { ok: false, message: 'Submissions are not connected on this copy of PairPrep yet.' };
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Your session has ended. Sign in again to submit.' };

  const supabase = await createServerSupabaseClient();
  const result = await createSubmission(supabase, cleanDraft(input), user.id, SUBJECTS);
  if (result.ok) return { ok: true, id: result.id };
  if (result.kind === 'invalid') return { ok: false, message: 'Check the highlighted fields.', errors: result.errors };
  return { ok: false, message: friendlyDatabaseError(result.message) };
}

export async function updateSubmissionAction(id: string, input: unknown): Promise<SubmissionActionResult> {
  if (!isUuid(id)) return { ok: false, message: 'Submission not found.' };
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Your session has ended. Sign in again to save.' };

  const supabase = await createServerSupabaseClient();
  const { data: existing, error: readError } = await supabase
    .from('resource_submissions')
    .select('id, submitter_id, branch_id, semester, status')
    .eq('id', id)
    .maybeSingle();
  if (readError) return { ok: false, message: friendlyDatabaseError(readError.message) };
  const row = existing as { submitter_id: string; branch_id: string; semester: number; status: SubmissionStatus } | null;
  if (!row || row.submitter_id !== user.id) return { ok: false, message: 'Submission not found.' };
  if (!canEditSubmission(row.status)) return { ok: false, message: 'This submission can no longer be edited.' };

  // Branch and semester are fixed once submitted (no column grant to change them); validate against the stored ones.
  const draft = cleanDraft(input);
  draft.branch = row.branch_id;
  draft.semester = String(row.semester);
  draft.year = ACADEMIC_YEARS.find((y) => y.semesters.includes(row.semester))?.id ?? '';

  const errors = validateSubmission(draft, SUBJECTS);
  if (Object.keys(errors).length > 0) return { ok: false, message: 'Check the highlighted fields.', errors };

  const { submitter_id: _s, branch_id: _b, semester: _sem, ...changes } = buildSubmissionInsert(draft, user.id); // eslint-disable-line @typescript-eslint/no-unused-vars
  const { data, error } = await supabase.from('resource_submissions').update(changes).eq('id', id).select('id').maybeSingle();
  if (error) return { ok: false, message: friendlyDatabaseError(error.message) };
  if (!data) return { ok: false, message: 'This submission can no longer be edited.' };
  return { ok: true, id };
}

/** The caller's own submitted links and their statuses, so the importer can skip documents already sent. */
export async function listMySubmittedLinksAction(): Promise<{ ok: true; links: ExistingLink[] } | { ok: false; message: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: 'Your session has ended. Sign in again.' };
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from('resource_submissions')
    .select('source_url, status')
    .eq('submitter_id', user.id)
    .limit(2000);
  if (error) return { ok: false, message: friendlyDatabaseError(error.message) };
  const rows = (data ?? []) as Array<{ source_url: string; status: string }>;
  return { ok: true, links: rows.map((r) => ({ url: r.source_url, status: r.status })) };
}

export async function withdrawSubmissionAction(id: string): Promise<ActionState> {
  if (!isUuid(id)) return fail('Submission not found.');
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('withdraw_submission', { p_submission_id: id });
  if (error) return fail(friendlyDatabaseError(error.message));
  refresh();
  return done('Submission withdrawn.');
}

export async function resubmitSubmissionAction(id: string): Promise<ActionState> {
  if (!isUuid(id)) return fail('Submission not found.');
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc('resubmit_submission', { p_submission_id: id });
  if (error) return fail(friendlyDatabaseError(error.message));
  refresh();
  return done('Sent back for review.');
}
