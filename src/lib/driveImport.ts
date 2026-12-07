import Papa from 'papaparse';
import { ACADEMIC_YEARS, BRANCHES, SUBJECTS } from '@/data/academicData';
import { CATEGORY_LABELS } from '@/data/resourcesData';
import { resolveSubjectId } from '@/lib/library';
import { parseDocumentLink } from '@/lib/links';
import { subjectTitle } from '@/lib/catalog';
import { SUBMISSION_STATUS, isSubmissionStatus } from '@/lib/workflow';
import { validateSubmission, type SubmissionDraft, type SubmissionField } from '@/lib/submissionValidation';
import type { Branch, ResourceCategory, Subject } from '@/types';

/**
 * Turns a CSV of document links (one resource per row) into submission drafts. Nothing here talks to the database:
 * the import page shows the result, and each "ready" row is then sent through the normal createSubmission path, so it
 * is reviewed and approved exactly like a submission typed into the form.
 *
 * Columns (header names are case-insensitive; common alternatives are accepted):
 *   link, title, type, branch, semester  required
 *   subject                              course code, catalog subject id or exact title; anything else is kept as
 *                                        free text for an administrator to match
 *   description, credit                  optional
 */

export const IMPORT_MAX_ROWS = 200;

export const IMPORT_COLUMNS = ['link', 'title', 'type', 'branch', 'semester', 'subject', 'description', 'credit'] as const;
export type ImportColumn = (typeof IMPORT_COLUMNS)[number];
const REQUIRED_COLUMNS: ImportColumn[] = ['link', 'title', 'type', 'branch', 'semester'];

const HEADER_ALIASES: Record<string, ImportColumn> = {
  link: 'link',
  url: 'link',
  source_url: 'link',
  drive_link: 'link',
  file_link: 'link',
  title: 'title',
  name: 'title',
  type: 'type',
  category: 'type',
  resource_type: 'type',
  branch: 'branch',
  department: 'branch',
  semester: 'semester',
  sem: 'semester',
  subject: 'subject',
  course: 'subject',
  course_code: 'subject',
  description: 'description',
  credit: 'credit',
  contributor: 'credit',
  credit_name: 'credit',
};

/** A blank file with the expected columns, for the "download template" link. */
export const IMPORT_TEMPLATE = `${IMPORT_COLUMNS.join(',')}\n`;

export type ImportRowStatus = 'ready' | 'invalid' | 'duplicate';

export interface ImportRow {
  /** Spreadsheet row number (the header is row 1), so people can find the row in their sheet. */
  line: number;
  draft: SubmissionDraft;
  status: ImportRowStatus;
  /** Reasons the row cannot be submitted. */
  problems: string[];
  /** Things worth knowing that do not stop the row (e.g. subject left for an administrator to match). */
  notes: string[];
  /** Same document, however the link was written (Drive file id, or the normalised URL). */
  linkKey: string;
  subjectLabel: string;
}

export interface ParsedImport {
  rows: ImportRow[];
  /** Problems with the file as a whole. When present, `rows` is empty. */
  fileErrors: string[];
}

/** An earlier submission by the same person, used to avoid submitting the same document twice. */
export interface ExistingLink {
  url: string;
  status: string;
}

const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

export function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function matchBranch(raw: string): Branch | undefined {
  const key = squash(raw);
  if (!key) return undefined;
  return BRANCHES.find((b) => [b.id, b.code, b.name, b.shortName].some((v) => squash(v) === key));
}

const CATEGORY_ALIASES: Record<string, ResourceCategory> = {
  note: 'notes',
  notes: 'notes',
  lecturenotes: 'notes',
  pyq: 'pyq',
  pyqs: 'pyq',
  previousyear: 'pyq',
  previousyearpapers: 'pyq',
  midsem: 'midsem',
  midsemester: 'midsem',
  mse: 'midsem',
  endsem: 'endsem',
  endsemester: 'endsem',
  ese: 'endsem',
  lab: 'lab',
  labmanual: 'lab',
  practice: 'practice',
  assignment: 'practice',
  tutorial: 'practice',
  syllabus: 'syllabus',
  reference: 'reference',
  book: 'reference',
  textbook: 'reference',
};

export function matchCategory(raw: string): ResourceCategory | undefined {
  const key = squash(raw);
  if (!key) return undefined;
  const keys = Object.keys(CATEGORY_LABELS) as ResourceCategory[];
  return keys.find((k) => squash(k) === key || squash(CATEGORY_LABELS[k].label) === key) ?? CATEGORY_ALIASES[key];
}

/** A catalog subject in this branch and semester, by id (old ids too), course code, or exact title. */
export function matchSubject(raw: string, branchId: string, semester: number): Subject | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  const candidates = SUBJECTS.filter((s) => s.branchId === branchId && s.semester === semester);
  const id = resolveSubjectId(value);
  const key = squash(value);
  return (
    candidates.find((s) => s.id === id) ??
    candidates.find((s) => squash(s.courseCode || s.code || '') === key && key.length > 0) ??
    candidates.find((s) => squash(s.title ?? s.name) === key)
  );
}

/** Identity of the document behind a link, so `…/view` and `…/view?usp=sharing` count as the same file. */
export function linkKey(url: string): string {
  const link = parseDocumentLink(url);
  if (link.kind === 'drive-file' || link.kind === 'drive-folder' || link.kind === 'google-doc') return `${link.kind}:${link.id}`;
  if (link.kind === 'external') {
    try {
      const u = new URL(link.openUrl);
      u.hash = '';
      return `url:${u.toString().replace(/\/$/, '')}`;
    } catch {
      // fall through
    }
  }
  return `raw:${url.trim()}`;
}

