import type { ResourceCategory, Subject } from '@/types';
import { ACADEMIC_YEARS } from '@/data/academicData';

/** Values of the contribution form. Everything is a string because it comes straight from inputs. */
export interface SubmissionDraft {
  title: string;
  year: string;
  branch: string;
  semester: string;
  subject: string; // a subject id, 'other', or '' (not chosen)
  customSubject: string;
  category: string;
  sourceUrl: string;
  description: string;
  contributor: string;
}

export type SubmissionField = keyof SubmissionDraft;
export type SubmissionErrors = Partial<Record<SubmissionField, string>>;

/** Order of fields on the page, used to focus the first problem. */
export const SUBMISSION_FIELD_ORDER: SubmissionField[] = [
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

const CATEGORIES: ReadonlySet<string> = new Set<ResourceCategory>([
  'notes',
  'pyq',
  'midsem',
  'endsem',
  'lab',
  'practice',
  'syllabus',
  'reference',
]);

export const LIMITS = { titleMin: 5, titleMax: 150, descriptionMax: 1000, contributorMax: 80, urlMax: 2000, customSubjectMin: 3, customSubjectMax: 120 };

/** Link must be a well-formed https URL (a shared document link). Returns an error message or null. */
export function validateSourceUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Paste a link to the document (for example a shared link).';
  if (value.length > LIMITS.urlMax) return 'That link is too long.';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'Enter a full link starting with https://';
  }
  if (url.protocol !== 'https:') return 'Only https:// links are accepted.';
  if (!url.hostname.includes('.')) return 'Enter a full link, including the website name.';
  return null;
}

/**
 * Checks a draft against the catalog. `subjects` is the full subject list so the chosen subject can be verified
 * to belong to the chosen branch and semester.
 */
export function validateSubmission(draft: SubmissionDraft, subjects: Subject[]): SubmissionErrors {
  const errors: SubmissionErrors = {};

  const title = draft.title.trim();
  if (!title) errors.title = 'Give the resource a title.';
  else if (title.length < LIMITS.titleMin) errors.title = `The title needs at least ${LIMITS.titleMin} characters.`;
  else if (title.length > LIMITS.titleMax) errors.title = `Keep the title under ${LIMITS.titleMax} characters.`;

  const year = ACADEMIC_YEARS.find((y) => y.id === draft.year);
  if (!year) errors.year = 'Choose an academic year.';

  if (!draft.branch) errors.branch = 'Choose a branch.';

  const semesterNumber = Number(draft.semester);
  if (!draft.semester) errors.semester = 'Choose a semester.';
  else if (year && !year.semesters.includes(semesterNumber)) errors.semester = 'That semester is not part of the chosen year.';

  if (!CATEGORIES.has(draft.category)) errors.category = 'Choose what kind of resource this is.';

  if (draft.branch && draft.semester && !errors.semester) {
    const available = subjects.filter((s) => s.branchId === draft.branch && s.semester === semesterNumber);
    if (available.length > 0) {
      if (!draft.subject) errors.subject = 'Choose the subject.';
      else if (draft.subject !== 'other' && !available.some((s) => s.id === draft.subject)) {
        errors.subject = 'That subject is not in this branch and semester.';
      }
    }
    // A written-in subject is needed when nothing is listed, or when "Other" is picked.
    if (available.length === 0 || draft.subject === 'other') {
      const custom = draft.customSubject.trim();
      if (custom.length < LIMITS.customSubjectMin) errors.customSubject = 'Type the course code and name.';
      else if (custom.length > LIMITS.customSubjectMax) errors.customSubject = `Keep it under ${LIMITS.customSubjectMax} characters.`;
    }
  }

  const urlError = validateSourceUrl(draft.sourceUrl);
  if (urlError) errors.sourceUrl = urlError;

  if (draft.description.length > LIMITS.descriptionMax) errors.description = `Keep the description under ${LIMITS.descriptionMax} characters.`;
  if (draft.contributor.length > LIMITS.contributorMax) errors.contributor = `Keep the name under ${LIMITS.contributorMax} characters.`;

  return errors;
}

export function firstInvalidField(errors: SubmissionErrors): SubmissionField | null {
  return SUBMISSION_FIELD_ORDER.find((f) => errors[f]) ?? null;
}
