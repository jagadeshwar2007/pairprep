'use client';

import React, { useId, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Link2 } from 'lucide-react';
import { ACADEMIC_YEARS, BRANCHES, SUBJECTS } from '@/data/academicData';
import { CATEGORY_LABELS } from '@/data/resourcesData';
import {
  LIMITS,
  firstInvalidField,
  validateSubmission,
  type SubmissionDraft,
  type SubmissionErrors,
  type SubmissionField,
} from '@/lib/submissionValidation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, textareaClass } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Notice } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { createSubmissionAction, updateSubmissionAction } from '@/lib/actions/submissions';
import type { ResourceCategory } from '@/types';

export const EMPTY_DRAFT: SubmissionDraft = {
  title: '',
  year: '',
  branch: '',
  semester: '',
  subject: '',
  customSubject: '',
  category: '',
  sourceUrl: '',
  description: '',
  contributor: '',
};

function FieldLabel({ htmlFor, required, children }: { htmlFor: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">
      {children}
      {required ? (
        <span className="text-rose-600" aria-hidden="true">
          {' '}
          *
        </span>
      ) : (
        <span className="font-normal text-ink-muted"> (optional)</span>
      )}
    </label>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 flex items-center gap-1 text-xs text-rose-700">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {message}
    </p>
  );
}

interface SubmissionFormProps {
  /** `edit` locks branch, year and semester: the database does not allow changing them after submitting. */
  mode?: 'create' | 'edit';
  submissionId?: string;
  initial?: SubmissionDraft;
}

/**
 * The contribution form. It validates in the browser for quick feedback, then saves through a Server Action as the
 * signed-in user. The database re-checks everything (RLS, column grants, the subject trigger and a daily limit).
 */
