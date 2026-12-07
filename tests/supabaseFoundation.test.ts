import { describe, expect, it } from 'vitest';
import { parseSupabaseConfig } from '@/lib/supabase/config';
import { hasSupabaseAuthCookie } from '@/lib/supabase/session';
import {
  PUBLIC_RESOURCE_COLUMNS,
  buildSubmissionInsert,
  createSubmission,
  fetchPublishedResources,
  type QueryClient,
} from '@/lib/supabase/resources';
import { SUBJECTS } from '@/data/academicData';
import type { SubmissionDraft } from '@/lib/submissionValidation';

const KEY = 'sb_publishable_' + 'x'.repeat(24);

describe('parseSupabaseConfig', () => {
  it('accepts an https url and a publishable key', () => {
    const r = parseSupabaseConfig({ url: 'https://abc.supabase.co', publishableKey: KEY });
    expect(r).toEqual({ ok: true, config: { url: 'https://abc.supabase.co', publishableKey: KEY } });
  });

  it('allows http only for localhost', () => {
    expect(parseSupabaseConfig({ url: 'http://localhost:54321', publishableKey: KEY }).ok).toBe(true);
    expect(parseSupabaseConfig({ url: 'http://abc.supabase.co', publishableKey: KEY }).ok).toBe(false);
  });

  it('reports every missing value without echoing any value', () => {
    const r = parseSupabaseConfig({});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toHaveLength(2);
  });

  it('rejects things that look like secret keys', () => {
    const r1 = parseSupabaseConfig({ url: 'https://abc.supabase.co', publishableKey: 'sb_secret_' + 'a'.repeat(30) });
    const r2 = parseSupabaseConfig({ url: 'https://abc.supabase.co', publishableKey: 'service_role_' + 'a'.repeat(30) });
    expect(r1.ok).toBe(false);
    expect(r2.ok).toBe(false);
    if (!r1.ok) expect(JSON.stringify(r1.problems)).not.toContain('aaaa');
  });

  it('rejects a malformed url', () => {
    expect(parseSupabaseConfig({ url: 'not a url', publishableKey: KEY }).ok).toBe(false);
  });
});

describe('hasSupabaseAuthCookie', () => {
  it('detects plain and chunked session cookies', () => {
    expect(hasSupabaseAuthCookie(['theme', 'sb-abc-auth-token'])).toBe(true);
    expect(hasSupabaseAuthCookie(['sb-abc-auth-token.0', 'sb-abc-auth-token.1'])).toBe(true);
  });
  it('ignores unrelated cookies', () => {
    expect(hasSupabaseAuthCookie([])).toBe(false);
    expect(hasSupabaseAuthCookie(['theme', 'sb-abc-other'])).toBe(false);
  });
});

/** Records the chain of calls so tests can assert what would be sent. */
function fakeClient(result: { data: unknown; error: { message: string } | null }) {
  const calls: Array<[string, ...unknown[]]> = [];
  const chain: Record<string, unknown> = {};
  const record = (name: string) => (...args: unknown[]) => {
    calls.push([name, ...args]);
    return chain;
  };
  for (const m of ['select', 'eq', 'order', 'limit', 'insert']) chain[m] = record(m);
  chain.single = () => Promise.resolve(result);
  chain.then = (resolve: (v: unknown) => unknown) => resolve(result);
  const client: QueryClient = {
    from(table: string) {
      calls.push(['from', table]);
      return chain;
    },
  };
  return { client, calls };
}

describe('fetchPublishedResources', () => {
  it('asks only for the public columns and published rows, with a bounded limit', async () => {
    const { client, calls } = fakeClient({ data: [], error: null });
    await fetchPublishedResources(client, { subjectId: SUBJECTS[0].id, category: 'notes', limit: 100000 });
    expect(calls).toContainEqual(['from', 'resources']);
    expect(calls).toContainEqual(['select', PUBLIC_RESOURCE_COLUMNS]);
    expect(calls).toContainEqual(['eq', 'status', 'published']);
    expect(calls).toContainEqual(['eq', 'subject_id', SUBJECTS[0].id]);
    expect(calls).toContainEqual(['eq', 'category', 'notes']);
    expect(calls).toContainEqual(['limit', 100]);
  });

  it('never selects private columns or *', () => {
    expect(PUBLIC_RESOURCE_COLUMNS).not.toContain('*');
    expect(PUBLIC_RESOURCE_COLUMNS).not.toContain('published_by');
    expect(PUBLIC_RESOURCE_COLUMNS).not.toContain('submission_id');
  });

  it('throws a readable error when the query fails', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'boom' } });
    await expect(fetchPublishedResources(client)).rejects.toThrow('Could not load resources: boom');
  });

  it('returns an empty list when there is no data', async () => {
    const { client } = fakeClient({ data: null, error: null });
    await expect(fetchPublishedResources(client)).resolves.toEqual([]);
  });
});

const cseSem3 = SUBJECTS.filter((s) => s.branchId === 'cse' && s.semester === 3);
const draft = (over: Partial<SubmissionDraft> = {}): SubmissionDraft => ({
  title: '  Trees and graphs summary ',
  year: 'second-year',
  branch: 'cse',
  semester: '3',
  subject: cseSem3[0].id,
  customSubject: '',
  category: 'notes',
  sourceUrl: ' https://example.com/file ',
  description: '',
  contributor: '',
  ...over,
});

describe('buildSubmissionInsert', () => {
  it('uses the session user id, trims text and reuses the catalog subject id', () => {
    const row = buildSubmissionInsert(draft(), 'user-1');
    expect(row).toMatchObject({
      submitter_id: 'user-1',
      branch_id: 'cse',
      semester: 3,
      subject_id: cseSem3[0].id,
      custom_subject: null,
      title: 'Trees and graphs summary',
      source_url: 'https://example.com/file',
      contributor_name: null,
    });
  });

  it('stores a written-in subject only when no catalog subject is chosen', () => {
    const row = buildSubmissionInsert(draft({ subject: 'other', customSubject: ' CS999 Topics ' }), 'u');
    expect(row.subject_id).toBeNull();
    expect(row.custom_subject).toBe('CS999 Topics');
  });

  it('cannot carry workflow fields, so the client cannot pick a status', () => {
    const keys = Object.keys(buildSubmissionInsert(draft(), 'u'));
    for (const forbidden of ['status', 'decided_by', 'decided_at', 'decision_note', 'auto_check_status', 'id']) {
      expect(keys).not.toContain(forbidden);
    }
  });
});

describe('createSubmission', () => {
  it('does not call the database for an invalid draft', async () => {
    const { client, calls } = fakeClient({ data: { id: 'x' }, error: null });
    const r = await createSubmission(client, draft({ title: '' }), 'u', SUBJECTS);
    expect(r).toMatchObject({ ok: false, kind: 'invalid' });
    expect(calls).toHaveLength(0);
  });

  it('inserts a valid draft and returns the new id', async () => {
    const { client, calls } = fakeClient({ data: { id: 'new-id' }, error: null });
    const r = await createSubmission(client, draft(), 'u', SUBJECTS);
    expect(r).toEqual({ ok: true, id: 'new-id' });
    expect(calls[0]).toEqual(['from', 'resource_submissions']);
  });

  it('reports a database failure without throwing', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'permission denied' } });
    const r = await createSubmission(client, draft(), 'u', SUBJECTS);
    expect(r).toEqual({ ok: false, kind: 'failed', message: 'permission denied' });
  });
});
