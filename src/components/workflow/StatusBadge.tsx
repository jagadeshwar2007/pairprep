import React from 'react';
import { Badge } from '@/components/ui/Badge';
import { REVIEW_DECISIONS, SUBMISSION_STATUS } from '@/lib/workflow';
import type { ReviewDecision, SubmissionStatus } from '@/lib/supabase/types';

export function SubmissionStatusBadge({ status, size = 'sm' }: { status: SubmissionStatus; size?: 'sm' | 'md' }) {
  const s = SUBMISSION_STATUS[status];
  return (
    <Badge variant={s.tone} size={size} title={s.description}>
      {s.label}
    </Badge>
  );
}

export function ReviewDecisionBadge({ decision }: { decision: ReviewDecision }) {
  const d = REVIEW_DECISIONS[decision];
  return (
    <Badge variant={d.tone} size="sm">
      {d.label}
    </Badge>
  );
}