export function SubmissionForm({ mode = 'create', submissionId, initial = EMPTY_DRAFT }: SubmissionFormProps) {
  const uid = useId();
  const router = useRouter();
  const { notify } = useToast();
  const [draft, setDraft] = useState<SubmissionDraft>(initial);
  const [errors, setErrors] = useState<SubmissionErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const locked = mode === 'edit';

  const idFor = (f: SubmissionField) => `${uid}-${f}`;
  const set = <K extends SubmissionField>(field: K, value: SubmissionDraft[K], reset: SubmissionField[] = []) => {
    setDraft((prev) => {
      const next = { ...prev, [field]: value };
      reset.forEach((r) => (next[r] = ''));
      return next;
    });
    setServerError(null);
    // Editing a field clears its own message, so errors never linger on corrected input.
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy[field];
      reset.forEach((r) => delete copy[r]);
      return copy;
    });
  };

  const year = ACADEMIC_YEARS.find((y) => y.id === draft.year);
  const semesterNumber = Number(draft.semester);
  const availableSubjects = useMemo(
    () =>
      draft.branch && draft.semester
        ? SUBJECTS.filter((s) => s.branchId === draft.branch && s.semester === semesterNumber).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        : [],
    [draft.branch, draft.semester, semesterNumber]
  );
  const needsCustomSubject = Boolean(draft.branch && draft.semester) && (availableSubjects.length === 0 || draft.subject === 'other');

  const focusFirst = (found: SubmissionErrors) => {
    const first = firstInvalidField(found);
    // Move focus to the first problem so keyboard and screen-reader users land on it.
    if (first) requestAnimationFrame(() => document.getElementById(idFor(first))?.focus());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateSubmission(draft, SUBJECTS);
    setErrors(found);
    setServerError(null);
    if (firstInvalidField(found)) {
      focusFirst(found);
      return;
    }
    startTransition(async () => {
      try {
        const result =
          mode === 'edit' && submissionId ? await updateSubmissionAction(submissionId, draft) : await createSubmissionAction(draft);
        if (result.ok) {
          notify(mode === 'edit' ? 'Changes saved.' : 'Submitted for review.', 'success');
          router.push(`/my-submissions/${result.id}`);
          router.refresh();
          return;
        }
        setServerError(result.message);
        if (result.errors) {
          setErrors(result.errors as SubmissionErrors);
          focusFirst(result.errors as SubmissionErrors);
        }
      } catch {
        setServerError('Could not reach the server. Your entry is still here; try again.');
      }
    });
  };

  const errorCount = Object.keys(errors).length;

  const fieldProps = (f: SubmissionField) => ({
    id: idFor(f),
    'aria-invalid': errors[f] ? (true as const) : undefined,
    'aria-describedby': errors[f] ? `${idFor(f)}-error` : undefined,
  });
  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {errorCount > 0 && (
        <div role="alert" className="rounded-card border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <p className="font-semibold">
            {errorCount === 1 ? '1 thing needs fixing' : `${errorCount} things need fixing`} before this entry is complete.
          </p>
        </div>
      )}

      {serverError && errorCount === 0 && (
        <Notice tone="error" live>
          {serverError}
        </Notice>
      )}

      <Card className="space-y-5 p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold text-ink">What is it?</h2>

        <div>
          <FieldLabel htmlFor={idFor('title')} required>
            Title
          </FieldLabel>
          <Input
            {...fieldProps('title')}
            type="text"
            value={draft.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="e.g. Trees and graphs summary"
            maxLength={LIMITS.titleMax + 20}
            autoComplete="off"
          />
          <FieldError id={`${idFor('title')}-error`} message={errors.title} />
        </div>

        <div>
          <FieldLabel htmlFor={idFor('category')} required>
            Type of resource
          </FieldLabel>
          <Select {...fieldProps('category')} value={draft.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">Choose a type</option>
            {(Object.keys(CATEGORY_LABELS) as ResourceCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c].label}
              </option>
            ))}
          </Select>
          <FieldError id={`${idFor('category')}-error`} message={errors.category} />
        </div>

        <div>
          <FieldLabel htmlFor={idFor('description')}>Description</FieldLabel>
          <textarea
            {...fieldProps('description')}
            rows={3}
            className={textareaClass}
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="What does it cover? Which session or syllabus is it from?"
          />
          <p className="mt-1 text-xs text-ink-muted">
            {draft.description.length}/{LIMITS.descriptionMax}
          </p>
          <FieldError id={`${idFor('description')}-error`} message={errors.description} />
        </div>
      </Card>

      <Card className="space-y-5 p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold text-ink">Where does it belong?</h2>
        {locked && (
          <p className="-mt-3 text-sm text-ink-muted">
            Branch, year and semester cannot change after submitting. Withdraw it and submit again if they are wrong.
          </p>
        )}
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor={idFor('branch')} required>
              Branch
            </FieldLabel>
            <Select {...fieldProps('branch')} value={draft.branch} disabled={locked} onChange={(e) => set('branch', e.target.value, ['subject', 'customSubject'])}>
              <option value="">Choose a branch</option>
              {BRANCHES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code}
                </option>
              ))}
            </Select>
            <FieldError id={`${idFor('branch')}-error`} message={errors.branch} />
          </div>
          <div>
            <FieldLabel htmlFor={idFor('year')} required>
              Year
            </FieldLabel>
            <Select {...fieldProps('year')} value={draft.year} disabled={locked} onChange={(e) => set('year', e.target.value, ['semester', 'subject', 'customSubject'])}>
              <option value="">Choose a year</option>
              {ACADEMIC_YEARS.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.title}
                </option>
              ))}
            </Select>
            <FieldError id={`${idFor('year')}-error`} message={errors.year} />
          </div>
          <div>
            <FieldLabel htmlFor={idFor('semester')} required>
              Semester
            </FieldLabel>
            <Select
              {...fieldProps('semester')}
              value={draft.semester}
              disabled={!year || locked}
              onChange={(e) => set('semester', e.target.value, ['subject', 'customSubject'])}
            >
              <option value="">{year ? 'Choose a semester' : 'Choose a year first'}</option>
              {year?.semesters.map((n) => (
                <option key={n} value={String(n)}>
                  Semester {n}
                </option>
              ))}
            </Select>
            <FieldError id={`${idFor('semester')}-error`} message={errors.semester} />
          </div>
        </div>

        {draft.branch && draft.semester && availableSubjects.length > 0 && (
          <div>
            <FieldLabel htmlFor={idFor('subject')} required>
              Subject
            </FieldLabel>
            <Select {...fieldProps('subject')} value={draft.subject} onChange={(e) => set('subject', e.target.value, ['customSubject'])}>
              <option value="">Choose a subject</option>
              {availableSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.courseCode || s.code ? `${s.courseCode || s.code} · ` : ''}
                  {s.title || s.name}
                </option>
              ))}
              <option value="other">Other / not listed</option>
            </Select>
            <FieldError id={`${idFor('subject')}-error`} message={errors.subject} />
          </div>
        )}

        {draft.branch && draft.semester && availableSubjects.length === 0 && (
          <Notice title="No subjects are listed for this branch and semester">
            The catalog does not include them yet. Type the course below. A reviewer will need to match it to a subject later.
          </Notice>
        )}

        {needsCustomSubject && (
          <div>
            <FieldLabel htmlFor={idFor('customSubject')} required>
              Course code and name
            </FieldLabel>
            <Input
              {...fieldProps('customSubject')}
              type="text"
              value={draft.customSubject}
              onChange={(e) => set('customSubject', e.target.value)}
              placeholder="As printed in your syllabus"
              autoComplete="off"
            />
            <FieldError id={`${idFor('customSubject')}-error`} message={errors.customSubject} />
          </div>
        )}
      </Card>

      <Card className="space-y-5 p-5 sm:p-6">
        <h2 className="font-display text-xl font-semibold text-ink">Where is the file?</h2>

        <div className="flex items-start gap-3 rounded-control border border-line bg-surface-muted/60 p-4 text-ink-muted">
          <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-medium text-ink">Share a link, not a file</p>
            <p className="mt-0.5">
              Put the document on Google Drive (or another site you trust) and set sharing to &ldquo;Anyone with the link can view&rdquo;. Drive
              links get a preview in the library.
            </p>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor={idFor('sourceUrl')} required>
            Link to the document
          </FieldLabel>
          <Input
            {...fieldProps('sourceUrl')}
            type="url"
            inputMode="url"
            value={draft.sourceUrl}
            onChange={(e) => set('sourceUrl', e.target.value)}
            placeholder="https://"
            autoComplete="off"
          />
          <p className="mt-1 text-xs text-ink-muted">Use a shared link that anyone with the link can open. Only https:// links are accepted.</p>
          <FieldError id={`${idFor('sourceUrl')}-error`} message={errors.sourceUrl} />
        </div>

        <div>
          <FieldLabel htmlFor={idFor('contributor')}>Name to credit</FieldLabel>
          <Input
            {...fieldProps('contributor')}
            type="text"
            value={draft.contributor}
            onChange={(e) => set('contributor', e.target.value)}
            placeholder="Leave empty to stay anonymous"
            autoComplete="off"
          />
          <FieldError id={`${idFor('contributor')}-error`} message={errors.contributor} />
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => {
            setDraft(initial);
            setErrors({});
            setServerError(null);
          }}
          disabled={pending}
          className="h-10 rounded-control px-3 text-sm font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink disabled:opacity-50 cursor-pointer"
        >
          {locked ? 'Undo my changes' : 'Clear the form'}
        </button>
        <div className="flex flex-col items-stretch gap-2 sm:items-end">
          <Button type="submit" size="lg" isLoading={pending}>
            {locked ? 'Save changes' : 'Submit for review'}
          </Button>
          <p className="text-xs text-ink-muted sm:text-right">
            {locked
              ? 'Only you, the reviewers for this branch and administrators can see it.'
              : 'It stays private until a reviewer recommends it and an administrator approves it.'}
          </p>
        </div>
      </div>
    </form>
  );
}
