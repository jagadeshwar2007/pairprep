'use client';

import React, { useActionState, useState } from 'react';
import { assignSubjectAction, grantReviewerAction, rejectSubmissionAction, resolveReportAction } from '@/lib/actions/admin';
import { IDLE } from '@/lib/actions/state';
import { ACADEMIC_YEARS, BRANCHES } from '@/data/academicData';
import { subjectTitle, subjectsFor } from '@/lib/catalog';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { FormField, FormResult, describedBy, echoed, fieldError } from '@/components/ui/FormField';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------ Reject */

export function RejectForm({ submissionId }: { submissionId: string }) {
  const [state, action, pending] = useActionState(rejectSubmissionAction, IDLE);
  return (
    <form
      action={action}
      className="space-y-3"
      onSubmit={(e) => {
        if (!window.confirm('Reject this submission? The contributor will be told, and it cannot be reopened.')) e.preventDefault();
      }}
    >
      <FormResult state={state} />
      <input type="hidden" name="submissionId" value={submissionId} />
      <FormField label="Note to the contributor" htmlFor="reject-note" optional hint="Explain why, so they can improve a future submission.">
        <Textarea id="reject-note" name="note" rows={3} maxLength={1000} defaultValue={echoed(state, 'note')} aria-describedby="reject-note-hint" />
      </FormField>
      <Button type="submit" variant="danger" isLoading={pending} className="w-full">
        Reject
      </Button>
    </form>
  );
}

/* ------------------------------------------------------- Assign subject */

export function AssignSubjectForm({
  submissionId,
  options,
  current,
}: {
  submissionId: string;
  options: Array<{ id: string; label: string }>;
  current: string | null;
}) {
  const [state, action, pending] = useActionState(assignSubjectAction, IDLE);
  const error = fieldError(state, 'subjectId');
  if (options.length === 0) {
    return <p className="text-sm text-ink-muted">The catalog has no subjects for this branch and semester, so it cannot be published yet.</p>;
  }
  return (
    <form action={action} className="space-y-3">
      <FormResult state={state} />
      <input type="hidden" name="submissionId" value={submissionId} />
      <FormField label="Catalog subject" htmlFor="assign-subject" error={error}>
        <Select id="assign-subject" name="subjectId" defaultValue={current ?? ''} aria-describedby={describedBy('assign-subject', error)}>
          <option value="">Choose a subject</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
      </FormField>
      <Button type="submit" variant="outline" isLoading={pending} className="w-full">
        {current ? 'Change subject' : 'Assign subject'}
      </Button>
    </form>
  );
}

/* ------------------------------------------------------- Grant reviewer */

export function GrantReviewerForm({ people }: { people: Array<{ id: string; label: string }> }) {
  const [state, action, pending] = useActionState(grantReviewerAction, IDLE);
  const [reviewerId, setReviewerId] = useState('');
  const [scopeType, setScopeType] = useState<'branch' | 'subject'>('branch');
  const [branchId, setBranchId] = useState('');
  const [semester, setSemester] = useState('');
  const err = (n: string) => fieldError(state, n);

  // After a failed submit, put back what was chosen (React resets the form).
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.status === 'error') {
      setReviewerId(echoed(state, 'reviewerId') ?? '');
      const scope = echoed(state, 'scopeType');
      if (scope === 'branch' || scope === 'subject') setScopeType(scope);
      setBranchId(echoed(state, 'branchId') ?? '');
    }
  }

  const subjects = branchId && semester ? subjectsFor(branchId, Number(semester)) : [];
  const allSemesters = ACADEMIC_YEARS.flatMap((y) => y.semesters);
  const known = people.some((p) => p.id === reviewerId);

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormResult state={state} />
      <input type="hidden" name="reviewerId" value={reviewerId} />
      <input type="hidden" name="scopeType" value={scopeType} />

      <div className="grid gap-4 md:grid-cols-2">
        <FormField label="Person" htmlFor="grant-person" error={err('reviewerId')}>
          <Select
            id="grant-person"
            value={known ? reviewerId : ''}
            onChange={(e) => setReviewerId(e.target.value)}
            aria-invalid={err('reviewerId') ? true : undefined}
            aria-describedby={describedBy('grant-person', err('reviewerId'))}
          >
            <option value="">Choose someone</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Or paste their account ID" htmlFor="grant-paste" hint="Shown on their account settings page.">
          <Input
            id="grant-paste"
            value={known ? '' : reviewerId}
            onChange={(e) => setReviewerId(e.target.value.trim())}
            placeholder="00000000-0000-0000-0000-000000000000"
            className="font-mono text-xs"
            autoComplete="off"
            aria-describedby="grant-paste-hint"
          />
        </FormField>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">They review</legend>
        <div className="flex flex-wrap gap-2">
          {(['branch', 'subject'] as const).map((t) => (
            <label
              key={t}
              className={cn(
                'flex h-10 cursor-pointer items-center gap-2 rounded-control border px-3 text-sm',
                scopeType === t ? 'border-indigo-500 bg-indigo-50/60 text-indigo-900' : 'border-line text-ink hover:border-line-strong'
              )}
            >
              <input type="radio" checked={scopeType === t} onChange={() => setScopeType(t)} className="accent-indigo-600" />
              {t === 'branch' ? 'A whole branch' : 'One subject'}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-3">
        <FormField label="Branch" htmlFor="grant-branch" error={err('branchId')}>
          <Select
            id="grant-branch"
            name="branchId"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            aria-describedby={describedBy('grant-branch', err('branchId'))}
          >
            <option value="">Choose a branch</option>
            {BRANCHES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </Select>
        </FormField>
        {scopeType === 'subject' && (
          <>
            <FormField label="Semester" htmlFor="grant-semester">
              <Select id="grant-semester" value={semester} onChange={(e) => setSemester(e.target.value)} disabled={!branchId}>
                <option value="">Choose a semester</option>
                {allSemesters.map((n) => (
                  <option key={n} value={String(n)}>
                    Semester {n}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Subject" htmlFor="grant-subject" error={err('subjectId')}>
              <Select
                id="grant-subject"
                name="subjectId"
                disabled={subjects.length === 0}
                defaultValue=""
                aria-describedby={describedBy('grant-subject', err('subjectId'))}
              >
                <option value="">{branchId && semester && subjects.length === 0 ? 'No subjects listed' : 'Choose a subject'}</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {subjectTitle(s)}
                  </option>
                ))}
              </Select>
            </FormField>
          </>
        )}
      </div>

      <Button type="submit" isLoading={pending}>
        Grant reviewer access
      </Button>
    </form>
  );
}

/* -------------------------------------------------------- Resolve report */

export function ResolveReportForm({ reportId }: { reportId: string }) {
  const [state, action, pending] = useActionState(resolveReportAction, IDLE);
  return (
    <form action={action} className="space-y-3">
      <FormResult state={state} />
      <input type="hidden" name="reportId" value={reportId} />
      <FormField label="Note" htmlFor={`report-note-${reportId}`} optional>
        <Input id={`report-note-${reportId}`} name="note" maxLength={1000} defaultValue={echoed(state, 'note')} placeholder="What did you do?" />
      </FormField>
      {/* The clicked button's name/value is part of the submitted form data. */}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="status" value="resolved" size="sm" disabled={pending}>
          Mark resolved
        </Button>
        <Button type="submit" name="status" value="dismissed" size="sm" variant="outline" disabled={pending}>
          Dismiss
        </Button>
      </div>
    </form>
  );
}
