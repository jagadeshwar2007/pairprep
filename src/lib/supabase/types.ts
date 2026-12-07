import type { ResourceCategory } from '@/types';

/**
 * Hand-written types for the tables the app touches. They mirror supabase/migrations/*. Once the migrations are
 * applied to a project, replace this file with generated types (`supabase gen types typescript`) and keep the
 * exported row aliases below.
 *
 * Object type aliases (not interfaces) are used on purpose: supabase-js checks rows against
 * `Record<string, unknown>`, which interfaces do not satisfy.
 */
export type SubmissionStatus =
  | 'submitted'
  | 'in_review'
  | 'changes_requested'
  | 'recommended'
  | 'rejected'
  | 'published'
  | 'withdrawn';

export type ReviewDecision = 'comment' | 'request_changes' | 'recommend_approval' | 'recommend_rejection';

export type NotificationKind =
  | 'submission_received'
  | 'review_comment'
  | 'changes_requested'
  | 'submission_recommended'
  | 'submission_published'
  | 'submission_rejected'
  | 'reviewer_granted'
  | 'reviewer_revoked';

export type ReportReason = 'wrong_subject' | 'broken_link' | 'inappropriate' | 'copyright' | 'incorrect_content' | 'other';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type ResourceStatus = 'published' | 'taken_down';

/** Columns anonymous visitors may read. `published_by` and `submission_id` are private. */
export type PublicResourceRow = {
  id: string;
  subject_id: string;
  title: string;
  description: string;
  category: ResourceCategory;
  source_url: string;
  status: ResourceStatus;
  contributor_name: string | null;
  published_at: string;
  created_at: string;
  updated_at: string;
};

export type SubmissionInsert = {
  submitter_id: string;
  branch_id: string;
  semester: number;
  subject_id: string | null;
  custom_subject: string | null;
  title: string;
  description: string;
  category: ResourceCategory;
  source_url: string;
  contributor_name: string | null;
};

/** The fields a submitter may change while the submission is still theirs to edit (column grants match). */
export type SubmissionUpdate = Partial<Omit<SubmissionInsert, 'submitter_id' | 'branch_id' | 'semester'>>;

export type SubmissionRow = SubmissionInsert & {
  id: string;
  status: SubmissionStatus;
  decision_note: string | null;
  auto_check_status: 'pending' | 'passed' | 'flagged';
  auto_check_notes: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ProfileRow = {
  id: string;
  display_name: string | null;
  role: 'student' | 'admin';
  created_at: string;
  updated_at: string;
};

export type ReviewerPermissionRow = {
  id: string;
  reviewer_id: string;
  branch_id: string | null;
  subject_id: string | null;
  granted_by: string;
  granted_at: string;
  revoked_by: string | null;
  revoked_at: string | null;
};

export type ReviewRow = {
  id: string;
  submission_id: string;
  reviewer_id: string;
  decision: ReviewDecision;
  comment: string;
  created_at: string;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  submission_id: string | null;
  read_at: string | null;
  created_at: string;
};

export type ReportRow = {
  id: string;
  resource_id: string;
  reporter_id: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  resolution_note: string | null;
  handled_by: string | null;
  handled_at: string | null;
  created_at: string;
};

export type ReportInsert = {
  resource_id: string;
  reporter_id: string;
  reason: ReportReason;
  details: string;
};

type Table<Row, Insert = never, Update = never> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      resources: Table<PublicResourceRow>;
      resource_submissions: Table<SubmissionRow, SubmissionInsert, SubmissionUpdate>;
      profiles: Table<ProfileRow, never, { display_name?: string | null }>;
      reviewer_permissions: Table<ReviewerPermissionRow>;
      resource_reviews: Table<ReviewRow>;
      notifications: Table<NotificationRow, never, { read_at?: string | null }>;
      reports: Table<ReportRow, ReportInsert>;
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
      withdraw_submission: { Args: { p_submission_id: string }; Returns: undefined };
      resubmit_submission: { Args: { p_submission_id: string }; Returns: undefined };
      submit_review: { Args: { p_submission_id: string; p_decision: ReviewDecision; p_comment: string }; Returns: string };
      assign_submission_subject: { Args: { p_submission_id: string; p_subject_id: string }; Returns: undefined };
      publish_submission: { Args: { p_submission_id: string }; Returns: string };
      reject_submission: { Args: { p_submission_id: string; p_note: string }; Returns: undefined };
      grant_reviewer_permission: {
        Args: { p_reviewer_id: string; p_branch_id?: string | null; p_subject_id?: string | null };
        Returns: string;
      };
      revoke_reviewer_permission: { Args: { p_permission_id: string }; Returns: undefined };
      resolve_report: { Args: { p_report_id: string; p_status: 'resolved' | 'dismissed'; p_note: string }; Returns: undefined };
      set_resource_status: { Args: { p_resource_id: string; p_status: ResourceStatus }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
