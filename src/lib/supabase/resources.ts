import type { ResourceCategory, ResourceItem, Subject } from '@/types';
import { validateSubmission, type SubmissionDraft, type SubmissionErrors } from '@/lib/submissionValidation';
import type { PublicResourceRow, SubmissionInsert } from './types';

/**
 * Typed data access for the library and for submissions. Every function takes the Supabase client as a parameter
 * (browser or server), so it can be tested without a network and the caller decides whose session is used.
 */

/** Anonymous visitors are only granted these columns, so `select('*')` would be refused. Always list them. */
export const PUBLIC_RESOURCE_COLUMNS =
  'id, subject_id, title, description, category, source_url, status, contributor_name, published_at, created_at, updated_at';

interface QueryResult<T> {
  data: T | null;
  error: { message: string } | null;
}

/** The parts of the Supabase query builder used here. Both real clients and test doubles satisfy it. */
export interface QueryClient {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

export interface PublishedResourceFilter {
  subjectId?: string;
  category?: ResourceCategory;
  limit?: number;
}

export const MAX_RESOURCE_PAGE = 100;

/** Reads published resources. Row Level Security already hides everything else; the status filter is belt and braces. */
export async function fetchPublishedResources(
  client: QueryClient,
  filter: PublishedResourceFilter = {}
): Promise<PublicResourceRow[]> {
  const limit = Math.min(Math.max(Math.trunc(filter.limit ?? 50), 1), MAX_RESOURCE_PAGE);
  let query = client
    .from('resources')
    .select(PUBLIC_RESOURCE_COLUMNS)
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(limit);
  if (filter.subjectId) query = query.eq('subject_id', filter.subjectId);
  if (filter.category) query = query.eq('category', filter.category);

  const { data, error } = (await query) as QueryResult<PublicResourceRow[]>;
  if (error) throw new Error(`Could not load resources: ${error.message}`);
  return data ?? [];
}

/**
 * Turns a validated form draft into the row to insert. The submitter id comes from the authenticated session, never
 * from the form. `status` and review fields are deliberately absent: the database sets them and refuses anything else.
 */
export function buildSubmissionInsert(draft: SubmissionDraft, submitterId: string): SubmissionInsert {
  const usesCatalogSubject = draft.subject !== '' && draft.subject !== 'other';
  return {
    submitter_id: submitterId,
    branch_id: draft.branch,
    semester: Number(draft.semester),
    subject_id: usesCatalogSubject ? draft.subject : null,
    custom_subject: usesCatalogSubject ? null : draft.customSubject.trim() || null,
    title: draft.title.trim(),
    description: draft.description.trim(),
    category: draft.category as ResourceCategory,
    source_url: draft.sourceUrl.trim(),
    contributor_name: draft.contributor.trim() || null,
  };
}

export type CreateSubmissionResult =
  | { ok: true; id: string }
  | { ok: false; kind: 'invalid'; errors: SubmissionErrors }
  | { ok: false; kind: 'failed'; message: string };

/**
 * Validates the draft with the same rules as the form, then inserts it as the signed-in user. Row Level Security and
 * column privileges re-check ownership and the initial state on the server, so this client-side validation is for
 * clear error messages and is not what protects the data.
 */
export async function createSubmission(
  client: QueryClient,
  draft: SubmissionDraft,
  submitterId: string,
  subjects: Subject[]
): Promise<CreateSubmissionResult> {
  const errors = validateSubmission(draft, subjects);
  if (Object.keys(errors).length > 0) return { ok: false, kind: 'invalid', errors };

  const { data, error } = (await client
    .from('resource_submissions')
    .insert(buildSubmissionInsert(draft, submitterId))
    .select('id')
    .single()) as QueryResult<{ id: string }>;

  if (error || !data) return { ok: false, kind: 'failed', message: error?.message ?? 'The submission was not saved.' };
  return { ok: true, id: data.id };
}

export const ANONYMOUS_CONTRIBUTOR = 'Anonymous contributor';

/**
 * Turns a published row into the shape the library components render. Rows whose subject is not in the catalog
 * bundled with this build are dropped (returns null) rather than shown under a guessed subject.
 *
 * Everything in `resources` was recommended by a reviewer and approved by an administrator
 * (publish_submission is the only way in), so it is truthfully "verified" with a confirmed subject.
 */
export function toResourceItem(row: PublicResourceRow, subjects: Subject[]): ResourceItem | null {
  const subject = subjects.find((s) => s.id === row.subject_id);
  if (!subject) return null;
  return {
    id: row.id,
    title: row.title,
    subjectId: subject.id,
    subjectName: subject.title ?? subject.name,
    subjectCode: subject.courseCode || subject.code,
    branchId: subject.branchId,
    branchCode: subject.branchCode ?? subject.branchId.toUpperCase(),
    semester: subject.semester,
    yearId: subject.yearId,
    category: row.category,
    fileType: 'link',
    downloadUrl: row.source_url,
    author: row.contributor_name?.trim() || ANONYMOUS_CONTRIBUTOR,
    uploadedAt: row.published_at.slice(0, 10),
    downloadsCount: 0,
    verified: true,
    subjectMapping: { status: 'verified' },
    isDemo: false,
    description: row.description || undefined,
    tags: [],
  };
}
