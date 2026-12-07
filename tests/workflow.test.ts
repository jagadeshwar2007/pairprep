import { describe, expect, it } from 'vitest';
import {
  ALL_SUBMISSION_STATUSES,
  canEditSubmission,
  canRejectSubmission,
  canResubmitSubmission,
  canWithdrawSubmission,
  countByStatus,
  friendlyDatabaseError,
  isContributorFeedback,
  isReviewable,
  publishBlockers,
  validateReview,
} from '@/lib/workflow';

describe('submitter permissions mirror the database', () => {
  it('allows editing only while submitted or awaiting changes (RLS submissions_update_own_content)', () => {
    expect(ALL_SUBMISSION_STATUSES.filter(canEditSubmission)).toEqual(['submitted', 'changes_requested']);
  });

  it('allows withdrawing any undecided submission', () => {
    expect(ALL_SUBMISSION_STATUSES.filter(canWithdrawSubmission).sort()).toEqual(
      ['changes_requested', 'in_review', 'recommended', 'submitted'].sort()
    );
  });

  it('allows resubmitting only after changes were requested', () => {
    expect(ALL_SUBMISSION_STATUSES.filter(canResubmitSubmission)).toEqual(['changes_requested']);
  });
});

describe('reviews', () => {
  it('matches the statuses submit_review accepts', () => {
    expect(ALL_SUBMISSION_STATUSES.filter(isReviewable).sort()).toEqual(['in_review', 'recommended', 'submitted']);
  });

  it('requires a comment for everything except a recommendation to approve', () => {
    expect(validateReview('recommend_approval', '')).toBeNull();
    expect(validateReview('request_changes', '   ')).toMatch(/comment/i);
    expect(validateReview('comment', '')).toMatch(/comment/i);
    expect(validateReview('recommend_rejection', 'Wrong subject')).toBeNull();
  });

  it('rejects unknown decisions and overlong comments', () => {
    expect(validateReview('publish', 'x')).toMatch(/decision/i);
    expect(validateReview('comment', 'x'.repeat(2001))).toMatch(/2000/);
  });

  it('shows contributors comments and change requests, not recommendations', () => {
    expect(isContributorFeedback('comment')).toBe(true);
    expect(isContributorFeedback('request_changes')).toBe(true);
    expect(isContributorFeedback('recommend_approval')).toBe(false);
    expect(isContributorFeedback('recommend_rejection')).toBe(false);
  });
});

describe('publishBlockers', () => {
  const base = {
    status: 'recommended' as const,
    submitterId: 'student',
    adminId: 'admin',
    subjectId: 'sub_abcdefghij',
    autoCheckStatus: 'passed' as const,
    approvingReviewerIds: ['reviewer'],
  };

  it('is empty when every publish_submission check passes', () => {
    expect(publishBlockers(base)).toEqual([]);
  });

  it('blocks self-approval', () => {
    expect(publishBlockers({ ...base, submitterId: 'admin' }).join(' ')).toMatch(/own submission/);
  });

  it('needs a reviewer recommendation first', () => {
    expect(publishBlockers({ ...base, status: 'in_review' }).join(' ')).toMatch(/recommend approval first/);
  });

  it('does not accept the approving admin as the recommending reviewer', () => {
    expect(publishBlockers({ ...base, approvingReviewerIds: ['admin'] }).join(' ')).toMatch(/other than you/);
  });

  it('blocks flagged submissions and missing subjects', () => {
    const blockers = publishBlockers({ ...base, autoCheckStatus: 'flagged', subjectId: null });
    expect(blockers).toHaveLength(2);
  });

  it('lets administrators reject only open submissions', () => {
    expect(ALL_SUBMISSION_STATUSES.filter(canRejectSubmission).sort()).toEqual(
      ['changes_requested', 'in_review', 'recommended', 'submitted'].sort()
    );
  });
});

describe('helpers', () => {
  it('counts every status, including ones with no rows', () => {
    const counts = countByStatus([{ status: 'submitted' }, { status: 'submitted' }, { status: 'published' }]);
    expect(counts.submitted).toBe(2);
    expect(counts.published).toBe(1);
    expect(counts.withdrawn).toBe(0);
  });

  it('turns database errors into sentences without leaking internals', () => {
    expect(friendlyDatabaseError('a reviewer must recommend approval first')).toBe('A reviewer must recommend approval first.');
    expect(friendlyDatabaseError('new row violates row-level security policy')).toMatch(/permission/);
    expect(friendlyDatabaseError('relation "public.profiles" does not exist')).toMatch(/migrations/);
    expect(friendlyDatabaseError('')).toMatch(/went wrong/);
  });
});
