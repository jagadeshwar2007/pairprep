import { ACADEMIC_YEARS, BRANCHES, SUBJECTS } from '@/data/academicData';
import type { AcademicYearId, Branch, Subject } from '@/types';

/** Lookups into the catalog bundled with the app (the same ids the database is seeded with). */

const SUBJECT_INDEX = new Map(SUBJECTS.map((s) => [s.id, s]));
const BRANCH_INDEX = new Map(BRANCHES.map((b) => [b.id, b]));

export function findSubject(id: string | null | undefined): Subject | undefined {
  return id ? SUBJECT_INDEX.get(id) : undefined;
}

export function findBranch(id: string | null | undefined): Branch | undefined {
  return id ? BRANCH_INDEX.get(id) : undefined;
}

export function subjectTitle(subject: Subject): string {
  const code = subject.courseCode || subject.code;
  return `${code ? `${code} · ` : ''}${subject.title ?? subject.name}`;
}

/** What a submission is about: its catalog subject, or the free text the contributor typed. */
export function submissionSubjectLabel(row: { subject_id: string | null; custom_subject: string | null }): string {
  const subject = findSubject(row.subject_id);
  if (subject) return subjectTitle(subject);
  return row.custom_subject ? `${row.custom_subject} (not in catalog)` : 'Subject not set';
}

export function yearForSemester(semester: number): AcademicYearId | undefined {
  return ACADEMIC_YEARS.find((y) => y.semesters.includes(semester))?.id;
}

export function placeLabel(branchId: string, semester: number): string {
  const branch = findBranch(branchId);
  return `${branch?.code ?? branchId.toUpperCase()} · Semester ${semester}`;
}

/** Library page for a subject, or undefined when the subject is unknown. */
export function subjectHref(subject: Subject | undefined): string | undefined {
  if (!subject) return undefined;
  return `/resources/${subject.yearId}/${subject.branchId}/${subject.semester}/${subject.id}`;
}

export function subjectsFor(branchId: string, semester: number): Subject[] {
  return SUBJECTS.filter((s) => s.branchId === branchId && s.semester === semester).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}
