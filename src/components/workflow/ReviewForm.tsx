'use client';

import React, { useActionState, useState } from 'react';
import { submitReviewAction } from '@/lib/actions/review';
import { IDLE } from '@/lib/actions/state';
import { REVIEW_COMMENT_MAX, REVIEW_DECISIONS, REVIEW_DECISION_ORDER } from '@/lib/workflow';
import type { ReviewDecision } from '@/lib/supabase/types';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Input';
import { FormField, FormResult, describedBy, echoed, fieldError } from '@/components/ui/FormField';
import { cn } from '@/lib/utils';

export function ReviewForm({ submissionId }: { submissionId: string }) {
  const [state, action, pending] = useActionState(submitReviewAction, IDLE);
  const [decision, setDecision] = useState<ReviewDecision>('recommend_approval');
  const [comment, setComment] = useState('');

  // After a failed submit React resets the form; restore what the reviewer typed.
  const [restoredFrom, setRestoredFrom] = useState(state);
  if (state !== restoredFrom) {
    setRestoredFrom(state);
    if (state.status === 'error') {
      const d = echoed(state, 'decision');
      if (d && d in REVIEW_DECISIONS) setDecision(d as ReviewDecision);
      setComment(echoed(state, 'comment') ?? '');
    } else if (state.status === 'success') {
      setComment('');
    }
  }

  const needsComment = REVIEW_DECISIONS[decision].needsComment;
  const commentError = fieldError(state, 'comment');

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormResult state={state} />
      <input type="hidden" name="submissionId" value={submissionId} />

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink">Decision</legend>
        <div className="grid gap-2">
          {REVIEW_DECISION_ORDER.map((key) => {
            const d = REVIEW_DECISIONS[key];
            const checked = decision === key;
            return (
              <label
                key={key}
                className={cn(
                  'flex cursor-pointer gap-3 rounded-control border p-3 transition-colors',
                  checked ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500/30' : 'border-line hover:border-line-strong'
                )}
              >
                <input
                  type="radio"
                  name="decision"
                  value={key}
                  checked={checked}
                  onChange={() => setDecision(key)}
                  className="mt-1 accent-indigo-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-ink">{d.label}</span>
                  <span className="block text-xs text-ink-muted">{d.description}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <FormField
        label={needsComment ? 'Comment' : 'Comment (optional)'}
        htmlFor="comment"
        error={commentError}
        hint={
          decision === 'recommend_approval' || decision === 'recommend_rejection'
            ? 'Written for administrators. The contributor’s submission page does not show recommendations.'
            : 'The contributor sees this on their submission page and gets a notification.'
        }
      >
        <Textarea
          id="comment"
          name="comment"
          rows={5}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={REVIEW_COMMENT_MAX}
          placeholder={needsComment ? 'Explain what you found and what should change.' : 'Anything the administrator should know?'}
          aria-invalid={commentError ? true : undefined}
          aria-describedby={describedBy('comment', commentError, true)}
        />
      </FormField>
      <p className="-mt-2 text-right text-xs text-ink-muted">
        {comment.length}/{REVIEW_COMMENT_MAX}
      </p>

      <Button type="submit" isLoading={pending} className="w-full">
        Save review
      </Button>
    </form>
  );
}