const FIELD_COLUMN: Record<SubmissionField, ImportColumn> = {
  title: 'title',
  year: 'semester',
  branch: 'branch',
  semester: 'semester',
  subject: 'subject',
  customSubject: 'subject',
  category: 'type',
  sourceUrl: 'link',
  description: 'description',
  contributor: 'credit',
};

export function parseImportCsv(text: string, existing: ExistingLink[] = []): ParsedImport {
  if (!text.trim()) return { rows: [], fileErrors: ['The file is empty.'] };

  const parsed = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => HEADER_ALIASES[normalizeHeader(h)] ?? normalizeHeader(h),
  });

  const headers = new Set(parsed.meta.fields ?? []);
  const missing = REQUIRED_COLUMNS.filter((c) => !headers.has(c));
  if (missing.length > 0) {
    return { rows: [], fileErrors: [`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Use the template's header row.`] };
  }
  if (parsed.data.length === 0) return { rows: [], fileErrors: ['The file has a header row but no resources.'] };
  if (parsed.data.length > IMPORT_MAX_ROWS) {
    return { rows: [], fileErrors: [`The file has ${parsed.data.length} rows. Import at most ${IMPORT_MAX_ROWS} at a time.`] };
  }

  // Withdrawn submissions do not block a new one; anything else (pending, published or rejected) does.
  const existingByKey = new Map(existing.filter((e) => e.status !== 'withdrawn').map((e) => [linkKey(e.url), e.status]));
  const seenInFile = new Map<string, number>();

  const rows = parsed.data.map((record, index): ImportRow => {
    const line = index + 2;
    const cell = (c: ImportColumn) => (record[c] ?? '').toString().trim();
    const problems: string[] = [];
    const notes: string[] = [];

    const branch = matchBranch(cell('branch'));
    if (cell('branch') && !branch) problems.push(`branch: "${cell('branch')}" is not a branch. Use a code such as CSE or ECE.`);

    const semesterText = cell('semester').replace(/^sem(ester)?\s*/i, '');
    const semester = /^[1-8]$/.test(semesterText) ? Number(semesterText) : NaN;
    if (cell('semester') && Number.isNaN(semester)) problems.push(`semester: "${cell('semester')}" should be a number from 1 to 8.`);
    const year = ACADEMIC_YEARS.find((y) => y.semesters.includes(semester));

    const category = matchCategory(cell('type'));
    if (cell('type') && !category) {
      problems.push(`type: "${cell('type')}" is not a resource type. Use one of: ${Object.keys(CATEGORY_LABELS).join(', ')}.`);
    }

    const draft: SubmissionDraft = {
      title: cell('title'),
      year: year?.id ?? '',
      branch: branch?.id ?? '',
      semester: Number.isNaN(semester) ? '' : String(semester),
      subject: '',
      customSubject: '',
      category: category ?? '',
      sourceUrl: cell('link'),
      description: cell('description'),
      contributor: cell('credit'),
    };

    let subjectLabel = cell('subject');
    if (branch && year) {
      const hasCatalog = SUBJECTS.some((s) => s.branchId === branch.id && s.semester === semester);
      const subject = matchSubject(cell('subject'), branch.id, semester);
      if (subject) {
        draft.subject = subject.id;
        subjectLabel = subjectTitle(subject);
      } else if (cell('subject')) {
        draft.subject = hasCatalog ? 'other' : '';
        draft.customSubject = cell('subject');
        notes.push('Subject not found in the catalog for this branch and semester. An administrator will match it before publishing.');
      } else if (hasCatalog) {
        problems.push('subject: Add the course code (for example CSN13400) or the subject title.');
      }
    }

    // The same checks as the form. Skip fields already explained above in CSV terms.
    const explained = new Set<SubmissionField>();
    if (cell('branch') && !branch) explained.add('branch');
    if (cell('type') && !category) explained.add('category');
    if (cell('semester') && Number.isNaN(semester)) (['semester', 'year'] as SubmissionField[]).forEach((f) => explained.add(f));
    if (problems.some((p) => p.startsWith('subject:'))) explained.add('subject');
    const errors = validateSubmission(draft, SUBJECTS);
    for (const [field, message] of Object.entries(errors) as Array<[SubmissionField, string]>) {
      if (explained.has(field)) continue;
      if (field === 'year' && errors.semester) continue; // one message per column
      problems.push(`${FIELD_COLUMN[field]}: ${message}`);
    }

    const key = linkKey(draft.sourceUrl);
    let status: ImportRowStatus = problems.length > 0 ? 'invalid' : 'ready';
    if (status === 'ready') {
      const earlierLine = seenInFile.get(key);
      const earlierStatus = existingByKey.get(key);
      if (earlierLine) {
        status = 'duplicate';
        notes.push(`Same document as row ${earlierLine}.`);
      } else if (earlierStatus) {
        status = 'duplicate';
        const label = isSubmissionStatus(earlierStatus) ? SUBMISSION_STATUS[earlierStatus].label.toLowerCase() : earlierStatus;
        notes.push(`You already submitted this document (${label}).`);
      }
    }
    // Only rows that will be submitted count as "first", so a broken row never hides a good copy below it.
    if (status === 'ready') seenInFile.set(key, line);

    const link = parseDocumentLink(draft.sourceUrl);
    if (status === 'ready' && link.kind === 'external') {
      notes.push('Not a Google Drive link, so the library will show an "open" button instead of a preview.');
    }

    return { line, draft, status, problems, notes, linkKey: key, subjectLabel };
  });

  return { rows, fileErrors: [] };
}

export function summarizeImport(rows: ImportRow[]): Record<ImportRowStatus, number> {
  const counts: Record<ImportRowStatus, number> = { ready: 0, invalid: 0, duplicate: 0 };
  for (const r of rows) counts[r.status] += 1;
  return counts;
}
