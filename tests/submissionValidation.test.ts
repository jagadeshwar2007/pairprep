import { describe, expect, it } from 'vitest';
import { SUBJECTS } from '@/data/academicData';
import {
  firstInvalidField,
  validateSourceUrl,
  validateSubmission,
  type SubmissionDraft,
} from '@/lib/submissionValidation';

const cseSem3 = SUBJECTS.filter((s) => s.branchId === 'cse' && s.semester === 3);
const cheSem8 = SUBJECTS.filter((s) => s.branchId === 'che' && s.semester === 8); // no data in the catalog

const draft = (over: Partial<SubmissionDraft> = {}): SubmissionDraft => ({
  title: 'Trees and graphs summary',
  year: 'second-year',
  branch: 'cse',
  semester: '3',
  subject: cseSem3[0].id,
  customSubject: '',
  category: 'notes',
  sourceUrl: 'https://example.com/file',
  description: '',
  contributor: '',
  ...over,
});

describe('validateSubmission', () => {
  it('accepts a complete, consistent draft', () => {
    expect(validateSubmission(draft(), SUBJECTS)).toEqual({});
  });

  it('requires a sensible title', () => {
    expect(validateSubmission(draft({ title: '  ' }), SUBJECTS).title).toMatch(/title/i);
    expect(validateSubmission(draft({ title: 'abcd' }), SUBJECTS).title).toMatch(/at least 5/);
    expect(validateSubmission(draft({ title: 'x'.repeat(151) }), SUBJECTS).title).toMatch(/under 150/);
  });

  it('requires year, branch, semester and category', () => {
    const e = validateSubmission(draft({ year: '', branch: '', semester: '', category: '' }), SUBJECTS);
    expect(Object.keys(e)).toEqual(expect.arrayContaining(['year', 'branch', 'semester', 'category']));
  });

  it('rejects a semester that does not belong to the chosen year', () => {
    expect(validateSubmission(draft({ semester: '5' }), SUBJECTS).semester).toMatch(/not part of/);
  });

  it('requires a subject, and that it belongs to the chosen branch and semester', () => {
    expect(validateSubmission(draft({ subject: '' }), SUBJECTS).subject).toMatch(/Choose the subject/);
    const elsewhere = SUBJECTS.find((s) => s.branchId === 'me')!;
    expect(validateSubmission(draft({ subject: elsewhere.id }), SUBJECTS).subject).toMatch(/not in this branch/);
  });

  it('asks for a written-in subject when "other" is chosen, or when the semester has no listed subjects', () => {
    expect(validateSubmission(draft({ subject: 'other' }), SUBJECTS).customSubject).toBeDefined();
    expect(validateSubmission(draft({ subject: 'other', customSubject: 'XYZ123 Something' }), SUBJECTS)).toEqual({});
    expect(cheSem8).toHaveLength(0);
    const none = draft({ year: 'fourth-year', branch: 'che', semester: '8', subject: '' });
    expect(validateSubmission(none, SUBJECTS).customSubject).toBeDefined();
    expect(validateSubmission({ ...none, customSubject: 'CHN18xxx Project' }, SUBJECTS)).toEqual({});
  });

  it('limits the optional fields', () => {
    expect(validateSubmission(draft({ description: 'x'.repeat(1001) }), SUBJECTS).description).toBeDefined();
    expect(validateSubmission(draft({ contributor: 'x'.repeat(81) }), SUBJECTS).contributor).toBeDefined();
  });
});

describe('validateSourceUrl', () => {
  it('accepts well-formed https links', () => {
    expect(validateSourceUrl('https://drive.google.com/file/d/abc/view')).toBeNull();
    expect(validateSourceUrl('  https://example.com/a?b=c  ')).toBeNull();
  });
  it('rejects empty, non-https, malformed and dangerous values', () => {
    expect(validateSourceUrl('')).toMatch(/Paste a link/);
    expect(validateSourceUrl('http://example.com')).toMatch(/https/);
    expect(validateSourceUrl('example.com')).toMatch(/https:\/\//);
    expect(validateSourceUrl('javascript:alert(1)')).toMatch(/https/);
    expect(validateSourceUrl('https://localhost/x')).toMatch(/website name/);
    expect(validateSourceUrl('https://example.com/' + 'a'.repeat(2000))).toMatch(/too long/);
  });
});

describe('firstInvalidField', () => {
  it('returns the earliest problem in page order, or null', () => {
    expect(firstInvalidField({})).toBeNull();
    expect(firstInvalidField({ sourceUrl: 'x', title: 'y' })).toBe('title');
    expect(firstInvalidField({ sourceUrl: 'x' })).toBe('sourceUrl');
  });
});
